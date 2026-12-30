"use server";

import { randomBytes } from "crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { clearChallenge, readChallenge, setChallenge } from "@/lib/auth/challenge";
import { getAuthOtpCode, hashOtp, OTP_MAX_ATTEMPTS, verifyOtpHash } from "@/lib/auth/otp";
import { connectDb } from "@/lib/db";
import { getRequestMeta } from "@/lib/http/request-meta";
import { createWebsiteSsoUrl } from "@/lib/platform/auth";
import { ensurePlatformBootstrapped } from "@/lib/platform/bootstrap";
import { effectivePrimaryDomain, websiteOrigin } from "@/lib/platform/hosts";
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
import { sendPlatformMail } from "@/lib/platform/mail";
import { runWithoutWebsiteScope } from "@/lib/tenant/context";
import { listThemeCategories, themeMetaMap } from "@/lib/theme/categories";
import { catalogThemes } from "@/lib/theme/loader";
import { Admin } from "@/models/Admin";
import { Website } from "@/models/Website";

export type SlugCheckResult = { ok: boolean; slug: string; error?: string };

export async function sendRegisterEmailOtpAction(rawEmail: string): Promise<{
  ok: boolean;
  email?: string;
  error?: string;
  message?: string;
}> {
  const email = String(rawEmail ?? "").trim().toLowerCase();
  const parsed = z.email("Enter a valid email address").safeParse(email);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter a valid email address" };
  }

  const meta = await getRequestMeta();
  const [ipLimit, emailLimit] = await Promise.all([
    checkRateLimit({ scope: "admin-register-otp-ip", identifier: meta.ip, max: 25, windowMs: 10 * 60 * 1000 }),
    checkRateLimit({ scope: "admin-register-otp", identifier: `${meta.ip}:${email}`, max: 10, windowMs: 10 * 60 * 1000 }),
  ]);
  if (!ipLimit.allowed || !emailLimit.allowed) {
    const secs = Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds, 1);
    return { ok: false, error: `Too many OTP requests. Try again in ${secs} seconds.` };
  }

  await ensurePlatformBootstrapped();
  await connectDb();

  let suspendedOnly = false;
  await runWithoutWebsiteScope(async () => {
    const existingAdmins = await Admin.find({ email, deleted_at: null })
      .select("status")
      .lean();
    if (existingAdmins.length > 0 && existingAdmins.every((a) => a.status !== "active")) {
      suspendedOnly = true;
    }
  });
  if (suspendedOnly) {
    return { ok: false, error: "This email account is suspended." };
  }

  const existingVerified = await readChallenge("admin_reg_verified");
  if (existingVerified && existingVerified.who !== email) {
    await clearChallenge("admin_reg_verified");
  }

  const nonce = randomBytes(12).toString("hex");
  const code = getAuthOtpCode();
  const codeHash = hashOtp("admin-register", `${nonce}:${email}`, code);
  await setChallenge(
    "admin_reg_otp",
    {
      who: email,
      remember: false,
      next: nonce,
      method: `${codeHash}:0`,
    },
    15,
  );

  await sendPlatformMail({
    source: "Admin registration OTP",
    to: email,
    subject: `${code} is your verification OTP`,
    text: `Your 6-digit verification code is: ${code}\n\nEnter this code on the Create Your Website screen to verify your email address. It expires in 15 minutes.`,
    template: {
      type: "admin_register_otp",
      vars: { email, code, minutes: "15" },
    },
  }).catch(() => false);

  return {
    ok: true,
    email,
    message: "Enter the 6-digit OTP sent to your email address.",
  };
}

