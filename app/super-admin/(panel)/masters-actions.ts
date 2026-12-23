"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { exactly, fieldErrors, isId, linesOf, typeFrom, withDescendants, wouldLoop } from "@/lib/master/common";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { ensurePlatformMastersSeeded } from "@/lib/platform/masters";
import { plainText } from "@/lib/security/sanitize";
import { PlatformCurrency } from "@/models/PlatformCurrency";
import { PlatformLanguage } from "@/models/PlatformLanguage";
import { PlatformRegion } from "@/models/PlatformRegion";
import { PlatformTimezone } from "@/models/PlatformTimezone";
import { Website } from "@/models/Website";

const REGIONS_LIST = "/super-admin/regions";
const CURRENCIES_LIST = "/super-admin/currencies";
const LANGUAGES_LIST = "/super-admin/languages";
const TIMEZONES_LIST = "/super-admin/timezones";

function revalidateMasters(listPath: string) {
  revalidatePath(listPath);
  revalidatePath("/admin/register");
}

function normaliseLanguageCode(code: string): string {
  const [language, region] = code.trim().split("-");
  return region !== undefined ? `${language.toLowerCase()}-${region.toUpperCase()}` : language.toLowerCase();
}

function isValidTimeZone(zone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/* ========================================================================== */
/*                                   REGIONS                                  */
/* ========================================================================== */

export async function superSaveRegionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  const type = typeFrom(formData);
  const rawName = String(formData.get("name") ?? "");
  const names = linesOf(id ? rawName.replace(/\r?\n/g, " ") : rawName, 150, id ? 1 : 100);
  const parentId = String(formData.get("parent") ?? "").trim();
  const currencyId = String(formData.get("currency") ?? "").trim();
  const featured = formData.get("is_featured") === "on";

  const errors: Record<string, string> = {};
  if (names.length === 0) errors.name = "Please enter at least one region name.";
  if (!type) {
    errors.type =
      String(formData.get("type")) === "other"
        ? "Please specify the new region type name."
        : "Please select a Region Type.";
  }
  if (Object.keys(errors).length > 0) return { fieldErrors: errors };

  await connectDb();
  const existing = id ? (isId(id) ? await PlatformRegion.findById(id) : null) : null;
  if (id && !existing) return { error: "This region no longer exists." };

  let parent: string | null = null;
  if (parentId) {
    if (!isId(parentId) || !(await PlatformRegion.exists({ _id: parentId }))) {
      return { fieldErrors: { parent: "Pick a valid parent region." } };
    }
    if (existing && (await wouldLoop(PlatformRegion, String(existing._id), parentId))) {
      return { fieldErrors: { parent: "A region cannot sit inside itself." } };
    }
    parent = parentId;
  }

  let currency: string | null = null;
  if (type === "country" && currencyId) {
    if (!isId(currencyId) || !(await PlatformCurrency.exists({ _id: currencyId }))) {
      return { fieldErrors: { currency: "Pick a valid currency." } };
    }
    currency = currencyId;
  }

  for (const name of names) {
    const duplicate = await PlatformRegion.exists({
      parent,
      name: exactly(name),
      ...(existing ? { _id: { $ne: existing._id } } : {}),
    });
    if (duplicate) return { fieldErrors: { name: `"${name}" already exists here.` } };
  }

  if (existing) {
    existing.set({
      name: plainText(names[0]),
      type,
      parent,
      currency,
      is_featured: featured,
    });
    await existing.save();
    revalidateMasters(REGIONS_LIST);
    redirect(`${REGIONS_LIST}?saved=updated`);
  }

  for (const name of names) {
    await new PlatformRegion({
      name: plainText(name),
      type,
      parent,
      currency,
      is_featured: featured,
      is_active: true,
    }).save();
  }

  revalidateMasters(REGIONS_LIST);
  redirect(`${REGIONS_LIST}?saved=created&count=${names.length}`);
}

export async function superToggleRegionAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (!isId(id)) return;
  await connectDb();
  const region = await PlatformRegion.findById(id);
  if (!region) return;
  region.is_active = !region.is_active;
  await region.save();
  revalidateMasters(REGIONS_LIST);
}

