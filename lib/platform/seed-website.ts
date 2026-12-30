import "server-only";
import { randomBytes } from "crypto";
import fsSync from "fs";
import fs from "fs/promises";
import path from "path";
import bcrypt from "bcryptjs";
import { Types } from "mongoose";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { siteDataDir } from "@/lib/data-dir";
import { baseUploadRoot } from "@/lib/files";
import { CURRENCIES, DEFAULT_STATUSES, LANGUAGES, PAYMENT_GATEWAYS, type GatewayId } from "@/lib/install/data";
import { platformDomainFor, websiteOrigin } from "@/lib/platform/hosts";
import { syncHostMap } from "@/lib/platform/host-map";
import { startWebsiteFreeTrialIfEligible } from "@/lib/platform/plans";
import { RESERVED_SITE_SLUGS, SITE_SLUG_RE, slugifyWebsiteName } from "@/lib/platform/register-schema";
import { SCOPED_MODELS } from "@/lib/platform/scoped-models";
import { encryptSecret } from "@/lib/security/crypto";
import { ensureWebsiteRegions } from "@/lib/store/regions-seed";
import { runWithoutWebsiteScope, runWithWebsite, toWebsiteContext } from "@/lib/tenant/context";
import { importThemeSample } from "@/lib/theme/choice";
import {
  resolveCatalogThemeSourceDir,
  uploadedThemeDir,
  uploadedThemesSiteDir,
  writeThemeChoice,
} from "@/lib/theme/loader";
import { Admin } from "@/models/Admin";
import { Currency } from "@/models/Currency";
import { Domain } from "@/models/Domain";
import { Language } from "@/models/Language";
import { PlatformCurrency } from "@/models/PlatformCurrency";
import { PlatformLanguage } from "@/models/PlatformLanguage";
import { Role } from "@/models/Role";
import { Setting, type PaymentSettings, type SiteSettings } from "@/models/Setting";
import { SsoToken } from "@/models/SsoToken";
import { Status } from "@/models/Status";
import { Website } from "@/models/Website";

export interface CreateWebsiteInput {
  name: string;
  slug: string;
  categoryId?: string;
  regionId?: string;
  countryId?: string;
  stateId?: string;
  cityId?: string;
  postalCode?: string;
  landmark?: string;
  street?: string;
  type?: "informative" | "ecommerce";
  theme?: string;
  timezone?: string;
  defaultLanguage?: string;
  languages?: string[];
  currencyCode?: string;
  paymentGateways?: Record<GatewayId, { enabled: boolean; publicKey: string; secret: string }>;
  importSample?: boolean;
  /** Primary admin account created on this website. */
  adminEmail: string;
  adminPasswordHash?: string;
  adminFirstName?: string;
  adminLastName?: string;
  adminPhone?: string;
  status?: "active" | "draft";
  isDefault?: boolean;
}

export function sanitizeSiteSlug(raw: string): string {
  return slugifyWebsiteName(raw);
}

