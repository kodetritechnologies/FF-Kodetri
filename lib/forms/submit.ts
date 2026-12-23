import "server-only";
import { triggerCampaigns } from "@/lib/marketing/send";
import { after } from "next/server";
import { connectDb } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { notify } from "@/lib/notifications";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { plainText } from "@/lib/security/sanitize";
import { getSite, getSiteUrl } from "@/lib/site";
import { resolveWebsiteContext, runWithWebsite } from "@/lib/tenant/context";
import { Form } from "@/models/Form";
import { FormSubmission } from "@/models/FormSubmission";
import {
  allFields,
  fieldKey,
  fieldLabel,
  FILE_TYPES,
  OPTION_TYPES,
  VALUE_TYPES,
  type FormField,
  type FormRow,
} from "./fields";
import { acceptsFile, MAX_FORM_FILE_BYTES, storeFormFile, type StoredFile } from "./uploads";
import { resolveFormRows } from "./resolve";

export type SubmitResult =
  | { ok: true; message: string }
  | { ok: false; message: string; errors?: Record<string, string>; status?: number };

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const PATTERNS: Partial<Record<FormField["type"], [RegExp, string]>> = {
  email: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address."],
  url: [/^https?:\/\/[^\s]+$/i, "Enter a full web address starting with http:// or https://."],
  tel: [/^[0-9+\-\s()]{5,20}$/, "Enter a valid phone number."],
  number: [/^-?\d+(\.\d+)?$/, "Enter a number."],
  price: [/^\d+(\.\d{1,2})?$/, "Enter an amount."],
  date: [/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date."],
  time: [/^\d{2}:\d{2}(:\d{2})?$/, "Enter a valid time."],
  "datetime-local": [/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, "Enter a valid date and time."],
  color: [/^#[0-9a-f]{6}$/i, "Pick a colour."],
};

export type AnswerValue = string | string[] | StoredFile[];

/** A submission's answers as label → readable text, in form order (for emails and screens). */
export function readableAnswers(
  rows: FormRow[],
  values: Record<string, AnswerValue>,
): Array<{ label: string; key: string; text: string }> {
  return allFields(rows)
    .filter((field) => VALUE_TYPES.includes(field.type))
    .map((field) => {
      const value = values[fieldKey(field)];
      const text = Array.isArray(value)
        ? value.map((item) => (typeof item === "string" ? item : item.name)).join(", ")
        : String(value ?? "");
      return { label: fieldLabel(field), key: fieldKey(field), text };
    });
}

function fill(template: string, vars: Record<string, string>, html: boolean): string {
  return template.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (match, key: string) => {
    if (key === "all_fields" && html) return vars.__table ?? "";
    const value = vars[key];
    return value === undefined ? match : html ? escapeHtml(value).replace(/\n/g, "<br>") : value;
  });
}

/** Checks a website submission against the form, stores it and sends its emails. */
export async function submitForm(slug: string, data: FormData, ip: string): Promise<SubmitResult> {
  await connectDb();
  const form = await Form.findOne({ slug, deleted_at: null }).lean();
  if (!form) return { ok: false, message: "Form not found.", status: 404 };
  const rows = await resolveFormRows((form.content as FormRow[]) ?? []);
  const fields = allFields(rows);

  // A hidden box people never see: bots that fill every field give themselves away.
  if (String(data.get("_website") ?? "").trim()) return { ok: true, message: form.success_message };

  if (
    fields.some((field) => field.type === "captcha") &&
    !(await verifyRecaptcha(data.get("g-recaptcha-response"), ip))
  ) {
    return { ok: false, message: "reCAPTCHA verification failed. Please try again.", status: 403 };
  }

  const values: Record<string, AnswerValue> = {};
  const errors: Record<string, string> = {};
  const pendingFiles: Array<{ key: string; files: File[] }> = [];
  let visitorEmail = "";
  let total = 0;
  let totalField: FormField | null = null;

  for (const field of fields) {
    if (!VALUE_TYPES.includes(field.type)) continue;
    const key = fieldKey(field);
    const label = fieldLabel(field);
    if (field.type === "total") {
      totalField = field;
      continue;
    }
    if (FILE_TYPES.includes(field.type)) {
      const files = data
        .getAll(key)
        .filter((item): item is File => item instanceof File && item.size > 0)
        .slice(0, field.multiple ? 10 : 1);
      if (field.required && files.length === 0) errors[key] = `${label} is required.`;
      else if (files.some((file) => file.size > MAX_FORM_FILE_BYTES))
        errors[key] = "Each file must be 10 MB or smaller.";
      else if (files.some((file) => !acceptsFile(field.accept ?? "", file)))
        errors[key] =
          `This file type is not allowed${field.accept ? ` (allowed: ${field.accept})` : ""}.`;
      else if (files.length > 0) pendingFiles.push({ key, files });
      continue;
    }
    if (field.type === "checkbox") {
      const chosen = data.getAll(key).map((item) => String(item));
      const allowed = (field.options ?? []).filter((option) => chosen.includes(option.value));
      if (field.required && allowed.length === 0)
        errors[key] = `Choose at least one option for ${label}.`;
      values[key] = allowed.map((option) => option.label);
      total += allowed.reduce((sum, option) => sum + (Number(option.price) || 0), 0);
      continue;
    }
    const raw = String(data.get(key) ?? "")
      .trim()
      .slice(0, field.type === "textarea" ? 10000 : 1000);
    if (!raw) {
      if (field.required) errors[key] = `${label} is required.`;
      values[key] = "";
      continue;
    }
    if (OPTION_TYPES.includes(field.type)) {
      const option = (field.options ?? []).find(
        (item) => item.value === raw || (field.type === "autocomplete" && item.label === raw),
      );
      if (!option && field.type !== "autocomplete") {
        errors[key] = `Choose one of the options for ${label}.`;
        continue;
      }
      values[key] = option ? option.label : plainText(raw);
      total += Number(option?.price) || 0;
      continue;
    }
    const pattern = PATTERNS[field.type];
    if (pattern && !pattern[0].test(raw)) {
      errors[key] = pattern[1];
      continue;
    }
    if (field.type === "number" || field.type === "price") {
      const number = Number(raw);
      if (field.min !== undefined && field.min !== "" && number < Number(field.min))
        errors[key] = `${label} must be at least ${field.min}.`;
      else if (field.max !== undefined && field.max !== "" && number > Number(field.max))
        errors[key] = `${label} must be at most ${field.max}.`;
      if (field.type === "price") total += number;
    }
    if (field.type === "email" && !visitorEmail) visitorEmail = raw.toLowerCase();
    values[key] = field.type === "hidden" ? plainText(field.value ?? "") : plainText(raw);
  }
  if (Object.keys(errors).length > 0)
    return { ok: false, message: "Please correct the highlighted fields.", errors, status: 422 };

  for (const { key, files } of pendingFiles)
    values[key] = await Promise.all(files.map((file) => storeFormFile(file)));
  // The total is worked out here, never taken from the browser.
  if (totalField) values[fieldKey(totalField)] = total.toFixed(2);

  const submission = await FormSubmission.create({
    form: form._id,
    form_name: form.name,
    email: visitorEmail,
    values,
    ip,
  });

  const siteCtx = await resolveWebsiteContext();
  after(async () => {
    const run = async () => {
      const [site, base] = await Promise.all([getSite(), getSiteUrl()]);
      const answers = readableAnswers(rows, values);
      const link = `${base}/admin/forms/${form._id}/submissions/${submission._id}`;
    const vars: Record<string, string> = {
      form_name: form.name,
      site_name: site?.name ?? "",
      ...Object.fromEntries(answers.map((answer) => [answer.key, answer.text])),
    };
    vars.__table = `<table style="border-collapse:collapse;width:100%">${answers
      .map(
        (answer) =>
          `<tr><td style="padding:6px 10px;border:1px solid #e5e7eb;font-weight:600;width:35%">${escapeHtml(answer.label)}</td><td style="padding:6px 10px;border:1px solid #e5e7eb">${escapeHtml(answer.text || "—").replace(/\n/g, "<br>")}</td></tr>`,
      )
      .join("")}</table>`;

    // To the form's own recipients (Email, or Send To on the Main Email tab).
    const admin = form.adminEmail ?? { to: "", subject: "", body: "" };
    const recipients = (admin.to ? admin.to.split(/[\s,;]+/) : (form.emails ?? [])).filter(Boolean);
    const adminSubject = admin.subject
      ? fill(admin.subject, vars, false)
      : `New Submission: ${form.name}`;
    const adminHtml = admin.body
      ? fill(admin.body, vars, true)
      : `<p>A visitor has just submitted the <strong>${escapeHtml(form.name)}</strong> form on <strong>${escapeHtml(site?.name ?? "your website")}</strong>.</p>${vars.__table}<p><a href="${link}">Open in the admin panel</a></p>`;
    for (const to of recipients)
      await sendMail({
        to,
        subject: adminSubject,
        text: "",
        html: adminHtml,
        templateName: admin.body ? "Form: Main Email" : "Built-in",
        source: `Form: ${form.name}`,
      });

    // Confirmation to the visitor, when switched on and the form asked for an email.
    if (form.send_email_to_visitor && visitorEmail) {
      const customer = form.customerEmail ?? { subject: "", body: "" };
      const subject = customer.subject
        ? fill(customer.subject, vars, false)
        : `Thank you for contacting ${site?.name ?? "us"}`;
      const html = customer.body
        ? fill(customer.body, vars, true)
        : `<p>Thank you. We have received your message and will get back to you soon.</p>${vars.__table}`;
      await sendMail({
        to: visitorEmail,
        subject,
        text: "",
        html,
        templateName: customer.body ? "Form: Visitor Email" : "Built-in",
        source: `Form: ${form.name} (visitor)`,
      });
    }

    // Campaign Marketing: campaigns triggered by this form go to the visitor.
    await triggerCampaigns(
      { kind: "form", formId: String(form._id) },
      { email: visitorEmail, phone: "", name: "", vars: Object.fromEntries(answers.map((answer) => [answer.key, answer.text])) },
    );

    // SMS, WhatsApp and Telegram, as for every notification. The form's emails were sent above.
    await notify(
      "form_submission",
      {
        subject: `New Submission: ${form.name}`,
        text: answers
          .slice(0, 8)
          .map((answer) => `${answer.label}: ${answer.text.slice(0, 60)}`)
          .join("\n"),
        link,
      },
      { skipEmail: true, inbox: { module: "FormSubmission", icon: "ui-checks" } },
    );
    };
    if (siteCtx) await runWithWebsite(siteCtx, run);
    else await run();
  });

  return { ok: true, message: form.success_message || "Form submitted successfully!" };
}
