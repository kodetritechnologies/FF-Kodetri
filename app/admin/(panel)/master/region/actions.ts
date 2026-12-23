"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { MasterActionResult } from "@/components/admin/master-ui";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { exactly, isId, linesOf, typeFrom, withDescendants, wouldLoop } from "@/lib/master/common";
import { Currency } from "@/models/Currency";
import { File } from "@/models/File";
import { Region } from "@/models/Region";

const LIST = "/admin/master/region";

export async function saveRegionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("Region", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };

  const type = typeFrom(formData);
  const rawName = String(formData.get("name") ?? "");
  const names = linesOf(id ? rawName.replace(/\r?\n/g, " ") : rawName, 150, id ? 1 : 100);
  const parentId = String(formData.get("parent") ?? "");
  const currencyId = String(formData.get("currency") ?? "");
  const imageId = String(formData.get("featured_image") ?? "").split(",")[0];

  const errors: Record<string, string> = {};
  if (names.length === 0) errors.name = "Please enter at least one region name.";
  if (!type) errors.type = String(formData.get("type")) === "other" ? "Please specify the new type name." : "Please select a Region Type.";
  if (type === "country" && !isId(currencyId)) errors.currency = "Please select a currency for this country.";
  if (Object.keys(errors).length > 0) return { fieldErrors: errors };

  await connectDb();
  const existing = id ? (isId(id) ? await Region.findById(id) : null) : null;
  if (id && !existing) return { error: "This region no longer exists." };

  let parent: string | null = null;
  if (parentId) {
    if (!isId(parentId) || !(await Region.exists({ _id: parentId }))) return { fieldErrors: { parent: "Pick a valid parent region" } };
    if (existing && (await wouldLoop(Region, String(existing._id), parentId))) return { fieldErrors: { parent: "A region cannot sit inside itself" } };
    parent = parentId;
  }
  let currency: string | null = null;
  if (type === "country") {
    if (!(await Currency.exists({ _id: currencyId }))) return { fieldErrors: { currency: "Please select a currency for this country." } };
    currency = currencyId;
  }
  const image = imageId && isId(imageId) && (await File.exists({ _id: imageId })) ? imageId : null;
  const featured = formData.get("is_featured") === "on";

  // The same name twice under one parent would be ambiguous in address forms.
  for (const name of names) {
    if (await Region.exists({ parent, name: exactly(name), ...(existing ? { _id: { $ne: existing._id } } : {}) })) {
      return { fieldErrors: { name: `"${name}" already exists here` } };
    }
  }

  if (existing) {
    existing.set({ name: names[0], type, parent, currency, is_featured: featured, featured_image: image });
    await existing.save();
    await logActivity({ module: "Region", action: "updated", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Region "${names[0]}" updated` });
    revalidatePath(LIST, "layout");
    redirect(`${LIST}/${id}/edit?notice=updated`);
  }

  for (const name of names) {
    await new Region({ name, type, parent, currency, is_featured: featured, featured_image: image, is_active: true }).save();
  }
  await logActivity({ module: "Region", action: "created", actorId: actor.id, actorName: actor.name, summary: `Created ${names.length} region(s) of type "${type}"` });
  revalidatePath(LIST, "layout");
  redirect(`${LIST}?notice=created&count=${names.length}`);
}

/** Deletes a region with every region below it. */
export async function deleteRegionAction(id: string): Promise<MasterActionResult> {
  const actor = await authorize("Region", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to delete regions." };
  if (!isId(id)) return { ok: false, message: "Region not found" };

  await connectDb();
  const region = await Region.findById(id).lean();
  if (!region) return { ok: false, message: "Region not found" };
  const branch = await withDescendants(Region, id);
  await Region.deleteMany({ _id: { $in: branch } });
  await logActivity({
    module: "Region",
    action: "deleted",
    actorId: actor.id,
    actorName: actor.name,
    targetId: id,
    summary: `Region "${region.name}" deleted${branch.length > 1 ? ` with ${branch.length - 1} region(s) under it` : ""}`,
  });
  revalidatePath(LIST, "layout");
  return { ok: true, message: "Region permanently deleted successfully" };
}
