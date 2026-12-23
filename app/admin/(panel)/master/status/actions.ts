"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { MasterActionResult } from "@/components/admin/master-ui";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { toSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { fieldErrors, isId, typeFrom } from "@/lib/master/common";
import { STATUS_COLORS } from "@/lib/master/status-colors";
import { plainText } from "@/lib/security/sanitize";
import { Page } from "@/models/Page";
import { Status } from "@/models/Status";

const LIST = "/admin/master/status";

const schema = z.object({
  name: z.string().trim().min(1, "Status name is required").max(50, "Use at most 50 characters"),
  type: z.string().min(1, "Type is required"),
  color: z.enum(STATUS_COLORS, { error: "Color is required" }),
  short_descr: z.string().trim().max(200, "Use at most 200 characters"),
});

export async function saveStatusAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("Status", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };

  const parsed = schema.safeParse({
    name: formData.get("name") ?? "",
    type: typeFrom(formData),
    color: formData.get("color") ?? "",
    short_descr: formData.get("short_descr") ?? "",
  });
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error.issues);
    if (String(formData.get("type")) === "other" && errors.type) errors.type = "Please specify the custom type.";
    return { fieldErrors: errors };
  }
  const data = parsed.data;
  const isDefault = formData.get("is_default") === "on";

  await connectDb();
  const existing = id ? (isId(id) ? await Status.findById(id) : null) : null;
  if (id && !existing) return { error: "This status no longer exists." };

  // The app finds built-in statuses by slug and type, so those two never change.
  const group = existing?.is_system ? existing.group : data.type;
  const slug = existing?.is_system ? existing.slug : toSlug(plainText(data.name));
  if (!slug) return { fieldErrors: { name: "Use letters or numbers in the name" } };
  if (await Status.exists({ group, slug, ...(existing ? { _id: { $ne: existing._id } } : {}) })) {
    return { fieldErrors: { name: "This status already exists for this type" } };
  }

  const values = { name: plainText(data.name), group, slug, color: data.color, short_descr: plainText(data.short_descr), is_default: isDefault };
  let statusId = id;
  if (existing) {
    existing.set(values);
    await existing.save();
  } else {
    const last = await Status.findOne({ group }).sort({ sort_order: -1 }).select("sort_order").lean();
    statusId = String((await new Status({ ...values, sort_order: (last?.sort_order ?? -1) + 1 }).save())._id);
  }
  // One default per type.
  if (isDefault) await Status.updateMany({ group, _id: { $ne: statusId } }, { $set: { is_default: false } });

  await logActivity({ module: "Status", action: existing ? "updated" : "created", actorId: actor.id, actorName: actor.name, targetId: statusId, summary: `Status "${values.name}" ${existing ? "updated" : "created"}` });
  revalidatePath(LIST);
  redirect(existing ? `${LIST}/${statusId}/edit?notice=updated` : `${LIST}?notice=created`);
}

export async function deleteStatusAction(id: string): Promise<MasterActionResult> {
  const actor = await authorize("Status", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to delete statuses." };
  if (!isId(id)) return { ok: false, message: "Status not found" };

  await connectDb();
  const status = await Status.findById(id).lean();
  if (!status) return { ok: false, message: "Status not found" };
  if (status.is_system) return { ok: false, message: "Built-in statuses cannot be deleted; the app relies on them." };
  if (await Page.exists({ status: status._id })) return { ok: false, message: "Pages use this status. Give them another status first." };

  await Status.deleteOne({ _id: status._id });
  await logActivity({ module: "Status", action: "deleted", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Status "${status.name}" deleted` });
  revalidatePath(LIST);
  return { ok: true, message: "Status permanently deleted successfully" };
}