export async function verifyRegisterEmailOtpAction(
  rawEmail: string,
  rawOtp: string,
): Promise<{ ok: boolean; verifiedEmail?: string; error?: string }> {
  const email = String(rawEmail ?? "").trim().toLowerCase();
  const parsed = z.email("Enter a valid email address").safeParse(email);
  if (!parsed.success) {
    return { ok: false, error: "Enter a valid email address." };
  }

  const otp = String(rawOtp ?? "").replace(/\D/g, "");
  if (otp.length !== 6) {
    return { ok: false, error: "Please enter the full 6-digit OTP." };
  }

  const meta = await getRequestMeta();
  const limit = await checkRateLimit({
    scope: "admin-register-otp-verify",
    identifier: meta.ip,
    max: 25,
    windowMs: 10 * 60 * 1000,
  });
  if (!limit.allowed) {
    return { ok: false, error: `Too many failed attempts. Try again in ${limit.retryAfterSeconds}s.` };
  }

  const challenge = await readChallenge("admin_reg_otp");
  if (!challenge || challenge.who !== email) {
    return { ok: false, error: "OTP session expired or email changed. Click Verify again." };
  }

  const [codeHash, triesRaw] = challenge.method.split(":");
  const attempts = Number.parseInt(triesRaw ?? "0", 10) || 0;
  const nonce = challenge.next;

  if (!verifyOtpHash(codeHash, "admin-register", `${nonce}:${email}`, otp)) {
    const nextAttempts = attempts + 1;
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      await clearChallenge("admin_reg_otp");
      return { ok: false, error: "Too many incorrect attempts. Click Verify to request a new OTP." };
    }
    const remainingMinutes = Math.max(0.05, (challenge.expires - Date.now()) / 60000);
    await setChallenge(
      "admin_reg_otp",
      {
        who: challenge.who,
        remember: false,
        next: nonce,
        method: `${codeHash}:${nextAttempts}`,
      },
      remainingMinutes,
    );
    return {
      ok: false,
      error: `Invalid OTP. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
    };
  }

  await clearChallenge("admin_reg_otp");
  await setChallenge(
    "admin_reg_verified",
    {
      who: email,
      remember: false,
      next: nonce,
      method: "verified",
    },
    60,
  );
  return { ok: true, verifiedEmail: email };
}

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
  const verifiedEmailChallenge = await readChallenge("admin_reg_verified");
  if (
    !verifiedEmailChallenge ||
    verifiedEmailChallenge.who !== admin.email ||
    verifiedEmailChallenge.method !== "verified"
  ) {
    return {
      ok: false,
      fieldErrors: { "admin.email": "Please verify your email address with OTP before continuing." },
    };
  }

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
    passwordHash = activeAdmins[0].password_hash || null;
  });

  if (accountError === "suspended") {
    return {
      ok: false,
      fieldErrors: { "admin.email": "This email account is suspended." },
    };
  }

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
      adminPasswordHash: passwordHash ?? undefined,
      adminFirstName: admin.firstName,
      adminLastName: admin.lastName,
      adminPhone: admin.phone,
    });

    // Ensure headers are readable when building SSO redirect URL for localhost/custom port.
    const hdrs = await headers().catch(() => null);
    const reqHost = hdrs?.get("x-platform-host") || hdrs?.get("x-forwarded-host") || hdrs?.get("host") || undefined;
    const primaryDomain = effectivePrimaryDomain(createdSite.slug, createdSite.primary_domain, reqHost);
    const siteUrl = websiteOrigin(primaryDomain, reqHost);
    const adminUrl = `${siteUrl}/admin/login`;

    await Promise.all([
      clearChallenge("admin_reg_otp"),
      clearChallenge("admin_reg_verified"),
      sendPlatformMail({
        source: "Admin welcome email",
        to: admin.email,
        subject: `Your website ${createdSite.name} is ready!`,
        text: `Hello ${admin.firstName},\n\nYour website ${createdSite.name} is live.\n\nWebsite URL: ${siteUrl}\nAdmin Panel: ${adminUrl}\n\nSign in anytime with your email and 6-digit OTP.`,
        template: {
          type: "admin_welcome",
          vars: {
            name: admin.firstName,
            email: admin.email,
            site_name: createdSite.name,
            url: siteUrl,
            admin_url: adminUrl,
          },
        },
      }).catch(() => false),
    ]);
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
