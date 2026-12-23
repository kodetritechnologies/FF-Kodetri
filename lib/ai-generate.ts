"use server";

import { AiError, aiComplete, brandContext, readJson } from "@/lib/ai";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { cleanFormContent } from "@/lib/forms/clean";
import { allFields, fieldKey, newField, newRow, type FormField, type FormFieldType, type FormRow } from "@/lib/forms/fields";
import { SYSTEM_MAIL_TYPES } from "@/lib/mail-template-types";
import { SMS_LIMIT, type CampaignChannel } from "@/lib/marketing/types";
import { plainText, richText } from "@/lib/security/sanitize";
import { Form } from "@/models/Form";

type Answer<T> = { ok: true; data: T } | { ok: false; message: string };

const failure = (error: unknown): { ok: false; message: string } => ({
  ok: false,
  message: error instanceof AiError ? error.message : "AI generation failed. Please try again.",
});

const EMAIL_RULES = `Write the email as HTML for an email client: simple tags (p, h2, strong, a, ul, li, table), inline styles only, no <html>, <head>, <body> or <style> tags, no scripts, no background colour on the outer element, no markdown, no emojis unless asked. Keep it short and friendly.`;

/** Mail Templates → ✨ AI Generate: a title, subject and HTML body for one template. */
export async function generateMailTemplateAction(prompt: string, type: string): Promise<Answer<{ title: string; subject: string; html: string }>> {
  const admin = (await authorize("MailTemplate", "create")) ?? (await authorize("MailTemplate", "update"));
  if (!admin) return { ok: false, message: "You do not have permission to do this." };
  if (!String(prompt ?? "").trim()) return { ok: false, message: "Prompt is required!" };
  const system = SYSTEM_MAIL_TYPES[type];
  const variables = system ? Object.entries(system.variables).map(([key, label]) => `{{${key}}} (${label})`).join(", ") : "{{name}}, {{email}}, {{site_name}}";
  try {
    const text = await aiComplete({
      adminId: admin.id,
      system: `You are an expert email template writer for a website.\n\n${await brandContext()}\n\n${EMAIL_RULES}\nYou may use these placeholders, written exactly like this: ${variables}.\nAnswer with JSON only: {"title": "short template title", "subject": "email subject", "html": "the email body HTML"}`,
      prompt: String(prompt).slice(0, 4000),
    });
    const data = readJson<{ title?: string; subject?: string; html?: string }>(text);
    const html = richText(String(data.html ?? ""));
    if (!html) return { ok: false, message: "The AI did not write an email. Try a clearer prompt." };
    return { ok: true, data: { title: plainText(String(data.title ?? "")).slice(0, 200), subject: plainText(String(data.subject ?? "")).slice(0, 300), html } };
  } catch (error) {
    return failure(error);
  }
}

const FORM_TYPES: FormFieldType[] = ["text", "email", "tel", "url", "number", "textarea", "date", "time", "select", "radio", "checkbox", "fileupload", "header", "paragraph"];

/** Form Builder → ✨ AI Generate: rows of fields made from a description. */
export async function generateFormFieldsAction(prompt: string): Promise<Answer<FormRow[]>> {
  const admin = (await authorize("Form", "create")) ?? (await authorize("Form", "update"));
  if (!admin) return { ok: false, message: "You do not have permission to do this." };
  if (!String(prompt ?? "").trim()) return { ok: false, message: "Prompt is required." };
  try {
    const text = await aiComplete({
      adminId: admin.id,
      system: `You are a form-building expert. Design the form the user describes for a website.\nAnswer with JSON only: an array of rows; each row is an array of 1 or 2 fields shown side by side (put short fields like first and last name together, long ones alone).\nEach field: {"type": one of ${FORM_TYPES.join(", ")}, "label": "...", "name": "snake_case", "required": true|false, "placeholder": "...", "options": [{"label": "...", "value": "..."}] (only for select, radio, checkbox), "rows": 4 (only for textarea), "content": "..." (only for header and paragraph)}.\nUse email for email addresses and tel for phone numbers. Do not add a submit button or a captcha: the form has its own.`,
      prompt: String(prompt).slice(0, 4000),
      maxTokens: 3000,
    });
    const answer = readJson<unknown>(text);
    const rowsIn = (Array.isArray(answer) ? answer : []).slice(0, 30);
    const rows: FormRow[] = [];
    const used = new Set<string>();
    for (const rawRow of rowsIn) {
      const items = (Array.isArray(rawRow) ? rawRow : [rawRow]).slice(0, 2).filter((item) => item && typeof item === "object") as Array<Record<string, unknown>>;
      const fields: FormField[] = [];
      for (const item of items) {
        const type = FORM_TYPES.includes(item.type as FormFieldType) ? (item.type as FormFieldType) : "text";
        const field = newField(type);
        field.label = plainText(String(item.label ?? field.label)).slice(0, 150) || field.label;
        if (type === "header" || type === "paragraph") field.content = plainText(String(item.content ?? item.label ?? "")).slice(0, 1000);
        else {
          let name = String(item.name ?? field.label).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 50) || "field";
          for (let n = 2; used.has(name); n++) name = `${name.replace(/_\d+$/, "")}_${n}`;
          used.add(name);
          field.name = name;
          field.required = item.required === true;
          field.placeholder = plainText(String(item.placeholder ?? "")).slice(0, 150);
          if (type === "textarea") field.rows = Math.min(12, Math.max(2, Number(item.rows) || 4));
          if (type === "select" || type === "radio" || type === "checkbox") {
            const options = (Array.isArray(item.options) ? item.options : []).slice(0, 50) as Array<Record<string, unknown>>;
            field.options = options
              .map((option) => ({ label: plainText(String(option.label ?? option.value ?? "")).slice(0, 150), value: plainText(String(option.value ?? option.label ?? "")).slice(0, 150) }))
              .filter((option) => option.label);
            if (field.options.length === 0) field.options = [{ label: "Option 1", value: "option-1" }];
          }
        }
        fields.push(field);
      }
      if (fields.length === 0) continue;
      const row = newRow(fields.length === 2 ? [6, 6] : [12]);
      row.columns.forEach((column, index) => (column.fields = [fields[index]]));
      rows.push(row);
    }
    const { rows: clean, error } = cleanFormContent(rows);
    if (error) return { ok: false, message: error };
    if (allFields(clean).length === 0) return { ok: false, message: "No valid fields received from AI" };
    return { ok: true, data: clean };
  } catch (error) {
    return failure(error);
  }
}

