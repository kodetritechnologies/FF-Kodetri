"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { toSlug } from "@/lib/cms/slug";
import { getDefaultCurrency } from "@/lib/currency";
import { connectDb } from "@/lib/db";
import { cleanFormContent } from "@/lib/forms/clean";
import { plainText, richText } from "@/lib/security/sanitize";
import { Form } from "@/models/Form";

type SaveResult = { ok: boolean; message: string; id?: string; errors?: Record<string, string> };

const isRow = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Creates or updates a Form Builder form. */
export async function saveFormAction(input: unknown): Promise<SaveResult> {
  if (!isRow(input)) return { ok: false, message: "Nothing to save." };
  const id = String(input.id ?? "");
  const actor = await authorize("Form", id ? "update" : "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };

  const errors: Record<string, string> = {};
  const name = plainText(String(input.name ?? "")).slice(0, 150);
  if (!name) errors.name = "Form Name is required";
  const slug = toSlug(String(input.slug ?? "") || name);
  if (!slug) errors.slug = "Slug is required";
  const emails = [
    ...new Set(
      String(input.emails ?? "")
        .split(/[\s,;]+/)
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  if (emails.length === 0) errors.emails = "Email is required";
  else if (emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
    errors.emails = "Please enter a valid email address";
  else if (emails.length > 10) errors.emails = "Up to 10 email addresses.";
  const defaultCurrency = (await getDefaultCurrency()).code;
  const { rows, error } = cleanFormContent(input.content, defaultCurrency);
  if (error) return { ok: false, message: error, errors };
  if (rows.every((row) => row.columns.every((column) => column.fields.length === 0)))
    return {
      ok: false,
      message: "Please add at least one field to the form before saving.",
      errors,
    };
  if (Object.keys(errors).length > 0)
    return { ok: false, message: "Please correct the highlighted fields.", errors };

  await connectDb();
  if (id && !/^[0-9a-f]{24}$/.test(id)) return { ok: false, message: "Form not found" };
  const existing = id ? await Form.findOne({ _id: id, deleted_at: null }) : null;
  if (id && !existing) return { ok: false, message: "Form not found" };
  if (await Form.exists({ slug, ...(existing ? { _id: { $ne: existing._id } } : {}) }))
    return {
      ok: false,
      message: "Please correct the highlighted fields.",
      errors: { slug: "Another form already uses this slug." },
    };

  const doc = existing ?? new Form();
  doc.set({
    name,
    slug,
    emails,
    send_email_to_visitor: input.send_email_to_visitor === true,
    hide_label: input.hide_label === true,
    form_id: String(input.form_id ?? "")
      .replace(/[^\w-]/g, "")
      .slice(0, 60),
    form_class: String(input.form_class ?? "")
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120),
    success_message:
      plainText(String(input.success_message ?? "")).slice(0, 300) ||
      "Form submitted successfully!",
    content: rows,
  });
  await doc.save();
  await logActivity({
    module: "Form",
    action: existing ? "updated" : "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(doc._id),
    summary: `${existing ? "Updated" : "Created"} form "${name}"`,
  });
  revalidatePath("/admin/forms");
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: existing ? "Form updated successfully!" : "Created Successfully!",
    id: String(doc._id),
  };
}

/** Main Email / Visitor Email: the two email templates of a form. */
export async function saveFormEmailAction(
  id: string,
  which: "admin" | "customer",
  input: unknown,
): Promise<SaveResult> {
  const actor = await authorize("Form", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!/^[0-9a-f]{24}$/.test(String(id)) || !isRow(input))
    return { ok: false, message: "Form ID missing. Cannot save." };
  await connectDb();
  const form = await Form.findOne({ _id: id, deleted_at: null });
  if (!form) return { ok: false, message: "Form not found" };
  const subject = plainText(String(input.subject ?? "")).slice(0, 300);
  const body = richText(String(input.body ?? "").slice(0, 100_000));
  if (which === "admin") {
    const to = String(input.to ?? "")
      .split(/[\s,;]+/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    if (to.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
      return {
        ok: false,
        message: "Send To must be email addresses separated by commas.",
        errors: { to: "Enter valid email addresses." },
      };
    form.set("adminEmail", { to: to.join(", "), subject, body });
  } else form.set("customerEmail", { subject, body });
  await form.save();
  await logActivity({
    module: "Form",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    targetId: id,
    summary: `Updated the ${which === "admin" ? "admin" : "visitor"} email of form "${form.name}"`,
  });
  return { ok: true, message: "Email template saved successfully" };
}
