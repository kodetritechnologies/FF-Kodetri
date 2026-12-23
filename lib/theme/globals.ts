import "server-only";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { Setting } from "@/models/Setting";

const key = (themeId: string) => `theme-globals:${themeId}`;

/** Header, footer and other site-wide theme values saved under Website Settings → Theme Setting. */
export async function getThemeGlobals(themeId: string): Promise<Record<string, unknown>> {
  await connectDb();
  const doc = await Setting.findOne({ key: key(themeId) }).lean();
  return doc?.value && typeof doc.value === "object" && !Array.isArray(doc.value)
    ? (doc.value as Record<string, unknown>)
    : {};
}

export async function saveThemeGlobals(
  themeId: string,
  values: Record<string, unknown>,
): Promise<void> {
  await saveSetting(key(themeId), values);
}
