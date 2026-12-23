"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { MasterActionResult } from "@/components/admin/master-ui";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { exactly, isId } from "@/lib/master/common";
import { plainText } from "@/lib/security/sanitize";
import { Brand } from "@/models/Brand";
import { File as FileModel } from "@/models/File";
import { Product } from "@/models/Product";

const LIST = "/admin/master/brands";

export async function saveBrandAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("Brand", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };
  const name = plainText(String(formData.get("name") ?? "")).trim();
  if (!name) return { fieldErrors: { name: "Brand Name is required." } };
  if (name.length > 100) return { fieldErrors: { name: "Use at most 100 characters" } };
  const logo = String(formData.get("featured_image") ?? "");

  await connectDb();
  const existing = id ? (isId(id) ? await Brand.findById(id) : null) : null;
  if (id && !existing) return { error: "Brand not found" };
  if (await Brand.exists({ ...(existing ? { _id: { $ne: existing._id } } : {}), name: exactly(name) })) return { fieldErrors: { name: "A brand with this name already exists" } };
  const slugInput = toSlug(String(formData.get("slug") ?? "")) || toSlug(name) || "brand";
  const values = {
    name,
    slug: await uniqueSlug(Brand, slugInput, existing ? String(existing._id) : undefined),
    featured_image: isId(logo) && (await FileModel.exists({ _id: logo })) ? logo : null,
  };
  const doc = existing ?? new Brand();
  doc.set(values);
  await doc.save();
  await logActivity({ module: "Brand", action: existing ? "updated" : "created", actorId: actor.id, actorName: actor.name, targetId: String(doc._id), summary: `Brand "${name}" ${existing ? "updated" : "created"}` });
  revalidatePath(LIST);
  redirect(existing ? `${LIST}/${doc._id}/edit?notice=updated` : `${LIST}?notice=created`);
}

/** Deleting a brand takes it off its products (they stay, without a brand). */
export async function deleteBrandAction(id: string): Promise<MasterActionResult> {
  const actor = await authorize("Brand", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to delete brands." };
  if (!isId(id)) return { ok: false, message: "Brand not found" };
  await connectDb();
  const brand = await Brand.findById(id).lean();
  if (!brand) return { ok: false, message: "Brand not found" };
  const { modifiedCount } = await Product.updateMany({ brand: brand._id }, { $set: { brand: null } });
  await Brand.deleteOne({ _id: brand._id });
  await logActivity({ module: "Brand", action: "deleted", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Brand "${brand.name}" deleted (${modifiedCount} product(s) left without a brand)` });
  revalidatePath(LIST);
  return { ok: true, message: "Brand deleted successfully" };
}
