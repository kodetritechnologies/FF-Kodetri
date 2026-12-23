import "server-only";
import { connectDb } from "@/lib/db";
import { richText } from "@/lib/security/sanitize";
import { isStore } from "@/lib/store/site";
import { MobileAppPage } from "@/models/MobileAppPage";
import { getMobileSettings } from "./settings";
import { APP_SCREENS, cleanScreen, type ScreenContent } from "./widgets";

/** A screen's content as stored, cleaned, with the app-wide colours (they always win). */
export async function screenContent(stored: unknown): Promise<ScreenContent> {
  const [settings, store] = await Promise.all([getMobileSettings(), isStore()]);
  return { ...cleanScreen(stored, { store, cleanHtml: richText }), theme_color: settings.colors };
}

export async function findScreen(slug: string) {
  await connectDb();
  return MobileAppPage.findOne({ slug: String(slug).toLowerCase().slice(0, 100), deleted_at: null }).lean();
}

/** Every screen the app can open: the saved ones, plus built-in screens nobody changed yet. */
export async function listScreens() {
  await connectDb();
  const store = await isStore();
  const rows = await MobileAppPage.find({ deleted_at: null }).select("name slug builtin updated_at").sort({ created_at: 1 }).lean();
  const saved = new Map(rows.map((row) => [row.slug, row]));
  const builtins = APP_SCREENS.filter((screen) => store || !screen.storeOnly).map((screen) => ({ slug: screen.slug, name: saved.get(screen.slug)?.name ?? screen.title, builtin: true, saved: saved.has(screen.slug) }));
  const custom = rows.filter((row) => !APP_SCREENS.some((screen) => screen.slug === row.slug)).map((row) => ({ slug: row.slug, name: row.name, builtin: false, saved: true }));
  return [...builtins, ...custom];
}