export async function superDeleteRegionAction(id: string): Promise<{ ok: boolean; error?: string }> {
  await requireSuperAdmin();
  if (!isId(id)) return { ok: false, error: "Region not found." };
  await connectDb();
  const region = await PlatformRegion.findById(id).lean();
  if (!region) return { ok: false, error: "Region not found." };

  const branch = await withDescendants(PlatformRegion, id);
  await Website.updateMany({ region_id: { $in: branch } }, { $set: { region_id: null } });
  await PlatformRegion.deleteMany({ _id: { $in: branch } });
  revalidateMasters(REGIONS_LIST);
  return { ok: true };
}

/* ========================================================================== */
/*                                 CURRENCIES                                 */
/* ========================================================================== */

const currencySchema = z.object({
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
    .regex(/^[a-z0-9\- ]*$/i, "Use a Bootstrap icon class such as bi-currency-rupee"),
});

export async function superSaveCurrencyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  await ensurePlatformMastersSeeded();
  const id = String(formData.get("id") ?? "").trim();

  const parsed = currencySchema.safeParse({
    name: formData.get("name") ?? "",
    code: formData.get("code") ?? "",
    symbol: formData.get("symbol") ?? "",
    icon: formData.get("icon") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  const data = parsed.data;
  const makeDefault = formData.get("is_default") === "on";

  await connectDb();
  const existing = id ? (isId(id) ? await PlatformCurrency.findById(id) : null) : null;
  if (id && !existing) return { error: "This currency no longer exists." };

  const others = existing ? { _id: { $ne: existing._id } } : {};
  if (await PlatformCurrency.exists({ ...others, name: exactly(data.name) })) {
    return { fieldErrors: { name: "A currency with this name already exists." } };
  }
  if (await PlatformCurrency.exists({ ...others, code: data.code })) {
    return { fieldErrors: { code: "This currency code is already in use." } };
  }
  if (existing?.is_default && !makeDefault) {
    return { fieldErrors: { is_default: "One currency must remain default. Make another currency default instead." } };
  }

  let savedId = id;
  if (existing) {
    existing.set({
      name: plainText(data.name),
      code: data.code,
      symbol: plainText(data.symbol),
      icon: data.icon,
      is_default: makeDefault,
      is_active: makeDefault ? true : existing.is_active,
    });
    await existing.save();
  } else {
    const created = await new PlatformCurrency({
      name: plainText(data.name),
      code: data.code,
      symbol: plainText(data.symbol),
      icon: data.icon,
      is_default: makeDefault,
      is_active: true,
    }).save();
    savedId = String(created._id);
  }

  if (makeDefault) {
    await PlatformCurrency.updateMany({ _id: { $ne: savedId } }, { $set: { is_default: false } });
  } else if (!(await PlatformCurrency.exists({ is_default: true }))) {
    await PlatformCurrency.updateOne({ _id: savedId }, { $set: { is_default: true, is_active: true } });
  }

  revalidateMasters(CURRENCIES_LIST);
  revalidateMasters(REGIONS_LIST);
  redirect(`${CURRENCIES_LIST}?saved=${existing ? "updated" : "created"}`);
}

export async function superToggleCurrencyAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (!isId(id)) return;
  await connectDb();
  const doc = await PlatformCurrency.findById(id);
  if (!doc || doc.is_default) return;
  doc.is_active = !doc.is_active;
  await doc.save();
  revalidateMasters(CURRENCIES_LIST);
}

export async function superSetDefaultCurrencyAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (!isId(id)) return;
  await connectDb();
  const doc = await PlatformCurrency.findById(id);
  if (!doc) return;
  await PlatformCurrency.updateMany({ _id: { $ne: doc._id } }, { $set: { is_default: false } });
  doc.is_default = true;
  doc.is_active = true;
  await doc.save();
  revalidateMasters(CURRENCIES_LIST);
}

