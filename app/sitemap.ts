import type { MetadataRoute } from "next";
import { isInstalled } from "@/lib/install/state";
import { sitemapEntries } from "@/lib/site/content";
import { requestNow } from "@/lib/site/now";
import { getSeoSettings } from "@/lib/settings";
import { getSiteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isInstalled()) return [];
  const seo = await getSeoSettings();
  if (!seo.allowIndexing) return [];
  const base = await getSiteUrl();
  const entries = await sitemapEntries(requestNow());
  return entries.map((entry) => ({
    url: `${base}${entry.path}`,
    lastModified: entry.updatedAt,
    ...(entry.priority !== undefined ? { priority: entry.priority } : {}),
    ...(entry.changeFrequency ? { changeFrequency: entry.changeFrequency } : {}),
  }));
}