/** Creates a Website and seeds its isolated Languages, Currency, Statuses, Settings, Role, Primary Admin, and optional theme sample. */
export async function createAndSeedWebsite(input: CreateWebsiteInput) {
  await connectDb();

  const slug = sanitizeSiteSlug(input.slug);
  if (!SITE_SLUG_RE.test(slug) || RESERVED_SITE_SLUGS.has(slug)) {
    throw new Error("Subdomain slug is invalid or reserved.");
  }

  if (await Website.exists({ slug })) throw new Error(`Subdomain "${slug}" is already taken.`);

  const adminEmail = input.adminEmail.toLowerCase().trim();
  if (!adminEmail) throw new Error("Admin email is required.");

  const sourceThemeDir = input.theme ? resolveCatalogThemeSourceDir(input.theme) : null;
  const theme = input.theme && sourceThemeDir ? input.theme : "";
  const type = input.type === "ecommerce" ? "ecommerce" : "informative";
  const defaultLanguage = input.defaultLanguage || "en";
  const timezone = input.timezone || "UTC";
  const primaryDomain = platformDomainFor(slug);
  const categoryObjectId =
    input.categoryId && Types.ObjectId.isValid(input.categoryId)
      ? new Types.ObjectId(input.categoryId)
      : null;
  const regionObjectId =
    input.regionId && Types.ObjectId.isValid(input.regionId)
      ? new Types.ObjectId(input.regionId)
      : null;
  const countryObjectId =
    input.countryId && Types.ObjectId.isValid(input.countryId)
      ? new Types.ObjectId(input.countryId)
      : null;
  const stateObjectId =
    input.stateId && Types.ObjectId.isValid(input.stateId)
      ? new Types.ObjectId(input.stateId)
      : null;
  const cityObjectId =
    input.cityId && Types.ObjectId.isValid(input.cityId)
      ? new Types.ObjectId(input.cityId)
      : null;

  const websiteOid = new Types.ObjectId();
  const adminOid = new Types.ObjectId();

  const website = await new Website({
    _id: websiteOid,
    admin_id: adminOid,
    admin_email: adminEmail,
    name: input.name.trim(),
    slug,
    primary_domain: primaryDomain,
    type,
    status: input.status ?? "active",
    theme,
    timezone,
    default_language: defaultLanguage,
    category_id: categoryObjectId,
    region_id: cityObjectId ?? stateObjectId ?? countryObjectId ?? regionObjectId,
    country_id: countryObjectId,
    state_id: stateObjectId,
    city_id: cityObjectId,
    postal_code: (input.postalCode ?? "").trim(),
    landmark: (input.landmark ?? "").trim(),
    street: (input.street ?? "").trim(),
    is_default: Boolean(input.isDefault),
  }).save();

  const ctx = toWebsiteContext(website, true);

  if (theme && sourceThemeDir) {
    const siteThemeTarget = uploadedThemeDir(String(adminOid), String(website._id), theme);
    if (
      path.resolve(sourceThemeDir) !== path.resolve(siteThemeTarget) &&
      !fsSync.existsSync(siteThemeTarget)
    ) {
      fsSync.mkdirSync(path.dirname(siteThemeTarget), { recursive: true });
      fsSync.cpSync(sourceThemeDir, siteThemeTarget, { recursive: true });
    }
  }

  const { role } = await ensureWebsiteDefaults(ctx, {
    currencyCode: input.currencyCode,
    languages: input.languages,
    paymentGateways: input.paymentGateways,
    theme,
  });

  await runWithWebsite(ctx, async () => {
    const firstName = input.adminFirstName?.trim() || adminEmail.split("@")[0] || "Admin";
    const lastName = (input.adminLastName ?? "").trim();
    const passwordHash =
      input.adminPasswordHash ||
      (await bcrypt.hash(randomBytes(24).toString("base64url"), getEnv().BCRYPT_ROUNDS));

    await new Admin({
      _id: adminOid,
      website_id: website._id,
      email: adminEmail,
      password_hash: passwordHash,
      first_name: firstName,
      last_name: lastName,
      phone: (input.adminPhone ?? "").trim(),
      role: role._id,
      is_primary: true,
      status: "active",
      email_verified_at: new Date(),
    }).save();

    if (theme && input.importSample) {
      await importThemeSample(theme, { fallbackHome: true });
    }
  });

  try {
    await startWebsiteFreeTrialIfEligible({
      websiteId: String(website._id),
      websiteName: website.name,
      websiteSlug: website.slug,
      adminId: String(adminOid),
      adminEmail,
      websiteType: type,
    });
  } catch {
    // Do not fail website registration if no trial plan is configured yet
  }

  await syncHostMap();
  return website;
}

/**
 * Ensures a Website has base Languages, Currency, Statuses, Settings, and a full-access Administrator Role.
 * Safe to call repeatedly on bootstrapped/migrated websites without overwriting existing configuration.
 */
