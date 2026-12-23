"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { plainText } from "@/lib/security/sanitize";
import { Page } from "@/models/Page";
import { SharedSection } from "@/models/SharedSection";

/** Deletes a shared section. Pages that use it keep their own copy as an ordinary section. */
export async function deleteSharedSectionAction(id: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Page", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!/^[0-9a-f]{24}$/.test(String(id))) return { ok: false, message: "Shared section not found" };
  await connectDb();
  const doc = await SharedSection.findById(id).lean();
  if (!doc) return { ok: false, message: "Shared section not found" };
  // Each page's copy becomes its own section with the latest content.
  const pages = await Page.find({ $or: [{ "layout.shared.id": id }, { "draft_layout.shared.id": id }] });
  for (const page of pages) {
    for (const key of ["layout", "draft_layout"] as const) {
      const list = page.get(key) as Array<Record<string, unknown>> | null;
      if (!Array.isArray(list)) continue;
      page.set(
        key,
        list.map((section) => ((section.shared as { id?: string } | undefined)?.id === id ? { ...(doc.section as object), id: section.id } : section)),
      );
    }
    await page.save();
  }
  await SharedSection.deleteOne({ _id: id });
  await logActivity({ module: "Page", action: "shared_section_deleted", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Deleted shared section "${doc.name}" (${pages.length} page(s) kept a copy)` });
  revalidatePath("/", "layout");
  return { ok: true, message: pages.length ? `Deleted. ${pages.length} page(s) kept a copy of it.` : "Deleted." };
}

export async function renameSharedSectionAction(id: string, name: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Page", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const clean = plainText(String(name ?? "")).slice(0, 100);
  if (!clean || !/^[0-9a-f]{24}$/.test(String(id))) return { ok: false, message: "Enter a name." };
  await connectDb();
  await SharedSection.updateOne({ _id: id }, { $set: { name: clean } });
  await Page.updateMany({ "layout.shared.id": id }, { $set: { "layout.$[item].shared.name": clean } }, { arrayFilters: [{ "item.shared.id": id }] });
  revalidatePath("/admin/shared-sections");
  return { ok: true, message: "Renamed." };
}
