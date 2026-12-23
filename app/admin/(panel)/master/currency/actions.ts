"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { MasterActionResult } from "@/components/admin/master-ui";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { exactly, fieldErrors, isId } from "@/lib/master/common";
import { syncSiteFromMaster } from "@/lib/master/sync";
import { plainText } from "@/lib/security/sanitize";
import { Currency } from "@/models/Currency";
import { Region } from "@/models/Region";

const LIST = "/admin/master/currency";

const schema = z.object({
  name: z.string().trim().min(1, "Currency name is required").max(150, "Use at most 150 characters"),
  code: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(z.string().regex(/^[A-Z]{3}$/, "Currency code must be 3 uppercase letters (e.g., USD, INR)")),
  symbol: z.string().trim().min(1, "Symbol is required").max(10, "Use at most 10 characters"),
  icon: z
    .string()
    .trim()
    .max(50, "Use at most 50 characters")
    .regex(/^[a-z0-9\- ]*$/i, "Use an icon class such as bi-currency-rupee"),
});

export async function saveCurrencyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("Currency", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };

  const parsed = schema.safeParse({
    name: formData.get("name") ?? "",
    code: formData.get("code") ?? "",
    symbol: formData.get("symbol") ?? "",
    icon: formData.get("icon") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  const data = parsed.data;
  const makeDefault = formData.get("is_default") === "on";

  await connectDb();
  const existing = id ? (isId(id) ? await Currency.findById(id) : null) : null;
  if (id && !existing) return { error: "This currency no longer exists." };
  const others = existing ? { _id: { $ne: existing._id } } : {};
  if (await Currency.exists({ ...others, name: exactly(data.name) })) return { fieldErrors: { name: "A currency with this name already exists" } };
  if (await Currency.exists({ ...others, code: data.code })) return { fieldErrors: { code: "This currency code is already in use" } };
  if (existing?.is_default && !makeDefault) {
    return { fieldErrors: { is_default: "There must be a default currency. Make another currency the default instead." } };
  }

  const values = { name: plainText(data.name), code: data.code, symbol: plainText(data.symbol), icon: data.icon, is_default: makeDefault, is_active: true };
  let currencyId = id;
  if (existing) {
    existing.set(values);
    await existing.save();
  } else {
    currencyId = String((await new Currency(values).save())._id);
  }
  // Only one default currency; the first currency ever saved becomes it automatically.
  if (makeDefault) await Currency.updateMany({ _id: { $ne: currencyId } }, { $set: { is_default: false } });
  else if (!(await Currency.exists({ is_default: true }))) await Currency.updateOne({ _id: currencyId }, { $set: { is_default: true } });
  await syncSiteFromMaster();

  await logActivity({ module: "Currency", action: existing ? "updated" : "created", actorId: actor.id, actorName: actor.name, targetId: currencyId, summary: `Currency "${values.name}" ${existing ? "updated" : "created"}` });
  revalidatePath(LIST);
  revalidatePath("/", "layout");
  revalidatePath("/admin", "layout");
  redirect(`${LIST}/${currencyId}/edit?notice=${existing ? "updated" : "created"}`);
}

export async function deleteCurrencyAction(id: string): Promise<MasterActionResult> {
  const actor = await authorize("Currency", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to delete currencies." };
  if (!isId(id)) return { ok: false, message: "Currency not found" };

  await connectDb();
  const currency = await Currency.findById(id).lean();
  if (!currency) return { ok: false, message: "Currency not found" };
  if (currency.is_default) return { ok: false, message: "The default currency cannot be deleted. Make another currency the default first." };
  if (await Region.exists({ currency: currency._id })) return { ok: false, message: "Countries use this currency. Give them another currency first." };

  await Currency.deleteOne({ _id: currency._id });
  await syncSiteFromMaster();
  await logActivity({ module: "Currency", action: "deleted", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Currency "${currency.name}" deleted` });
  revalidatePath(LIST);
  revalidatePath("/", "layout");
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Currency deleted successfully!" };
}
