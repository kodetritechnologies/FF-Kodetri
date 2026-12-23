"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { MasterActionResult } from "@/components/admin/master-ui";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { exactly, fieldErrors, isId, typeFrom } from "@/lib/master/common";
import { plainText } from "@/lib/security/sanitize";
import { Unit } from "@/models/Unit";

const LIST = "/admin/master/unit";

const schema = z.object({
  name: z.string().trim().min(1, "Unit Name is required.").max(50, "Use at most 50 characters"),
  symbol: z.string().trim().min(1, "Symbol is required.").max(10, "Use at most 10 characters"),
  type: z.string().min(1, "Please select a Type."),
  conversion_factor: z
    .string()
    .trim()
    .transform((value) => (value === "" ? 1 : Number(value)))
    .pipe(z.number({ error: "Enter a number" }).min(0, "Use 0 or more").max(1_000_000_000, "That number is too large")),
});

export async function saveUnitAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("Unit", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };

  const parsed = schema.safeParse({
    name: formData.get("name") ?? "",
    symbol: formData.get("symbol") ?? "",
    type: typeFrom(formData),
    conversion_factor: String(formData.get("conversion_factor") ?? ""),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  const data = parsed.data;
  const isDefault = formData.get("is_default") === "on";

  await connectDb();
  const existing = id ? (isId(id) ? await Unit.findById(id) : null) : null;
  if (id && !existing) return { error: "This unit no longer exists." };
  const others = existing ? { _id: { $ne: existing._id } } : {};
  if (await Unit.exists({ ...others, $or: [{ symbol: exactly(data.symbol) }, { short_name: exactly(data.symbol) }] })) {
    return { fieldErrors: { symbol: "Another unit already uses this symbol" } };
  }
  if (await Unit.exists({ ...others, type: data.type, name: exactly(data.name) })) {
    return { fieldErrors: { name: "A unit with this name already exists for this type" } };
  }

  const values = { name: plainText(data.name), symbol: plainText(data.symbol), short_name: "", type: data.type, conversion_factor: data.conversion_factor, is_default: isDefault, is_active: true };
  let unitId = id;
  if (existing) {
    existing.set(values);
    await existing.save();
  } else {
    unitId = String((await new Unit(values).save())._id);
  }
  // One base unit per type.
  if (isDefault) await Unit.updateMany({ type: data.type, _id: { $ne: unitId } }, { $set: { is_default: false } });

  await logActivity({ module: "Unit", action: existing ? "updated" : "created", actorId: actor.id, actorName: actor.name, targetId: unitId, summary: `Unit "${values.name}" ${existing ? "updated" : "created"}` });
  revalidatePath(LIST);
  redirect(existing ? `${LIST}/${unitId}/edit?notice=updated` : `${LIST}?notice=created`);
}

export async function deleteUnitAction(id: string): Promise<MasterActionResult> {
  const actor = await authorize("Unit", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to delete units." };
  if (!isId(id)) return { ok: false, message: "Unit not found" };
  await connectDb();
  const unit = await Unit.findById(id).lean();
  if (!unit) return { ok: false, message: "Unit not found" };
  await Unit.deleteOne({ _id: unit._id });
  await logActivity({ module: "Unit", action: "deleted", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Unit "${unit.name}" deleted` });
  revalidatePath(LIST);
  return { ok: true, message: "Unit deleted successfully" };
}