/** Form → Main Email / Visitor Email → ✨ AI Generate: both emails of a form at once. */
export async function generateFormEmailsAction(formId: string, prompt: string): Promise<Answer<{ admin: { subject: string; body: string }; customer: { subject: string; body: string } }>> {
  const admin = await authorize("Form", "update");
  if (!admin) return { ok: false, message: "You do not have permission to do this." };
  if (!/^[0-9a-f]{24}$/.test(String(formId))) return { ok: false, message: "Form not found" };
  await connectDb();
  const form = await Form.findOne({ _id: formId, deleted_at: null }).lean();
  if (!form) return { ok: false, message: "Form not found" };
  const placeholders = allFields((form.content as FormRow[]) ?? [])
    .filter((field) => !["header", "paragraph", "submit", "captcha"].includes(field.type))
    .map((field) => `{{${fieldKey(field)}}} (${field.label})`);
  try {
    const text = await aiComplete({
      adminId: admin.id,
      system: `You write the two emails sent when someone submits the form "${form.name}" on this website.\n\n${await brandContext()}\n\n${EMAIL_RULES}\nThe form's answers can be placed with: ${[...placeholders, "{{all_fields}} (a table of every answer)", "{{form_name}}", "{{site_name}}"].join(", ")}.\n1. "customer": a warm thank-you to the visitor who sent it.\n2. "admin": a short alert to the website team with the answers.\nAnswer with JSON only: {"customer": {"subject": "...", "body": "HTML"}, "admin": {"subject": "...", "body": "HTML"}}`,
      prompt: String(prompt || `Write both emails for the ${form.name} form.`).slice(0, 4000),
    });
    const data = readJson<{ customer?: { subject?: string; body?: string }; admin?: { subject?: string; body?: string } }>(text);
    const pick = (part?: { subject?: string; body?: string }) => ({ subject: plainText(String(part?.subject ?? "")).slice(0, 300), body: richText(String(part?.body ?? "")) });
    const result = { admin: pick(data.admin), customer: pick(data.customer) };
    if (!result.admin.body && !result.customer.body) return { ok: false, message: "AI returned no emails. Please try again." };
    return { ok: true, data: result };
  } catch (error) {
    return failure(error);
  }
}

/** Marketing → ✨ AI Generate: the campaign name (when empty) and the text for each chosen channel. */
export async function generateCampaignAction(prompt: string, channels: CampaignChannel[], name: string): Promise<Answer<{ name: string; email?: { subject: string; body: string }; sms?: string; whatsapp?: string }>> {
  const admin = (await authorize("Marketing", "create")) ?? (await authorize("Marketing", "update"));
  if (!admin) return { ok: false, message: "You do not have permission to do this." };
  const chosen = (Array.isArray(channels) ? channels : []).filter((channel) => ["email", "sms", "whatsapp"].includes(channel));
  if (!String(prompt ?? "").trim() || chosen.length === 0) return { ok: false, message: "Prompt and a valid array of channels are required!" };
  const parts = [
    !name.trim() ? `"name": a short campaign name (3 to 5 words)` : "",
    chosen.includes("email") ? `"email": {"subject": "...", "body": "HTML email"}` : "",
    chosen.includes("whatsapp") ? `"whatsapp": "WhatsApp text, up to 500 characters, using WhatsApp formatting (*bold*, _italic_, - lists) and line breaks"` : "",
    chosen.includes("sms") ? `"sms": "one plain SMS of at most ${SMS_LIMIT} characters, no emojis"` : "",
  ].filter(Boolean);
  try {
    const text = await aiComplete({
      adminId: admin.id,
      system: `You are a marketing copywriter for this website.\n\n${await brandContext()}\n\n${EMAIL_RULES}\nYou may use {{name}} for the person's name and {{site_url}} for the website address. Do not invent prices or offers the user did not give.\nAnswer with JSON only, with these keys: {${parts.join(", ")}}`,
      prompt: `${name.trim() ? `Campaign: ${name.trim()}\n` : ""}${String(prompt).slice(0, 4000)}`,
    });
    const data = readJson<{ name?: string; email?: { subject?: string; body?: string }; sms?: string; whatsapp?: string }>(text);
    return {
      ok: true,
      data: {
        name: plainText(String(data.name ?? "")).slice(0, 150),
        ...(chosen.includes("email") ? { email: { subject: plainText(String(data.email?.subject ?? "")).slice(0, 200), body: richText(String(data.email?.body ?? "")) } } : {}),
        ...(chosen.includes("sms") ? { sms: plainText(String(data.sms ?? "")).slice(0, SMS_LIMIT) } : {}),
        ...(chosen.includes("whatsapp") ? { whatsapp: plainText(String(data.whatsapp ?? "")).slice(0, 1000) } : {}),
      },
    };
  } catch (error) {
    return failure(error);
  }
}
