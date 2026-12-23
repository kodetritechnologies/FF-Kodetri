"use server";

import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { DEFAULT_MAIL_TEMPLATE_TYPES, isTypeName } from "@/lib/mail-template-types";
import { plainText, richText } from "@/lib/security/sanitize";
import { MailTemplate } from "@/models/MailTemplate";

/** The default types plus any typed in before, for the Type dropdown. */
export async function mailTemplateTypes(): Promise<string[]> {
  const actor = await authorize("MailTemplate", "view");
  if (!actor) return DEFAULT_MAIL_TEMPLATE_TYPES;
  await connectDb();
  const used = (await MailTemplate.distinct("type", { deleted_at: null })) as string[];
  return [...new Set([...DEFAULT_MAIL_TEMPLATE_TYPES, ...used.filter(isTypeName)])];
}

export async function saveMailTemplateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("MailTemplate", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };

  const title = plainText(String(formData.get("title") ?? "")).slice(0, 200);
  const chosen = String(formData.get("type") ?? "");
  const type = (chosen === "other" ? String(formData.get("other_type") ?? "") : chosen)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const subject = plainText(String(formData.get("subject") ?? "")).slice(0, 300);
  const content = richText(String(formData.get("content") ?? "").slice(0, 200_000));
  const status = formData.get("status") === "inactive" ? "inactive" : "active";

  const fieldErrors: Record<string, string> = {};
  if (!title) fieldErrors.title = "The Title is required.";
  if (!chosen) fieldErrors.type = "Select a type.";
  else if (!isTypeName(type))
    fieldErrors[chosen === "other" ? "other_type" : "type"] =
      "Use lower-case letters, numbers and _ (for example feedback_response).";
  if (!subject) fieldErrors.subject = "The Subject Line is required.";
  if (!plainText(content) && !content.includes("<img"))
    fieldErrors.content = "Write the message body.";
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors };

  await connectDb();
  if (id && !/^[0-9a-f]{24}$/.test(id)) return { error: "This template no longer exists." };
  const existing = id ? await MailTemplate.findOne({ _id: id, deleted_at: null }) : null;
  if (id && !existing) return { error: "This template no longer exists." };

  const doc = existing ?? new MailTemplate();
  doc.set({ title, type, subject, content, status });
  await doc.save();

  await logActivity({
    module: "MailTemplate",
    action: existing ? "updated" : "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(doc._id),
    summary: `${existing ? "Updated" : "Created"} mail template "${title}"`,
  });
  redirect(`/admin/mail-templates/${doc._id}/edit?notice=${existing ? "updated" : "created"}`);
}
