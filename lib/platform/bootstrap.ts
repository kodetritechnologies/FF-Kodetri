import "server-only";
import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import { getEnv } from "@/lib/config/env";
import { dataDir, siteDataDir } from "@/lib/data-dir";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { effectivePrimaryDomain, platformDomainFor } from "@/lib/platform/hosts";
import { syncHostMap } from "@/lib/platform/host-map";
import { ensurePlatformMastersSeeded } from "@/lib/platform/masters";
import { SCOPED_MODELS } from "@/lib/platform/scoped-models";
import { sanitizeSiteSlug, ensureWebsiteDefaults } from "@/lib/platform/seed-website";
import { runWithoutWebsiteScope, resolveWebsitesAdminState, toWebsiteContext } from "@/lib/tenant/context";
import { Admin } from "@/models/Admin";
import { Setting, type SiteSettings } from "@/models/Setting";
import { SuperAdmin } from "@/models/SuperAdmin";
import { Website } from "@/models/Website";

const logger = createLogger("platform-bootstrap");

const g = globalThis as typeof globalThis & {
  __platformBootstrapped?: Promise<void> | null;
};

/**
 * Drops old global unique indexes (from before multi-tenancy) whose key does not start
 * with `website_id`, then calls `syncIndexes()` so compound `{ website_id, ... }` indexes apply.
 */
async function migrateCollectionIndexes() {
  for (const model of SCOPED_MODELS) {
    try {
      const col = model.collection;
      const exists = await col.countDocuments({}, { limit: 1 }).catch(() => null);
      if (exists === null) continue;
      const indexes = await col.indexes().catch(() => []);
      for (const idx of indexes) {
        if (!idx.name || idx.name === "_id_") continue;
        if (!idx.unique) continue;
        const keys = Object.keys(idx.key ?? {});
        if (keys[0] !== "website_id") {
          await col.dropIndex(idx.name).catch(() => {});
        }
      }
      await model.syncIndexes().catch(() => {});
    } catch (error) {
      logger.warn(`Index sync skipped for ${model.modelName}: ${(error as Error).message}`);
    }
  }
}

function copyIfMissing(src: string, dest: string) {
  try {
    if (!fs.existsSync(src) || fs.existsSync(dest)) return;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  } catch {}
}

/**
 * Idempotent one-time bootstrap:
 * 1. Migrates any pre-existing single-site data without `website_id` into a default Website + Admin.
 * 2. Seeds initial Super Admin if `SEED_ADMIN_EMAIL` & `SEED_ADMIN_PASSWORD` are set.
 * 3. Ensures `.data/host-map.json` is up to date.
 */
