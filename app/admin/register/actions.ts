"use server";

import { headers } from "next/headers";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { connectDb } from "@/lib/db";
import { getRequestMeta } from "@/lib/http/request-meta";
import { createWebsiteSsoUrl } from "@/lib/platform/auth";
import { ensurePlatformBootstrapped } from "@/lib/platform/bootstrap";
import {
  listPlatformCurrencies,
  listPlatformLanguages,
  listPlatformRegions,
  listPlatformTimezones,
} from "@/lib/platform/masters";
import {
  registerCompleteSchema,
  registerWebsiteStepSchema,
  RESERVED_SITE_SLUGS,
  slugifyWebsiteName,
  zodToFlatErrors,
  type RegisterCompleteInput,
  type RegisterFieldErrors,
} from "@/lib/platform/register-schema";
import { createAndSeedWebsite } from "@/lib/platform/seed-website";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { runWithoutWebsiteScope } from "@/lib/tenant/context";
import { listThemeCategories, themeMetaMap } from "@/lib/theme/categories";
import { catalogThemes } from "@/lib/theme/loader";
import { Admin } from "@/models/Admin";
import { Website } from "@/models/Website";

export type SlugCheckResult = { ok: boolean; slug: string; error?: string };

export async function checkWebsiteSlugAction(rawSlug: string): Promise<SlugCheckResult> {
  const slug = slugifyWebsiteName(rawSlug);
  const parsed = registerWebsiteStepSchema.shape.slug.safeParse(slug);
  if (!parsed.success) {
    return { ok: false, slug, error: parsed.error.issues[0]?.message ?? "Invalid subdomain" };
  }

  await ensurePlatformBootstrapped();
  await connectDb();
  const exists = await Website.exists({ slug: parsed.data });
  if (exists) {
    return { ok: false, slug: parsed.data, error: "This subdomain is already taken. Try another." };
  }
  return { ok: true, slug: parsed.data };
}

export type RegisterResult =
  | { ok: true; redirectUrl: string }
  | { ok: false; error?: string; fieldErrors?: RegisterFieldErrors };

