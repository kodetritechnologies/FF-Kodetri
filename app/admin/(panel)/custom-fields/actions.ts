"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import { cleanFieldDefs } from "@/lib/custom-fields/server";
import { CUSTOM_FIELD_MODULES, type CustomFieldDef } from "@/lib/custom-fields/types";
import { plainText } from "@/lib/security/sanitize";
import { CustomField } from "@/models/CustomField";

type SaveResult = { ok: boolean; message: string; id?: string; errors?: Record<string, string> };

/** Creates or updates a Custom Field group. */
export async function saveCustomFieldAction(input: { id?: string; name?: string; module?: string; fields?: unknown }): Promise<SaveResult> {
  const id = String(input?.id ?? "");
  const actor = await authorize("CustomField", id ? "update" : "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const errors: Record<string, string> = {};
  const name = plainText(String(input?.name ?? "")).slice(0, 150);
  if (!name) errors.name = "Group name is required";
  const target = CUSTOM_FIELD_MODULES.find((item) => item.value === input?.module)?.value;
  if (!target) errors.module = "Module is required";
  const { fields, problems } = cleanFieldDefs(input?.fields);
  if (Object.keys(errors).length || problems.length)
    return { ok: false, message: [...Object.values(errors), ...problems].join("\n"), errors };

  await connectDb();
  if (id && !/^[0-9a-f]{24}$/.test(id)) return { ok: false, message: "Custom Field Group not found" };
  const existing = id ? await CustomField.findOne({ _id: id, deleted_at: null }) : null;
  if (id && !existing) return { ok: false, message: "Custom Field Group not found" };

  // Field names are shared by all groups of a module: two groups cannot save into the same key.
  const others = await CustomField.find({ module: target, deleted_at: null, ...(existing ? { _id: { $ne: existing._id } } : {}) }).lean();
  for (const other of others)
    for (const field of (other.fields ?? []) as CustomFieldDef[])
      if (fields.some((item) => item.name === field.name))
        return { ok: false, message: `The Field Name "${field.name}" is already used by the group "${other.name}".` };

  // A field's name cannot change once saved, so values already on pages and blogs stay reachable.
  if (existing) {
    const old = (existing.fields ?? []) as CustomFieldDef[];
    for (const field of fields) {
      const before = old.find((item) => item.id === field.id);
      if (before && before.name !== field.name) field.name = before.name;
    }
  }

  const doc = existing ?? new CustomField({ slug: await uniqueSlug(CustomField, toSlug(name) || "custom-field") });
  doc.set({ name, module: target, fields });
  doc.markModified("fields");
  await doc.save();
  await logActivity({
    module: "CustomField",
    action: existing ? "updated" : "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(doc._id),
    summary: `${existing ? "Updated" : "Created"} custom field group "${name}"`,
  });
  revalidatePath("/admin/custom-fields", "layout");
  return {
    ok: true,
    message: existing ? "Custom Field Group updated successfully!" : "Custom Field Group created successfully!",
    id: String(doc._id),
  };
}