export async function ensurePlatformBootstrapped(): Promise<void> {
  if (g.__platformBootstrapped) return g.__platformBootstrapped;
  g.__platformBootstrapped = (async () => {
    try {
      await connectDb();
      const env = getEnv();

      if (env.SEED_ADMIN_EMAIL && env.SEED_ADMIN_PASSWORD) {
        const email = env.SEED_ADMIN_EMAIL.trim().toLowerCase();
        const existing = await SuperAdmin.findOne({ email }).lean();
        if (!existing) {
          await new SuperAdmin({
            name: env.SEED_ADMIN_NAME || "Super Admin",
            email,
            password_hash: await bcrypt.hash(env.SEED_ADMIN_PASSWORD, env.BCRYPT_ROUNDS),
            status: "active",
            is_primary: true,
          }).save();
          logger.info(`Seeded Super Admin ${email}`);
        }
      }

      await runWithoutWebsiteScope(async () => {
        const hasLegacySetting = await Setting.exists({ website_id: { $exists: false } }).setOptions({ skipWebsiteScope: true });
        const hasLegacyAdmin = await Admin.exists({ website_id: { $exists: false } }).setOptions({ skipWebsiteScope: true });
        const websiteCount = await Website.countDocuments({});

        if (hasLegacySetting || hasLegacyAdmin || websiteCount === 0) {
          await migrateCollectionIndexes();
        }

        if (hasLegacySetting || hasLegacyAdmin) {
          const primaryAdmin = await Admin.findOne({
            $or: [{ website_id: { $exists: false } }, { website_id: null }],
          })
            .sort({ is_primary: -1, created_at: 1 })
            .select("+password_hash")
            .setOptions({ skipWebsiteScope: true })
            .lean();

          const legacySiteDoc = await Setting.findOne({
            key: "site",
            $or: [{ website_id: { $exists: false } }, { website_id: null }],
          })
            .setOptions({ skipWebsiteScope: true })
            .lean();
          const legacySite = (legacySiteDoc?.value as Partial<SiteSettings> | undefined) ?? {};

          const legacyThemeDoc = await Setting.findOne({
            key: "active-theme",
            $or: [{ website_id: { $exists: false } }, { website_id: null }],
          })
            .setOptions({ skipWebsiteScope: true })
            .lean();
          let theme = String((legacyThemeDoc?.value as { theme?: string } | undefined)?.theme ?? "");
          if (!theme) {
            try {
              const raw = JSON.parse(fs.readFileSync(dataDir("active-theme.json"), "utf8")) as { theme?: string };
              if (typeof raw.theme === "string") theme = raw.theme;
            } catch {}
          }
          if (!theme && env.THEME) theme = env.THEME;

          if (primaryAdmin || legacySiteDoc) {
            let defaultWebsite = await Website.findOne({ is_default: true });
            if (!defaultWebsite) {
              const adminEmail = (primaryAdmin?.email || env.SEED_ADMIN_EMAIL || "admin@localhost.local").toLowerCase().trim();

              const baseSlug = sanitizeSiteSlug(theme || legacySite.name || "main") || "main";
              let slug = baseSlug;
              let idx = 1;
              while (await Website.exists({ slug })) {
                slug = `${baseSlug}-${idx++}`;
              }

              defaultWebsite = await new Website({
                admin_id: primaryAdmin?._id ?? null,
                admin_email: adminEmail,
                name: legacySite.name || "Main Website",
                slug,
                primary_domain: platformDomainFor(slug),
                type: legacySite.type === "ecommerce" ? "ecommerce" : "informative",
                status: "active",
                theme,
                timezone: legacySite.timezone || "UTC",
                default_language: legacySite.defaultLanguage || "en",
                is_default: true,
              }).save();
              logger.info(`Migrated existing single-site installation to Website "${slug}" (${defaultWebsite.primary_domain})`);
            }

            const wid = defaultWebsite._id;
            for (const model of SCOPED_MODELS) {
              await model
                .updateMany(
                  { $or: [{ website_id: { $exists: false } }, { website_id: null }] },
                  { $set: { website_id: wid } },
                )
                .setOptions({ skipWebsiteScope: true, withTrashed: true });
            }

            const siteId = String(wid);
            copyIfMissing(dataDir("active-theme.json"), siteDataDir(siteId, "active-theme.json"));
            copyIfMissing(dataDir("redirects.json"), siteDataDir(siteId, "redirects.json"));
            copyIfMissing(dataDir("blocked-ips.json"), siteDataDir(siteId, "blocked-ips.json"));
          }
        }

        const allSites = await Website.find({}).lean();
        const adminStates = await resolveWebsitesAdminState(allSites);
        const roleBySite = new Map<string, unknown>();
        for (const site of allSites) {
          const state = adminStates.get(String(site._id));
          const desiredPrimary = effectivePrimaryDomain(site.slug, site.primary_domain);
          const siteUpdate: Record<string, unknown> = {};
          if (!site.admin_id && state?.adminId) {
            const adm = await Admin.findById(state.adminId).select("email").setOptions({ skipWebsiteScope: true }).lean();
            siteUpdate.admin_id = state.adminId;
            if (adm?.email) siteUpdate.admin_email = adm.email;
          }
          if (site.primary_domain !== desiredPrimary) {
            siteUpdate.primary_domain = desiredPrimary;
            site.primary_domain = desiredPrimary;
          }
          if (Object.keys(siteUpdate).length > 0) {
            await Website.updateOne({ _id: site._id }, { $set: siteUpdate });
          }
          const ctx = toWebsiteContext(site, state?.adminActive ?? false);
          const { role } = await ensureWebsiteDefaults(ctx, { theme: site.theme });
          roleBySite.set(String(site._id), role._id);
        }

        const brokenAdmins = await Admin.collection.find({
          $or: [
            { password_hash: { $exists: false } },
            { password_hash: "" },
            { first_name: { $exists: false } },
            { first_name: "" },
            { role: { $exists: false } },
            { role: null },
            { status: { $exists: false } },
          ],
        }).toArray();
        const fallbackSite = allSites.find((s) => s.is_default) ?? allSites[0];
        for (const row of brokenAdmins) {
          const patch: Record<string, unknown> = {};
          const siteId = row.website_id ? String(row.website_id) : fallbackSite ? String(fallbackSite._id) : "";
          if (!row.website_id && fallbackSite) patch.website_id = fallbackSite._id;
          const legacyHash = typeof row.passwordHash === "string" ? row.passwordHash : "";
          if ((!row.password_hash || row.password_hash === "") && legacyHash) {
            patch.password_hash = legacyHash;
            patch.login_attempts = 0;
            patch.locked_until = null;
          }
          if (!row.first_name) {
            const parts = String(row.name ?? "Admin").trim().split(/\s+/);
            patch.first_name = parts[0] || "Admin";
            if (row.last_name == null) patch.last_name = parts.slice(1).join(" ");
          }
          if (!row.role && siteId && roleBySite.get(siteId)) {
            patch.role = roleBySite.get(siteId);
          }
          if (!row.status) patch.status = "active";
          if (!row.email_verified_at) patch.email_verified_at = new Date();
          if (row.is_primary == null && siteId) {
            const hasPrimary = await Admin.collection.findOne({ website_id: row.website_id ?? fallbackSite?._id, is_primary: true });
            if (!hasPrimary) patch.is_primary = true;
          }
          if (Object.keys(patch).length > 0) {
            await Admin.collection.updateOne({ _id: row._id }, { $set: patch });
          }
        }
      });

      await ensurePlatformMastersSeeded();
      await syncHostMap();
    } catch (error) {
      g.__platformBootstrapped = null;
      logger.error("Platform bootstrap failed", error);
    }
  })();
  return g.__platformBootstrapped;
}
