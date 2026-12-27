import "server-only";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import { Setting } from "@/models/Setting";

/** Settings → Performance. */
export interface PerformanceSettings {
  /** Resize uploaded photos to the width the page needs (srcset). */
  resize_images: boolean;
  /** Send AVIF to browsers that take it (smaller than WebP, slower to make the first time). */
  avif: boolean;
  /** Quality of resized photos, 40 to 95. */
  quality: number;
  /** Serve the theme's CSS and JavaScript files minified. */
  minify_assets: boolean;
  /** Minify Settings → Custom Css on the website. */
  minify_custom_css: boolean;
}

export const PERFORMANCE_DEFAULTS: PerformanceSettings = { resize_images: true, avif: true, quality: 75, minify_assets: true, minify_custom_css: true };

const KEY = "performance";
const TTL = 5 * 60_000;
const cachedBySite = new Map<string, { at: number; value: PerformanceSettings }>();

/** The saved settings (kept 5 minutes per website in memory: media/asset routes ask often). */
export async function getPerformanceSettings(): Promise<PerformanceSettings> {
  const siteId = (await resolveWebsiteContext())?.websiteId ?? "default";
  const hit = cachedBySite.get(siteId);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  await connectDb();
  const doc = await Setting.findOne({ key: KEY }).lean().catch(() => null);
  const value = { ...PERFORMANCE_DEFAULTS, ...((doc?.value ?? {}) as Partial<PerformanceSettings>) };
  cachedBySite.set(siteId, { at: Date.now(), value });
  return value;
}

export async function savePerformanceSettings(value: PerformanceSettings): Promise<void> {
  await saveSetting(KEY, value);
  const siteId = (await resolveWebsiteContext())?.websiteId ?? "default";
  cachedBySite.set(siteId, { at: Date.now(), value });
}
