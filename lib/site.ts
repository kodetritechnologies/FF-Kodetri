import { cacheDelete, cacheRemember } from "@/lib/cache";
import { connectDb } from "@/lib/db";
import { getWebsiteBaseUrl, resolveWebsiteContext } from "@/lib/tenant/context";
import { Setting, type SiteSettings } from "@/models/Setting";

const SITE_CACHE_KEY = "settings:site";

/** The identity of the active website. */
export async function getSite(): Promise<SiteSettings | null> {
  const ctx = await resolveWebsiteContext();
  if (!ctx) return null;
  return cacheRemember<SiteSettings | null>(
    SITE_CACHE_KEY,
    600,
    async () => {
      await connectDb();
      const doc = await Setting.findOne({ key: "site" }).lean();
      const stored = (doc?.value as Partial<SiteSettings> | undefined) ?? {};
      return {
        name: stored.name || ctx.name,
        url: ctx.url || stored.url || "",
        type: stored.type || ctx.type,
        timezone: stored.timezone || ctx.timezone || "UTC",
        defaultLanguage: stored.defaultLanguage || ctx.defaultLanguage || "en",
        languages: stored.languages?.length ? stored.languages : [ctx.defaultLanguage || "en"],
        currency: stored.currency ?? { code: "USD", symbol: "$", name: "US Dollar" },
      };
    },
    [],
    { websiteId: ctx.websiteId },
  );
}

export async function clearSiteCache(): Promise<void> {
  await cacheDelete(SITE_CACHE_KEY);
}

export async function getSiteUrl(): Promise<string> {
  return getWebsiteBaseUrl();
}