export async function registerWebsiteAction(input: RegisterCompleteInput): Promise<RegisterResult> {
  const meta = await getRequestMeta();
  const limit = await checkRateLimit({
    scope: "admin-register",
    identifier: meta.ip,
    max: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!limit.allowed) {
    const mins = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
    return {
      ok: false,
      error: `Too many registrations from your IP. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`,
    };
  }

  const normalized: RegisterCompleteInput = {
    ...input,
    website: {
      ...input.website,
      slug: slugifyWebsiteName(input.website.slug),
      countryId: (input.website.countryId || "").trim(),
      stateId: (input.website.stateId || "").trim(),
      cityId: (input.website.cityId || "").trim(),
      regionId: (
        input.website.cityId ||
        input.website.stateId ||
        input.website.countryId ||
        input.website.regionId ||
        ""
      ).trim(),
      postalCode: (input.website.postalCode || "").trim(),
      landmark: (input.website.landmark || "").trim(),
      street: (input.website.street || "").trim(),
    },
    design: {
      ...input.design,
      categoryId: (input.design.categoryId || "").trim(),
      theme: (input.design.theme || "").trim(),
      languages: [...new Set(input.design.languages)],
    },
    admin: {
      ...input.admin,
      email: input.admin.email.trim().toLowerCase(),
    },
  };

  const parsed = registerCompleteSchema.safeParse(normalized);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please review the highlighted fields.",
      fieldErrors: zodToFlatErrors(parsed.error),
    };
  }

  const { website, design, store, admin } = parsed.data;
  if (RESERVED_SITE_SLUGS.has(website.slug)) {
    return {
      ok: false,
      fieldErrors: { "website.slug": "That subdomain is reserved." },
    };
  }

  await ensurePlatformBootstrapped();
  await connectDb();

  const [metaMap, activeThemeCategories, activeTimezones, activeCurrencies, activeLanguages, activeRegions] =
    await Promise.all([
      themeMetaMap({ activeOnlyCategories: true }),
      listThemeCategories({ activeOnly: true, type: "theme" }),
      listPlatformTimezones({ activeOnly: true }),
      listPlatformCurrencies({ activeOnly: true }),
      listPlatformLanguages({ activeOnly: true }),
      listPlatformRegions({ activeOnly: true }),
    ]);

  if (!activeTimezones.some((tz) => tz.name === website.timezone)) {
    return {
      ok: false,
      fieldErrors: { "website.timezone": "Selected timezone is not enabled in Super Admin." },
    };
  }

  const regionById = new Map(activeRegions.map((r) => [r.id, r]));
  if (website.countryId && !regionById.has(website.countryId)) {
    return {
      ok: false,
      fieldErrors: { "website.countryId": "Selected country is unavailable or hidden." },
    };
  }
  if (website.stateId) {
    const stateRow = regionById.get(website.stateId);
    if (!stateRow || (website.countryId && stateRow.parent !== website.countryId)) {
      return {
        ok: false,
        fieldErrors: { "website.stateId": "Selected state is unavailable for the chosen country." },
      };
    }
  }
  if (website.cityId) {
    const cityRow = regionById.get(website.cityId);
    if (!cityRow || (website.stateId && cityRow.parent !== website.stateId)) {
      return {
        ok: false,
        fieldErrors: { "website.cityId": "Selected city is unavailable for the chosen state." },
      };
    }
  }
  if (website.regionId && !regionById.has(website.regionId)) {
    return {
      ok: false,
      fieldErrors: { "website.regionId": "Selected region is unavailable or hidden." },
    };
  }

  if (!activeCurrencies.some((c) => c.code === design.currency)) {
    return {
      ok: false,
      fieldErrors: { "design.currency": "Selected currency is not enabled in Super Admin." },
    };
  }

  const activeLangCodes = new Set(activeLanguages.map((l) => l.code));
  if (
    design.languages.some((code) => !activeLangCodes.has(code)) ||
    !activeLangCodes.has(design.defaultLanguage)
  ) {
    return {
      ok: false,
      fieldErrors: { "design.languages": "One or more selected languages are disabled in Super Admin." },
    };
  }

  if (activeThemeCategories.length > 0) {
    const validCat = activeThemeCategories.some((c) => c.id === design.categoryId);
    if (!design.categoryId || !validCat) {
      return {
        ok: false,
        fieldErrors: { "design.categoryId": "Please select a website category." },
      };
    }
  }

  const validThemes = catalogThemes()
    .filter((entry) => (metaMap.get(entry.id)?.approvalStatus ?? "approved") === "approved")
    .map((entry) => entry.id);
  if (design.theme && !validThemes.includes(design.theme)) {
    return {
      ok: false,
      fieldErrors: { "design.theme": "Selected theme is unavailable or awaiting approval." },
    };
  }
  if (design.theme && design.categoryId) {
    const assignedIds = (metaMap.get(design.theme)?.categories ?? []).map((c) => c.id);
    if (!assignedIds.includes(design.categoryId)) {
      return {
        ok: false,
        fieldErrors: { "design.theme": "Selected theme does not belong to the chosen website category." },
      };
    }
  }

  if (await Website.exists({ slug: website.slug })) {
    return {
      ok: false,
      fieldErrors: { "website.slug": "This subdomain is already taken. Try another." },
    };
  }

  let passwordHash: string | null = null;
  let accountError: string | null = null;
  await runWithoutWebsiteScope(async () => {
    const existingAdmins = await Admin.find({ email: admin.email, deleted_at: null })
      .sort({ is_primary: -1, created_at: 1 })
      .select("+password_hash status")
      .lean();
    if (existingAdmins.length === 0) return;

    const activeAdmins = existingAdmins.filter((a) => a.status === "active");
    if (activeAdmins.length === 0) {
      accountError = "suspended";
      return;
    }
    for (const candidate of activeAdmins) {
      if (await verifyPassword(admin.password, candidate.password_hash || undefined)) {
        passwordHash = candidate.password_hash || null;
        return;
      }
    }
    accountError = "wrong_password";
  });

  if (accountError === "suspended") {
    return {
      ok: false,
      fieldErrors: { "admin.email": "This email account is suspended." },
    };
  }
  if (accountError === "wrong_password") {
    return {
      ok: false,
      fieldErrors: {
        "admin.email": "An account with this email already exists — enter its password to add another website, or use a different email.",
      },
    };
  }

  const finalPasswordHash = passwordHash ?? (await hashPassword(admin.password));

  try {
    const createdSite = await createAndSeedWebsite({
      name: website.siteName,
      slug: website.slug,
      categoryId: design.categoryId || undefined,
      regionId: website.regionId || undefined,
      countryId: website.countryId || undefined,
      stateId: website.stateId || undefined,
      cityId: website.cityId || undefined,
      postalCode: website.postalCode || undefined,
      landmark: website.landmark || undefined,
      street: website.street || undefined,
      type: design.type,
      theme: design.theme,
      timezone: website.timezone,
      defaultLanguage: design.defaultLanguage,
      languages: design.languages,
      currencyCode: design.currency,
      paymentGateways: design.type === "ecommerce" ? store.gateways : undefined,
      importSample: Boolean(design.theme && design.importSample),
      adminEmail: admin.email,
      adminPasswordHash: finalPasswordHash,
      adminFirstName: admin.firstName,
      adminLastName: admin.lastName,
      adminPhone: admin.phone,
    });

    // Ensure headers are readable when building SSO redirect URL for localhost/custom port.
    await headers().catch(() => null);
    const ssoUrl = await runWithoutWebsiteScope(() =>
      createWebsiteSsoUrl({
        websiteId: String(createdSite._id),
        actorType: "admin",
      }),
    );
    return { ok: true, redirectUrl: ssoUrl };
  } catch (error) {
    const err = error as { code?: number; message?: string };
    if (err.code === 11000) {
      return {
        ok: false,
        fieldErrors: { "website.slug": "This subdomain is already taken. Try another." },
      };
    }
    return { ok: false, error: err.message || "Could not create website." };
  }
}
