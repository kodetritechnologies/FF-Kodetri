import "server-only";
import { cache } from "react";
import { connectDb } from "@/lib/db";
import { siteCached } from "@/lib/site/site-cache";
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

export const getSeoSettings = cache(async (): Promise<SeoSettings> => {
  const stored = await siteCached("setting:seo", async () => {
    await connectDb();
    const doc = await Setting.findOne({ key: "seo" }).lean();
    return (doc?.value as Partial<SeoSettings> | undefined) ?? null;
  });
  return { ...DEFAULT_SEO, ...(stored ?? {}) };
});

export async function saveSetting(key: string, value: unknown): Promise<void> {
  await connectDb();
  await Setting.updateOne({ key }, { $set: { value } }, { upsert: true });
}
