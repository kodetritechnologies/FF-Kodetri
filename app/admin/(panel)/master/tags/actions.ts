"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { exactly, isId, linesOf, typeFrom } from "@/lib/master/common";
import { plainText } from "@/lib/security/sanitize";
import { Blog } from "@/models/Blog";
import { Tag } from "@/models/Tag";
import type { MasterActionResult } from "@/components/admin/master-ui";

const LIST = "/admin/master/tags";

export async function saveTagsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("Tag", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };

  const type = typeFrom(formData);
  const names = linesOf(String(formData.get("name") ?? ""), 100, id ? 1 : 50);
  const errors: Record<string, string> = {};
  if (names.length === 0) errors.name = id ? "Tag name is required" : "Enter at least one tag name";
  if (!type) errors.type = "Please select or specify a tag type.";
  if (Object.keys(errors).length > 0) return { fieldErrors: errors };

  await connectDb();
  if (id) {
    const tag = isId(id) ? await Tag.findById(id) : null;
    if (!tag) return { error: "This tag no longer exists." };
    if (await Tag.exists({ _id: { $ne: tag._id }, type, name: exactly(names[0]) })) {
      return { fieldErrors: { name: "A tag with this name already exists for this type" } };
    }
    tag.name = names[0];
    tag.type = type;
    await tag.save();
    await logActivity({ module: "Tag", action: "updated", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Tag "${tag.name}" updated` });
    revalidatePath(LIST);
    redirect(`${LIST}/${id}/edit?notice=updated`);
  }

  let created = 0;
  for (const name of names) {
    // A name that already exists for this type is skipped rather than duplicated.
    if (await Tag.exists({ type, name: exactly(name) })) continue;
    await new Tag({ name: plainText(name), slug: await uniqueSlug(Tag, toSlug(name) || "tag"), type }).save();
    created++;
  }
  if (created === 0) return { fieldErrors: { name: "These tags already exist for this type" } };

  await logActivity({ module: "Tag", action: "created", actorId: actor.id, actorName: actor.name, summary: `Created ${created} tag(s) of type "${type}"` });
  revalidatePath(LIST);
  redirect(`${LIST}?notice=created`);
}

/** Permanently deletes tags and takes them off every blog post. */
export async function deleteTagsAction(ids: string[]): Promise<MasterActionResult> {
  const actor = await authorize("Tag", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to delete tags." };
  const clean = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter(isId).slice(0, 100);
  if (clean.length === 0) return { ok: false, message: "No tag selected" };

  await connectDb();
  await Blog.updateMany({ tags: { $in: clean } }, { $pull: { tags: { $in: clean } } });
  const result = await Tag.deleteMany({ _id: { $in: clean } });
  await logActivity({ module: "Tag", action: "deleted", actorId: actor.id, actorName: actor.name, summary: `Deleted ${result.deletedCount} tag(s)` });
  revalidatePath(LIST);
  return { ok: true, message: result.deletedCount === 1 ? "Tag permanently deleted successfully" : `${result.deletedCount} Tag(s) permanently deleted` };
}
