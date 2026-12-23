"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { cacheInvalidateTag } from "@/lib/cache";
import { uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { plainText, richText } from "@/lib/security/sanitize";
import { Faq } from "@/models/Faq";

const itemsSchema = z
  .array(z.object({ ques: z.string().max(500), ans: z.string().max(50_000) }))
  .max(200, "Use at most 200 questions");

export async function saveFaqAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("Faq", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };

  const title = plainText(String(formData.get("title") ?? "")).slice(0, 200);
  if (!title) return { fieldErrors: { title: "The Title is required." } };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("question_answers") ?? "[]"));
  } catch {
    return { error: "The questions could not be read. Please try again." };
  }
  const parsed = itemsSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  // Blocks left completely empty are dropped; a question without an answer is an error.
  const items: Array<{ ques: string; ans: string }> = [];
  for (const [index, item] of parsed.data.entries()) {
    const ques = plainText(item.ques);
    const ans = richText(item.ans).trim();
    if (!ques && !plainText(ans)) continue;
    if (!ques) return { error: `Question ${index + 1} has an answer but no question.` };
    if (!plainText(ans)) return { error: `Please write an answer for "${ques}".` };
    items.push({ ques, ans });
  }

  await connectDb();
  if (id && !/^[0-9a-f]{24}$/.test(id)) return { error: "This FAQ no longer exists." };
  const existing = id ? await Faq.findOne({ _id: id, deleted_at: null }) : null;
  if (id && !existing) return { error: "This FAQ no longer exists." };

  const slug = await uniqueSlug(Faq, String(formData.get("slug") ?? "") || title, id || undefined);
  if (!slug) return { fieldErrors: { slug: "Use letters or numbers in the slug." } };

  const doc = existing ?? new Faq();
  doc.title = title;
  doc.slug = slug;
  doc.set("question_answers", items);
  await doc.save();

  await logActivity({
    module: "Faq",
    action: existing ? "updated" : "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(doc._id),
    summary: `${existing ? "Updated" : "Created"} FAQ "${title}"`,
  });
  await cacheInvalidateTag("cms:faq");
  redirect(`/admin/faq/${doc._id}/edit?notice=${existing ? "updated" : "created"}`);
}
