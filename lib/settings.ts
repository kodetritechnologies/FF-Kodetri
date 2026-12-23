import "server-only";
import { connectDb } from "@/lib/db";
import { Setting } from "@/models/Setting";

export interface SeoSettings {
  /** "%s" is replaced by the page title, for example "%s | My Website". */
  titleTemplate: string;
  defaultDescription: string;
  /** When false, every page asks search engines not to index the site. */
  allowIndexing: boolean;
  googleVerification: string;
}

export const DEFAULT_SEO: SeoSettings = {
  titleTemplate: "%s",
  defaultDescription: "",
  allowIndexing: true,
  googleVerification: "",
};

async function readSetting<T>(key: string): Promise<T | null> {
  await connectDb();
  const doc = await Setting.findOne({ key }).lean();
  return (doc?.value as T | undefined) ?? null;
}

export async function getSeoSettings(): Promise<SeoSettings> {
  return { ...DEFAULT_SEO, ...((await readSetting<Partial<SeoSettings>>("seo")) ?? {}) };
}

export async function saveSetting(key: string, value: unknown): Promise<void> {
  await connectDb();
  await Setting.updateOne({ key }, { $set: { value } }, { upsert: true });
}
