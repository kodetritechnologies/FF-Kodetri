"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { slugify } from "@/lib/format";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { invalidateWebsitePlansCache } from "@/lib/platform/plans";
import { plainText } from "@/lib/security/sanitize";
import { PLAN_WEBSITE_TYPES, WebsitePlan } from "@/models/WebsitePlan";

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

const planSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Plan name is required.").max(120),
  slug: z.string().trim().max(120),
  tagline: z.string().trim().max(240).default(""),
  badge: z.string().trim().max(40).default(""),
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/, "Enter a 3-letter currency code (e.g., INR)."),
  monthly_price: z.coerce.number().finite().min(0, "Monthly price cannot be negative."),
  yearly_price: z.coerce.number().finite().min(0, "Yearly price cannot be negative."),
  trial_days: z.coerce.number().int().min(0, "0 to 365 days.").max(365, "0 to 365 days."),
  sort_order: z.coerce.number().int().min(-999).max(9999),
  website_type: z.enum(PLAN_WEBSITE_TYPES),
  features: z.string().max(5000).default(""),
});

export async function superSaveWebsitePlanAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireSuperAdmin();

  const rawSlug = String(formData.get("slug") ?? "").trim();
  const rawName = String(formData.get("name") ?? "").trim();
  const computedSlug = slugify(rawSlug || rawName);

  const parsed = planSchema.safeParse({
    id: String(formData.get("id") ?? "").trim() || undefined,
    name: rawName,
    slug: computedSlug,
    tagline: formData.get("tagline") ?? "",
    badge: formData.get("badge") ?? "",
    currency: formData.get("currency") ?? "INR",
    monthly_price: formData.get("monthly_price") ?? 0,
    yearly_price: formData.get("yearly_price") ?? 0,
    trial_days: formData.get("trial_days") ?? 0,
    sort_order: formData.get("sort_order") ?? 0,
    website_type: formData.get("website_type") ?? "all",
    features: formData.get("features") ?? "",
  });

  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const data = parsed.data;
  if (!data.slug) {
    return { fieldErrors: { slug: "Enter a valid slug (letters, numbers, hyphens)." } };
  }

  const featureLines = data.features
    .split(/\r?\n/)
    .map((line) => plainText(line.trim()).slice(0, 140))
    .filter(Boolean)
    .slice(0, 25);

  const isPopular = formData.get("is_popular") === "on";
  const isCustom = formData.get("is_custom") === "on";
  const isActive = formData.get("is_active") === "on";

  await connectDb();
  const editId = data.id && /^[0-9a-f]{24}$/.test(data.id) ? data.id : null;
  const duplicate = await WebsitePlan.findOne({
    slug: data.slug,
    deleted_at: null,
    ...(editId ? { _id: { $ne: editId } } : {}),
  })
    .select("_id")
    .lean();
  if (duplicate) {
    return { fieldErrors: { slug: "Another active plan already uses this slug." } };
  }

  const payload = {
    name: plainText(data.name),
    slug: data.slug,
    tagline: plainText(data.tagline),
    badge: plainText(data.badge),
    currency: data.currency.toUpperCase(),
    monthly_price: isCustom ? 0 : Math.round(data.monthly_price * 100) / 100,
    yearly_price: isCustom ? 0 : Math.round(data.yearly_price * 100) / 100,
    trial_days: isCustom ? 0 : data.trial_days,
    website_type: data.website_type,
    features: featureLines,
    sort_order: data.sort_order,
    is_popular: isPopular,
    is_custom: isCustom,
    is_active: isActive,
  };

  if (editId) {
    await WebsitePlan.updateOne({ _id: editId, deleted_at: null }, { $set: payload });
  } else {
    await WebsitePlan.create(payload);
  }
  invalidateWebsitePlansCache();

  revalidatePath("/super-admin/plans");
  revalidatePath("/super-admin");
  revalidatePath("/admin/plans");
  redirect(`/super-admin/plans?saved=${editId ? "updated" : "created"}`);
}

export async function superToggleWebsitePlanAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "1";
  if (!/^[0-9a-f]{24}$/.test(id)) return;
  await connectDb();
  await WebsitePlan.updateOne({ _id: id, deleted_at: null }, { $set: { is_active: active } });
  invalidateWebsitePlansCache();
  revalidatePath("/super-admin/plans");
  revalidatePath("/super-admin");
  revalidatePath("/admin/plans");
}

export async function superDeleteWebsitePlanAction(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  await requireSuperAdmin();
  if (!/^[0-9a-f]{24}$/.test(id)) return { ok: false, error: "Invalid plan ID." };
  await connectDb();
  await WebsitePlan.updateOne(
    { _id: id, deleted_at: null },
    { $set: { deleted_at: new Date(), is_active: false } },
  );
  invalidateWebsitePlansCache();
  revalidatePath("/super-admin/plans");
  revalidatePath("/super-admin");
  revalidatePath("/admin/plans");
  return { ok: true };
}