export async function superDeleteCurrencyAction(id: string): Promise<{ ok: boolean; error?: string }> {
  await requireSuperAdmin();
  if (!isId(id)) return { ok: false, error: "Currency not found." };
  await connectDb();
  const currency = await PlatformCurrency.findById(id).lean();
  if (!currency) return { ok: false, error: "Currency not found." };
  if (currency.is_default) {
    return { ok: false, error: "The default currency cannot be deleted. Make another currency default first." };
  }
  await PlatformRegion.updateMany({ currency: currency._id }, { $set: { currency: null } });
  await PlatformCurrency.deleteOne({ _id: currency._id });
  revalidateMasters(CURRENCIES_LIST);
  revalidateMasters(REGIONS_LIST);
  return { ok: true };
}

/* ========================================================================== */
/*                                 LANGUAGES                                  */
/* ========================================================================== */

const RTL_LANGUAGE_PREFIXES = new Set(["ar", "arc", "dv", "fa", "ha", "he", "khw", "ks", "ku", "ps", "sd", "ug", "ur", "yi"]);

function inferLanguageDirection(code: string): "ltr" | "rtl" {
  const base = code.split("-")[0]?.toLowerCase() ?? "";
  return RTL_LANGUAGE_PREFIXES.has(base) ? "rtl" : "ltr";
}

const languageSchema = z.object({
  name: z.string().trim().min(1, "Language name is required").max(100, "Use at most 100 characters"),
  code: z
    .string()
    .trim()
    .min(1, "Language code is required")
    .transform(normaliseLanguageCode)
    .pipe(z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2,3})?$/, "Invalid code format (e.g., en or en-US)")),
});

export async function superSaveLanguageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  await ensurePlatformMastersSeeded();
  const id = String(formData.get("id") ?? "").trim();

  const parsed = languageSchema.safeParse({
    name: formData.get("name") ?? "",
    code: formData.get("code") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  const data = parsed.data;
  const makeDefault = formData.get("is_default") === "on";
  const inferredDirection = inferLanguageDirection(data.code);

  await connectDb();
  const existing = id ? (isId(id) ? await PlatformLanguage.findById(id) : null) : null;
  if (id && !existing) return { error: "This language no longer exists." };

  const others = existing ? { _id: { $ne: existing._id } } : {};
  if (await PlatformLanguage.exists({ ...others, code: exactly(data.code) })) {
    return { fieldErrors: { code: "This language code is already in use." } };
  }
  if (existing?.is_default && !makeDefault) {
    return { fieldErrors: { is_default: "One language must remain default. Make another language default instead." } };
  }

  let savedId = id;
  if (existing) {
    existing.set({
      name: plainText(data.name),
      code: data.code,
      direction: existing.direction || inferredDirection,
      is_default: makeDefault,
      is_active: makeDefault ? true : existing.is_active,
    });
    await existing.save();
  } else {
    const created = await new PlatformLanguage({
      name: plainText(data.name),
      code: data.code,
      direction: inferredDirection,
      is_default: makeDefault,
      is_active: true,
    }).save();
    savedId = String(created._id);
  }

  if (makeDefault) {
    await PlatformLanguage.updateMany({ _id: { $ne: savedId } }, { $set: { is_default: false } });
  } else if (!(await PlatformLanguage.exists({ is_default: true }))) {
    await PlatformLanguage.updateOne({ _id: savedId }, { $set: { is_default: true, is_active: true } });
  }

  revalidateMasters(LANGUAGES_LIST);
  redirect(`${LANGUAGES_LIST}?saved=${existing ? "updated" : "created"}`);
}

export async function superToggleLanguageAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (!isId(id)) return;
  await connectDb();
  const doc = await PlatformLanguage.findById(id);
  if (!doc || doc.is_default) return;
  doc.is_active = !doc.is_active;
  await doc.save();
  revalidateMasters(LANGUAGES_LIST);
}

export async function superSetDefaultLanguageAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (!isId(id)) return;
  await connectDb();
  const doc = await PlatformLanguage.findById(id);
  if (!doc) return;
  await PlatformLanguage.updateMany({ _id: { $ne: doc._id } }, { $set: { is_default: false } });
  doc.is_default = true;
  doc.is_active = true;
  await doc.save();
  revalidateMasters(LANGUAGES_LIST);
}

