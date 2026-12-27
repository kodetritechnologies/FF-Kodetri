import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";
import { headers } from "next/headers";
import { LRUCache } from "lru-cache";
import { connectDb } from "@/lib/db";
import { effectivePrimaryDomain, isLocalHost, isPlatformHost, normalizeHost, slugFromHost, websiteOrigin } from "@/lib/platform/hosts";
import { readHostMap } from "@/lib/platform/host-map-file";

async function loadTenantModels() {
  const [{ Admin }, { Domain }, { Website }] = await Promise.all([
    import("@/models/Admin"),
    import("@/models/Domain"),
    import("@/models/Website"),
  ]);
  return { Admin, Domain, Website };
}

export interface WebsiteContext {
  websiteId: string;
  adminId: string;
  adminEmail: string;
  slug: string;
  name: string;
  primaryDomain: string;
  url: string;
  type: "informative" | "ecommerce";
  status: "active" | "draft" | "suspended";
  adminActive: boolean;
  theme: string;
  timezone: string;
  defaultLanguage: string;
  isDefault: boolean;
}

type StoreState =
  | { mode: "site"; site: WebsiteContext }
  | { mode: "bypass" };

const g = globalThis as typeof globalThis & {
  __websiteAls?: AsyncLocalStorage<StoreState>;
  __websiteHostCacheV2?: LRUCache<string, { value: WebsiteContext | null; mapStamp: number }>;
};

const als = (g.__websiteAls ??= new AsyncLocalStorage<StoreState>());
const hostCache = (g.__websiteHostCacheV2 ??= new LRUCache<string, { value: WebsiteContext | null; mapStamp: number }>({
  max: 2000,
  ttl: 60_000,
}));

/** Runs `fn` with an explicit Website scope (background jobs, `after()`, seeding). */
export function runWithWebsite<T>(site: WebsiteContext, fn: () => T): T {
  return als.run({ mode: "site", site }, fn);
}

/** Runs `fn` bypassing tenant scoping (Super Admin, migrations, cross-site cron). */
export function runWithoutWebsiteScope<T>(fn: () => T): T {
  return als.run({ mode: "bypass" }, fn);
}

export function isWebsiteScopeBypassed(): boolean {
  return als.getStore()?.mode === "bypass";
}

export function getWebsiteContext(): WebsiteContext | null {
  const store = als.getStore();
  return store?.mode === "site" ? store.site : null;
}

export function clearWebsiteLookupCache(host?: string): void {
  if (!host) {
    hostCache.clear();
    return;
  }
  const needle = host.split(",")[0]?.trim().toLowerCase().replace(/:\d{1,5}$/, "").replace(/\.$/, "");
  if (!needle) return;
  for (const key of hostCache.keys()) {
    const bare = key.replace(/^__default__:/, "").replace(/:\d{1,5}$/, "");
    if (bare === needle) hostCache.delete(key);
  }
}

export function toWebsiteContext(
  site: {
    _id: unknown;
    admin_id?: unknown;
    admin_email?: string | null;
    slug: string;
    name: string;
    primary_domain: string;
    type?: string;
    status?: string;
    theme?: string;
    timezone?: string;
    default_language?: string;
    is_default?: boolean;
  },
  adminActive: boolean,
  requestHostHeader?: string | null,
): WebsiteContext {
  const primary = effectivePrimaryDomain(site.slug, site.primary_domain, requestHostHeader);
  return {
    websiteId: String(site._id),
    adminId: site.admin_id ? String(site.admin_id) : "",
    adminEmail: (site.admin_email ?? "").toLowerCase(),
    slug: site.slug,
    name: site.name,
    primaryDomain: primary,
    url: websiteOrigin(primary, requestHostHeader),
    type: site.type === "ecommerce" ? "ecommerce" : "informative",
    status: site.status === "suspended" ? "suspended" : site.status === "draft" ? "draft" : "active",
    adminActive,
    theme: site.theme ?? "",
    timezone: site.timezone || "UTC",
    defaultLanguage: site.default_language || "en",
    isDefault: Boolean(site.is_default),
  };
}

/** Resolves primary admin ID & active status across a list of websites in a single DB query. */
export async function resolveWebsitesAdminState(
  sites: Array<{ _id: unknown; admin_id?: unknown }>,
): Promise<Map<string, { adminId: string; adminActive: boolean }>> {
  const out = new Map<string, { adminId: string; adminActive: boolean }>();
  if (sites.length === 0) return out;

  const { Admin } = await loadTenantModels();
  const siteIds = sites.map((s) => s._id);
  const admins = await Admin.find({
    website_id: { $in: siteIds },
    deleted_at: null,
  })
    .select("_id website_id is_primary status")
    .setOptions({ skipWebsiteScope: true })
    .lean();

  const byId = new Map(admins.map((a) => [String(a._id), a]));
  const bySite = new Map<string, typeof admins>();
  for (const a of admins) {
    const key = String((a as unknown as { website_id?: unknown }).website_id ?? "");
    if (!key) continue;
    const list = bySite.get(key) ?? [];
    list.push(a);
    bySite.set(key, list);
  }

  for (const site of sites) {
    const siteId = String(site._id);
    const direct = site.admin_id ? byId.get(String(site.admin_id)) : undefined;
    const siteAdmins = bySite.get(siteId) ?? [];
    const primary =
      direct ??
      siteAdmins.find((a) => a.is_primary) ??
      siteAdmins.find((a) => a.status === "active") ??
      siteAdmins[0];
    if (primary) {
      out.set(siteId, {
        adminId: String(primary._id),
        adminActive: primary.status === "active",
      });
    } else {
      out.set(siteId, {
        adminId: site.admin_id ? String(site.admin_id) : "",
        adminActive: false,
      });
    }
  }
  return out;
}

