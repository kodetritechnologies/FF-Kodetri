"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { sendMail } from "@/lib/mail";
import { plainText } from "@/lib/security/sanitize";
import { saveSetting, type SeoSettings } from "@/lib/settings";
import { ADMIN_THEME_SETTING_KEY } from "@/lib/admin/theme";
import {
  DEFAULT_ADMIN_THEME,
  HEX_COLOR_RE,
  normalizeAdminTheme,
} from "@/lib/admin/palette";
import { clearWebsiteCache } from "@/lib/site/site-cache";
import { clearSiteCache, getSite } from "@/lib/site";
import { clearWebsiteLookupCache } from "@/lib/tenant/context";
import { Language } from "@/models/Language";
import type { SiteSettings } from "@/models/Setting";
import { Website } from "@/models/Website";

const DENIED = "You do not have permission to change settings.";

function toFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}

function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const generalSchema = z.object({
  name: z.string().trim().min(1, "Site name is required").max(80),
  timezone: z.string().refine(isTimezone, "Pick a timezone"),
  type: z.enum(["informative", "ecommerce"]),
  defaultLanguage: z.string().min(2).max(8),
});

export async function saveGeneralAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { error: DENIED };

  const parsed = generalSchema.safeParse({
    name: formData.get("name"),
    timezone: formData.get("timezone"),
    type: formData.get("type"),
    defaultLanguage: formData.get("defaultLanguage"),
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const site = await getSite();
  if (!site) return { error: "Site settings are missing. Run the setup again." };

  await connectDb();
  const language = await Language.findOne({
    code: parsed.data.defaultLanguage,
    is_active: true,
  }).lean();
  if (!language) return { fieldErrors: { defaultLanguage: "Pick an active language" } };

  await Language.updateOne({ _id: language._id }, { $set: { is_default: true } });
  await Language.updateMany({ _id: { $ne: language._id } }, { $set: { is_default: false } });

  const next: SiteSettings = {
    ...site,
    name: plainText(parsed.data.name),
    timezone: parsed.data.timezone,
    type: parsed.data.type,
    defaultLanguage: language.code,
  };
  await saveSetting("site", next);
  await Website.updateOne(
    { _id: actor.websiteId },
    { $set: { name: next.name, timezone: next.timezone, type: next.type, default_language: next.defaultLanguage } },
  );
  clearWebsiteLookupCache();
  await clearSiteCache();
  await logActivity({
    module: "Setting",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    summary: "Updated general settings",
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "General settings saved." };
}

const seoSchema = z.object({
  titleTemplate: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v.includes("%s"), "Include %s where the page title should appear"),
  defaultDescription: z.string().trim().max(300, "Use at most 300 characters"),
  googleVerification: z
    .string()
    .trim()
    .max(100)
    .regex(/^[A-Za-z0-9_\-]*$/, "Paste only the code, not the whole tag"),
});

export async function saveSeoAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { error: DENIED };

  const parsed = seoSchema.safeParse({
    titleTemplate: formData.get("titleTemplate"),
    defaultDescription: formData.get("defaultDescription") ?? "",
    googleVerification: formData.get("googleVerification") ?? "",
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const seo: SeoSettings = {
    titleTemplate: plainText(parsed.data.titleTemplate),
    defaultDescription: plainText(parsed.data.defaultDescription),
    googleVerification: parsed.data.googleVerification,
    allowIndexing: formData.get("allowIndexing") === "on",
  };
  await saveSetting("seo", seo);
  await logActivity({
    module: "Setting",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    summary: "Updated SEO settings",
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "SEO settings saved." };
}

const adminThemeSchema = z.object({
  preset: z.string().trim().max(40).default("custom"),
  design: z
    .enum([
      "classic",
      "ios-glass",
      "liquid-glass",
      "dark-glass",
      "neon-glass",
      "floating",
      "minimal-line",
      "bento-studio",
      "nordic-soft",
      "dark-pro",
      "neo-brutal",
      "compact-pro",
    ])
    .default("classic"),
  primary: z.string().trim().regex(HEX_COLOR_RE, "Pick a valid primary hex color"),
  sidebar: z.string().trim().regex(HEX_COLOR_RE, "Pick a valid sidebar hex color"),
  background: z.string().trim().regex(HEX_COLOR_RE, "Pick a valid background hex color"),
  accent: z.string().trim().regex(HEX_COLOR_RE, "Pick a valid accent hex color"),
});

export async function saveAdminThemeAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { error: DENIED };

  const isReset = formData.get("intent") === "reset";
  let next = DEFAULT_ADMIN_THEME;

  if (!isReset) {
    const parsed = adminThemeSchema.safeParse({
      preset: formData.get("preset") ?? "custom",
      design: formData.get("design") ?? "classic",
      primary: formData.get("primary"),
      sidebar: formData.get("sidebar"),
      background: formData.get("background"),
      accent: formData.get("accent"),
    });
    if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
    next = normalizeAdminTheme(parsed.data);
  }

  await saveSetting(ADMIN_THEME_SETTING_KEY, next);
  await Promise.all([clearWebsiteCache(actor.websiteId), clearSiteCache()]);
  await logActivity({
    module: "Setting",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    summary: isReset
      ? "Reset admin panel theme to default"
      : `Updated admin panel theme (${next.preset} · ${next.design})`,
  });
  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message: isReset ? "Admin panel theme reset to default." : "Admin panel theme saved.",
  };
}

export async function sendTestEmailAction(): Promise<FormState> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { error: DENIED };

  const site = await getSite();
  const sent = await sendMail({
    source: "Test email",
    to: actor.email,
    subject: `Test email from ${site?.name ?? "your website"}`,
    text: "This is a test email. If you can read it, your email settings work.",
  });
  return sent
    ? { ok: true, message: `Test email sent to ${actor.email}.` }
    : {
        error:
          "The test email could not be sent. Check the SMTP details in .env.local and the server log.",
      };
}