export async function superDeleteLanguageAction(id: string): Promise<{ ok: boolean; error?: string }> {
  await requireSuperAdmin();
  if (!isId(id)) return { ok: false, error: "Language not found." };
  await connectDb();
  const doc = await PlatformLanguage.findById(id).lean();
  if (!doc) return { ok: false, error: "Language not found." };
  if (doc.is_default) {
    return { ok: false, error: "The default language cannot be deleted. Make another language default first." };
  }
  await PlatformLanguage.deleteOne({ _id: doc._id });
  revalidateMasters(LANGUAGES_LIST);
  return { ok: true };
}

/* ========================================================================== */
/*                                 TIMEZONES                                  */
/* ========================================================================== */

const timezoneSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Timezone identifier is required")
    .max(80, "Use at most 80 characters")
    .refine(isValidTimeZone, "Enter a valid IANA timezone (e.g., UTC, Asia/Kolkata, America/New_York)"),
  label: z.string().trim().max(140, "Use at most 140 characters"),
});

export async function superSaveTimezoneAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  await ensurePlatformMastersSeeded();
  const id = String(formData.get("id") ?? "").trim();

  const parsed = timezoneSchema.safeParse({
    name: formData.get("name") ?? "",
    label: formData.get("label") ?? "",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  const data = parsed.data;
  const label = plainText(data.label) || data.name;
  const makeDefault = formData.get("is_default") === "on";

  await connectDb();
  const existing = id ? (isId(id) ? await PlatformTimezone.findById(id) : null) : null;
  if (id && !existing) return { error: "This timezone no longer exists." };

  const others = existing ? { _id: { $ne: existing._id } } : {};
  if (await PlatformTimezone.exists({ ...others, name: exactly(data.name) })) {
    return { fieldErrors: { name: "This timezone already exists." } };
  }
  if (existing?.is_default && !makeDefault) {
    return { fieldErrors: { is_default: "One timezone must remain default. Make another timezone default instead." } };
  }

  let savedId = id;
  if (existing) {
    existing.set({
      name: data.name,
      label,
      is_default: makeDefault,
      is_active: makeDefault ? true : existing.is_active,
    });
    await existing.save();
  } else {
    const created = await new PlatformTimezone({
      name: data.name,
      label,
      is_default: makeDefault,
      is_active: true,
    }).save();
    savedId = String(created._id);
  }

  if (makeDefault) {
    await PlatformTimezone.updateMany({ _id: { $ne: savedId } }, { $set: { is_default: false } });
  } else if (!(await PlatformTimezone.exists({ is_default: true }))) {
    await PlatformTimezone.updateOne({ _id: savedId }, { $set: { is_default: true, is_active: true } });
  }

  revalidateMasters(TIMEZONES_LIST);
  redirect(`${TIMEZONES_LIST}?saved=${existing ? "updated" : "created"}`);
}

export async function superToggleTimezoneAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (!isId(id)) return;
  await connectDb();
  const doc = await PlatformTimezone.findById(id);
  if (!doc || doc.is_default) return;
  doc.is_active = !doc.is_active;
  await doc.save();
  revalidateMasters(TIMEZONES_LIST);
}

export async function superSetDefaultTimezoneAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  if (!isId(id)) return;
  await connectDb();
  const doc = await PlatformTimezone.findById(id);
  if (!doc) return;
  await PlatformTimezone.updateMany({ _id: { $ne: doc._id } }, { $set: { is_default: false } });
  doc.is_default = true;
  doc.is_active = true;
  await doc.save();
  revalidateMasters(TIMEZONES_LIST);
}

export async function superDeleteTimezoneAction(id: string): Promise<{ ok: boolean; error?: string }> {
  await requireSuperAdmin();
  if (!isId(id)) return { ok: false, error: "Timezone not found." };
  await connectDb();
  const doc = await PlatformTimezone.findById(id).lean();
  if (!doc) return { ok: false, error: "Timezone not found." };
  if (doc.is_default) {
    return { ok: false, error: "The default timezone cannot be deleted. Make another timezone default first." };
  }
  await PlatformTimezone.deleteOne({ _id: doc._id });
  revalidateMasters(TIMEZONES_LIST);
  return { ok: true };
}