export async function isWebsiteAdminActive(site: { _id: unknown; admin_id?: unknown }): Promise<boolean> {
  const { Admin } = await loadTenantModels();
  if (site.admin_id) {
    const direct = await Admin.findOne({ _id: site.admin_id, deleted_at: null })
      .select("status")
      .setOptions({ skipWebsiteScope: true })
      .lean();
    if (direct) return direct.status === "active";
  }
  const fallback = await Admin.findOne({
    website_id: site._id,
    status: "active",
    deleted_at: null,
  })
    .select("_id")
    .setOptions({ skipWebsiteScope: true })
    .lean();
  return Boolean(fallback);
}

export async function resolveWebsiteById(websiteId: string, requestHostHeader?: string | null): Promise<WebsiteContext | null> {
  await connectDb();
  const { Website } = await loadTenantModels();
  const site = await Website.findById(websiteId).lean();
  if (!site) return null;
  const adminActive = await isWebsiteAdminActive(site);
  return toWebsiteContext(site, adminActive, requestHostHeader);
}

export async function resolveWebsiteByHost(
  host: string,
  requestHostHeader?: string | null,
  options?: { allowDefault?: boolean },
): Promise<WebsiteContext | null> {
  const clean = normalizeHost(host);
  if (!clean) return null;
  const platform = isPlatformHost(clean);
  if (platform && !options?.allowDefault) return null;

  const effectiveHostHeader = (requestHostHeader ?? host ?? clean).split(",")[0]?.trim().toLowerCase().replace(/\.$/, "") || clean;
  const cacheKey = platform ? `__default__:${effectiveHostHeader}` : effectiveHostHeader;
  const mapStamp = readHostMap().updatedAt;
  const cached = hostCache.get(cacheKey);
  if (cached && cached.mapStamp === mapStamp) {
    if (!cached.value || !isLocalHost(clean) || isLocalHost(cached.value.primaryDomain)) {
      return cached.value;
    }
  }

  await connectDb();
  const { Domain, Website } = await loadTenantModels();
  const siteSelect =
    "_id admin_id slug name primary_domain status type theme default_language timezone is_default";

  const lookupBySlugOrDomain = async () => {
    if (platform) {
      return (
        (await Website.findOne({ is_default: true }).select(siteSelect).lean()) ??
        (await Website.findOne({}).sort({ created_at: 1 }).select(siteSelect).lean())
      );
    }
    const slug = slugFromHost(clean);
    const bySlug = slug ? await Website.findOne({ slug }).select(siteSelect).lean() : null;
    if (bySlug) return bySlug;
    const domainDoc = await Domain.findOne({ domain: clean, verification_status: "verified" })
      .select("website_id")
      .lean();
    if (domainDoc) return Website.findById(domainDoc.website_id).select(siteSelect).lean();
    return Website.findOne({ primary_domain: clean }).select(siteSelect).lean();
  };

  let site = await lookupBySlugOrDomain();
  if (!site) {
    const g2 = globalThis as typeof globalThis & { __platformBootstrapped?: Promise<void> | null };
    if (!g2.__platformBootstrapped && !(await Website.exists({}))) {
      const { ensurePlatformBootstrapped } = await import("@/lib/platform/bootstrap");
      await ensurePlatformBootstrapped();
      site = await lookupBySlugOrDomain();
    }
  }
  if (!site) {
    hostCache.set(cacheKey, { value: null, mapStamp }, { ttl: 5_000 });
    return null;
  }

  const adminActive = await isWebsiteAdminActive(site);
  const ctx = toWebsiteContext(site, adminActive, requestHostHeader ?? host);
  hostCache.set(cacheKey, { value: ctx, mapStamp });
  return ctx;
}

const resolveFromRequestHeaders = cache(async (): Promise<WebsiteContext | null> => {
  let hdrs: Headers;
  try {
    hdrs = await headers();
  } catch {
    return null;
  }
  const area = hdrs.get("x-platform-area");
  if (area === "super-admin" || area === "install") return null;
  const sitePath = hdrs.get("x-site-path") || "";
  if (
    sitePath === "/super-admin" ||
    sitePath.startsWith("/super-admin/") ||
    sitePath === "/install" ||
    sitePath.startsWith("/install/") ||
    sitePath.startsWith("/api/super-admin/")
  ) {
    return null;
  }
  const rawHost = hdrs.get("x-site-host") || hdrs.get("x-forwarded-host") || hdrs.get("host");
  const host = normalizeHost(rawHost);
  if (!host) return null;
  return resolveWebsiteByHost(host, rawHost, { allowDefault: true });
});

/** Resolves the active website from ALS first, then from the current HTTP request's Host header. */
export async function resolveWebsiteContext(): Promise<WebsiteContext | null> {
  const store = als.getStore();
  if (store?.mode === "site") return store.site;
  if (store?.mode === "bypass") return null;
  return resolveFromRequestHeaders();
}

export async function requireWebsiteContext(): Promise<WebsiteContext> {
  const ctx = await resolveWebsiteContext();
  if (!ctx) throw new Error("Website could not be resolved for this host.");
  return ctx;
}

export async function getWebsiteBaseUrl(): Promise<string> {
  const ctx = await resolveWebsiteContext();
  if (ctx) return ctx.url.replace(/\/+$/, "");
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}
