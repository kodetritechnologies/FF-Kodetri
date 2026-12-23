import "server-only";
import { connectDb } from "@/lib/db";
import { isInstalled } from "@/lib/install/state";
import { siteCached } from "@/lib/site/site-cache";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import { Setting } from "@/models/Setting";
import {
  DEFAULT_ADMIN_THEME,
  normalizeAdminTheme,
  type AdminThemeSettings,
} from "@/lib/admin/palette";

export const ADMIN_THEME_SETTING_KEY = "admin-theme";

/** Reads the active website's saved Admin Panel color palette (falls back to default Forest). */
export async function getAdminThemeSettings(): Promise<AdminThemeSettings> {
  if (!isInstalled()) return DEFAULT_ADMIN_THEME;
  try {
    const ctx = await resolveWebsiteContext();
    if (!ctx) return DEFAULT_ADMIN_THEME;
    const saved = await siteCached(`setting:${ADMIN_THEME_SETTING_KEY}`, async () => {
      await connectDb();
      const doc = await Setting.findOne({ key: ADMIN_THEME_SETTING_KEY }).lean();
      return (doc?.value as Partial<AdminThemeSettings> | undefined) ?? null;
    });
    return normalizeAdminTheme(saved);
  } catch {
    return DEFAULT_ADMIN_THEME;
  }
}
