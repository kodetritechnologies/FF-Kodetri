import "server-only";
import { cache } from "react";
import { connectDb } from "@/lib/db";
import { siteCached } from "@/lib/site/site-cache";
import { Setting } from "@/models/Setting";
import { DEFAULT_WEBSITE_SETTINGS, type WebsiteSettings } from "./website-settings-def";

const KEY = "website-settings";

/** Every card of Website Setting, with defaults for anything never saved. */
export const getWebsiteSettings = cache(async (): Promise<WebsiteSettings> => {
  const value = await siteCached(`setting:${KEY}`, async () => {
    await connectDb();
    return (await Setting.findOne({ key: KEY }).lean())?.value ?? null;
  });
  const doc = { value };
  const stored = (
    doc?.value && typeof doc.value === "object" ? doc.value : {}
  ) as Partial<WebsiteSettings>;
  const merged = { ...DEFAULT_WEBSITE_SETTINGS } as Record<string, unknown>;
  for (const [key, fallback] of Object.entries(DEFAULT_WEBSITE_SETTINGS)) {
    const value = (stored as Record<string, unknown>)[key];
    if (value === undefined) continue;
    merged[key] = Array.isArray(fallback)
      ? Array.isArray(value)
        ? value
        : fallback
      : { ...(fallback as object), ...(value as object) };
  }
  return merged as unknown as WebsiteSettings;
});

export async function saveWebsiteCard<K extends keyof WebsiteSettings>(
  card: K,
  value: WebsiteSettings[K],
): Promise<void> {
  await connectDb();
  await Setting.updateOne({ key: KEY }, { $set: { [`value.${card}`]: value } }, { upsert: true });
}
