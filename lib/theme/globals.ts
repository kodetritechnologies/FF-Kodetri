import "server-only";
import { cache } from "react";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { siteCached } from "@/lib/site/site-cache";
import { Setting } from "@/models/Setting";

const key = (themeId: string) => `theme-globals:${themeId}`;

/** Header, footer and other site-wide theme values saved under Website Settings → Theme Setting. */
export const getThemeGlobals = cache(async (themeId: string): Promise<Record<string, unknown>> => {
  return siteCached(`setting:${key(themeId)}`, async () => {
    await connectDb();
    const doc = await Setting.findOne({ key: key(themeId) }).lean();
    return doc?.value && typeof doc.value === "object" && !Array.isArray(doc.value)
      ? (doc.value as Record<string, unknown>)
      : {};
  });
});

export async function saveThemeGlobals(
  themeId: string,
  values: Record<string, unknown>,
): Promise<void> {
  await saveSetting(key(themeId), values);
}
