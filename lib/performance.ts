import "server-only";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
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
const TTL = 30_000;
let cached: { at: number; value: PerformanceSettings } | null = null;

/** The saved settings (kept 30 seconds in memory: the media route asks on every request). */
export async function getPerformanceSettings(): Promise<PerformanceSettings> {
  if (cached && Date.now() - cached.at < TTL) return cached.value;
  await connectDb();
  const doc = await Setting.findOne({ key: KEY }).lean().catch(() => null);
  const value = { ...PERFORMANCE_DEFAULTS, ...((doc?.value ?? {}) as Partial<PerformanceSettings>) };
  cached = { at: Date.now(), value };
  return value;
}

export async function savePerformanceSettings(value: PerformanceSettings): Promise<void> {
  await saveSetting(KEY, value);
  cached = { at: Date.now(), value };
}
