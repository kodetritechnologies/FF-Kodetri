"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { MasterActionResult } from "@/components/admin/master-ui";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { distinctValues, isId, linesOf, typeFrom, withDescendants, wouldLoop } from "@/lib/master/common";
import { setCategoryTypeVisible } from "@/lib/master/category-visibility";
import { Blog } from "@/models/Blog";
import { Category } from "@/models/Category";
import { File } from "@/models/File";

const LIST = "/admin/master/category";

export async function saveCategoryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("Category", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };

  const type = typeFrom(formData);
  const rawName = String(formData.get("name") ?? "");
  // Editing renames one category, so pasted line breaks become spaces.
  const names = linesOf(id ? rawName.replace(/\r?\n/g, " ") : rawName, 150, id ? 1 : 50);
  const parentId = type && String(formData.get("type")) !== "other" ? String(formData.get("parent") ?? "") : "";
  const imageId = String(formData.get("featured_image") ?? "").split(",")[0];
  const errors: Record<string, string> = {};
  if (!type) errors.type = String(formData.get("type")) === "other" ? "Please specify the new type name." : "Please select a Category Type.";
  if (names.length === 0) errors.name = id ? "Category Name is required." : "Please enter at least one category name.";
  if (Object.keys(errors).length > 0) return { fieldErrors: errors };

  await connectDb();
  const existing = id ? (isId(id) ? await Category.findById(id) : null) : null;
  if (id && !existing) return { error: "This category no longer exists." };

  let parent: string | null = null;
  if (parentId) {
    const found = isId(parentId) ? await Category.findById(parentId).lean() : null;
    if (!found || found.type !== type) return { fieldErrors: { parent: "Pick a parent of the same type" } };
    if (existing && (await wouldLoop(Category, String(existing._id), parentId))) {
      return { fieldErrors: { parent: "A category cannot sit inside itself" } };
    }
    parent = parentId;
  }
  const image = imageId && isId(imageId) && (await File.exists({ _id: imageId })) ? imageId : null;
  const featured = formData.get("is_featured") === "on";

  if (existing) {
    existing.set({ name: names[0], type, parent, is_featured: featured, featured_image: image });
    // A type change moves the whole branch with it, so the tree stays in one type.
    if (existing.isModified("type")) {
      const branch = await withDescendants(Category, String(existing._id));
      await Category.updateMany({ _id: { $in: branch } }, { $set: { type } });
    }
    await existing.save();
    await logActivity({ module: "Category", action: "updated", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Category "${names[0]}" updated` });
    revalidatePath(LIST, "layout");
    revalidatePath("/", "layout");
    redirect(`${LIST}/${id}/edit?notice=updated`);
  }

  for (const name of names) {
    await new Category({ name, slug: await uniqueSlug(Category, toSlug(name) || "category"), type, parent, is_featured: featured, featured_image: image }).save();
  }
  await logActivity({ module: "Category", action: "created", actorId: actor.id, actorName: actor.name, summary: `Created ${names.length} ${type} category(s)` });
  revalidatePath(LIST, "layout");
  revalidatePath("/", "layout");
  redirect(`${LIST}?notice=created&count=${names.length}`);
}

/** Deletes a category with every category below it, and takes them off blog posts. */
export async function deleteCategoryAction(id: string): Promise<MasterActionResult> {
  const actor = await authorize("Category", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to delete categories." };
  if (!isId(id)) return { ok: false, message: "Category not found" };

  await connectDb();
  const category = await Category.findById(id).lean();
  if (!category) return { ok: false, message: "Category not found" };
  const branch = await withDescendants(Category, id);
  await Blog.updateMany({ categories: { $in: branch } }, { $pull: { categories: { $in: branch } } });
  await Category.deleteMany({ _id: { $in: branch } });

  await logActivity({
    module: "Category",
    action: "deleted",
    actorId: actor.id,
    actorName: actor.name,
    targetId: id,
    summary: `Category "${category.name}" deleted${branch.length > 1 ? ` with ${branch.length - 1} sub-categories` : ""}`,
  });
  revalidatePath(LIST, "layout");
  revalidatePath("/", "layout");
  return { ok: true, message: "Category deleted successfully." };
}

/** The switch on each type card: whether that type's categories are offered in the menu builder. */
export async function setCategoryVisibilityAction(type: string, visible: boolean): Promise<MasterActionResult> {
  const actor = await authorize("Category", "update");
  if (!actor) return { ok: false, message: "Could not update visibility settings." };
  await connectDb();
  const types = await distinctValues(Category, "type");
  if (!types.includes(type)) return { ok: false, message: "Could not update visibility settings." };
  await setCategoryTypeVisible(type, Boolean(visible), types);
  return { ok: true, message: `${type} is now ${visible ? "Visible" : "Hidden"}` };
}