export async function ensureWebsiteDefaults(
  ctx: ReturnType<typeof toWebsiteContext>,
  options?: {
    currencyCode?: string;
    languages?: string[];
    paymentGateways?: Record<GatewayId, { enabled: boolean; publicKey: string; secret: string }>;
    theme?: string;
  },
) {
  return runWithWebsite(ctx, async () => {
    const [platformLangs, platformCurrencies] = await runWithoutWebsiteScope(async () =>
      Promise.all([
        PlatformLanguage.find({}).lean().catch(() => []),
        PlatformCurrency.find({}).lean().catch(() => []),
      ]),
    );

    const langPool =
      platformLangs.length > 0
        ? platformLangs.map((l) => ({
            code: l.code,
            name: l.name,
            direction: (l.direction === "rtl" ? "rtl" : "ltr") as "ltr" | "rtl",
          }))
        : [...LANGUAGES];

    const currencyPool =
      platformCurrencies.length > 0
        ? platformCurrencies.map((c) => ({
            code: c.code,
            name: c.name,
            symbol: c.symbol,
            icon: c.icon ?? "",
          }))
        : CURRENCIES.map((c) => ({ ...c, icon: "" }));

    const defaultLanguage = ctx.defaultLanguage || "en";
    const defaultMeta =
      langPool.find((l) => l.code === defaultLanguage) ??
      langPool.find((l) => l.code === "en") ??
      langPool[0];
    const requestedCodes = (options?.languages?.length ? options.languages : [defaultMeta.code])
      .map((code) => langPool.find((l) => l.code === code))
      .filter((item): item is (typeof langPool)[number] => Boolean(item));
    const seededLangs = requestedCodes.length ? requestedCodes : [defaultMeta];
    if (!seededLangs.some((l) => l.code === defaultMeta.code)) {
      seededLangs.unshift(defaultMeta);
    }

    if ((await Language.countDocuments({})) === 0) {
      for (const lang of seededLangs) {
        await Language.updateOne(
          { code: lang.code },
          {
            $set: {
              name: lang.name,
              direction: lang.direction,
              is_default: lang.code === defaultMeta.code,
              is_active: true,
            },
          },
          { upsert: true },
        );
      }
    }

    const currency =
      currencyPool.find((c) => c.code === (options?.currencyCode || "USD")) ??
      currencyPool.find((c) => c.code === "USD") ??
      currencyPool[0];
    if ((await Currency.countDocuments({})) === 0) {
      await Currency.updateOne(
        { code: currency.code },
        {
          $set: {
            name: currency.name,
            symbol: currency.symbol,
            icon: currency.icon ?? "",
            is_default: true,
            is_active: true,
          },
        },
        { upsert: true },
      );
    }

    if ((await Status.countDocuments({})) === 0) {
      let order = 0;
      for (const st of DEFAULT_STATUSES) {
        await Status.updateOne(
          { group: st.group, slug: st.slug },
          {
            $set: {
              name: st.name,
              color: st.color,
              sort_order: order++,
              is_system: true,
              is_default: ["draft", "pending", "new"].includes(st.slug),
            },
          },
          { upsert: true },
        );
      }
    }

    if (!(await Setting.exists({ key: "site" }))) {
      const siteSettings: SiteSettings = {
        name: ctx.name,
        url: websiteOrigin(ctx.primaryDomain),
        type: ctx.type,
        timezone: ctx.timezone || "UTC",
        defaultLanguage: defaultMeta.code,
        languages: seededLangs.map((l) => l.code),
        currency: { code: currency.code, symbol: currency.symbol, name: currency.name },
      };
      await Setting.updateOne({ key: "site" }, { $set: { value: siteSettings } }, { upsert: true });
    }

    if (!(await Setting.exists({ key: "payments" }))) {
      const payments = {} as Record<string, unknown>;
      for (const gw of PAYMENT_GATEWAYS) {
        const chosen = options?.paymentGateways?.[gw.id];
        const enabled = Boolean(chosen?.enabled && chosen.publicKey && chosen.secret);
        payments[gw.id] = {
          enabled,
          publicKey: enabled ? chosen!.publicKey : "",
          secretEncrypted: enabled ? encryptSecret(chosen!.secret) : "",
        };
      }
      if (ctx.type === "ecommerce") {
        payments.cod = {
          enabled: true,
          values: { cod_prepayment_type: "fixed", cod_prepayment_amount: "" },
          secrets: {},
        };
      }
      await Setting.updateOne(
        { key: "payments" },
        { $set: { value: payments as PaymentSettings } },
        { upsert: true },
      );
    }

    await ensureWebsiteRegions();

    const theme = options?.theme ?? ctx.theme ?? "";
    if (!(await Setting.exists({ key: "active-theme" }))) {
      await Setting.updateOne({ key: "active-theme" }, { $set: { value: { theme } } }, { upsert: true });
      writeThemeChoice(theme, ctx.websiteId);
    }

    let role = await Role.findOne({ full_access: true });
    if (!role) {
      role = await Role.findOneAndUpdate(
        { slug: "administrator" },
        { $set: { name: "Administrator", description: "Full access to everything", full_access: true, is_system: true } },
        { upsert: true, returnDocument: "after" },
      );
    }

    return { role: role! };
  });
}

/** Deletes a Website, all its scoped DB records, domains, SSO tokens, and per-site files. */
export async function deleteWebsiteCompletely(websiteId: string): Promise<void> {
  await connectDb();
  const oid = new Types.ObjectId(websiteId);
  let adminId = "";
  await runWithoutWebsiteScope(async () => {
    const site = await Website.findById(oid).select("admin_id").lean();
    if (site?.admin_id) adminId = String(site.admin_id);
    for (const model of SCOPED_MODELS) {
      await model.deleteMany({ website_id: oid }).setOptions({ skipWebsiteScope: true, withTrashed: true });
    }
    await Domain.deleteMany({ website_id: oid });
    await SsoToken.deleteMany({ website_id: oid });
    await Website.deleteOne({ _id: oid });
  });
  await fs.rm(siteDataDir(websiteId), { recursive: true, force: true }).catch(() => {});
  await fs.rm(path.join(baseUploadRoot(), websiteId), { recursive: true, force: true }).catch(() => {});
  if (adminId) {
    await fs.rm(uploadedThemesSiteDir(adminId, websiteId), { recursive: true, force: true }).catch(() => {});
  }
  await syncHostMap();
}
