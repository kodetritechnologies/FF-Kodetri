import "server-only";
import fs from "fs";
import path from "path";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { cleanMenuTree } from "@/lib/cms/menu-clean";
import { menuLocation } from "@/lib/cms/menu-locations";
import { createThemeSection } from "@/lib/builder/blocks";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { syncHostMap } from "@/lib/platform/host-map";
import {
  clearWebsiteLookupCache,
  requireWebsiteContext,
  resolveWebsitesAdminState,
  runWithWebsite,
  toWebsiteContext,
} from "@/lib/tenant/context";
import { Navigation } from "@/models/Navigation";
import { Page } from "@/models/Page";
import { Setting } from "@/models/Setting";
import { Status } from "@/models/Status";
import { Website } from "@/models/Website";
import {
  installedThemes,
  loadTheme,
  resolveCatalogThemeSourceDir,
  resolveThemeDiskDir,
  themeChoiceFileFor,
  writeThemeChoice,
} from "./loader";
import { cleanThemeProps } from "./values";
import { ensureThemeSeeded, seedThemeResources } from "./theme-seeds";

const KEY = "active-theme";

/** Theme Setting → "Activate": the website uses this theme ("" = the built-in design). Nothing is deleted. */
export async function chooseTheme(theme: string): Promise<void> {
  const ctx = await requireWebsiteContext();
  if (theme && !installedThemes(ctx.websiteId, ctx.adminId).includes(theme)) {
    throw new Error("This theme is not installed.");
  }
  await saveSetting(KEY, { theme });
  await Website.updateOne({ _id: ctx.websiteId }, { $set: { theme } });
  writeThemeChoice(theme, ctx.websiteId);
  clearWebsiteLookupCache();
  await syncHostMap().catch(() => {});
  if (theme) await ensureThemeSeeded(theme);
}

/** Brings per-website theme choice files back from the database when missing. */
export async function ensureThemeChoiceFile(): Promise<void> {
  await connectDb();
  const websites = await Website.find({}).lean();
  const adminStates = await resolveWebsitesAdminState(websites);
  for (const site of websites) {
    const file = themeChoiceFileFor(String(site._id));
    if (fs.existsSync(file)) continue;
    const ctx = toWebsiteContext(site, adminStates.get(String(site._id))?.adminActive ?? false);
    const doc = await runWithWebsite(ctx, () => Setting.findOne({ key: KEY }).lean().catch(() => null));
    const theme = (doc?.value as { theme?: unknown } | undefined)?.theme;
    const resolved = typeof theme === "string" ? theme : site.theme ?? "";
    writeThemeChoice(resolved, ctx.websiteId);
  }
}

type SampleSectionEntry = string | { section: string; props?: Record<string, unknown> };

interface SampleFile {
  pages?: Array<{ name: string; slug: string; homepage?: boolean; sections: SampleSectionEntry[] }>;
  menus?: Array<{ location: string; items: Array<{ text: string; link: string }> }>;
}

/** What a theme's sample.json would add, for the screen. */
export function themeSample(theme: string, websiteId?: string | null, adminId?: string | null): SampleFile | null {
  let dir: string | null = null;
  if (installedThemes(websiteId, adminId).includes(theme)) {
    dir = resolveThemeDiskDir(theme, websiteId, adminId);
  } else if (!websiteId) {
    dir = resolveCatalogThemeSourceDir(theme);
  }
  if (!dir) return null;
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, "sample.json"), "utf8")) as SampleFile;
  } catch {
    return null;
  }
}

/**
 * "Import sample content": the pages (built from the theme's sections) and menus of the theme's
 * sample.json. Pages whose address is taken and menus that exist already are left as they are.
 * When `fallbackHome` is set and a theme has no `sample.json`, builds a starter Home page from
 * the theme's sections so custom-uploaded themes still launch with demo content.
 */
export async function importThemeSample(
  theme: string,
  options?: { fallbackHome?: boolean },
): Promise<{ pages: number; menus: number; skipped: string[] }> {
  const ctx = await requireWebsiteContext();
  const sample = themeSample(theme, ctx.websiteId, ctx.adminId);
  const loaded = loadTheme(theme, ctx.websiteId, ctx.adminId);
  if (!loaded) throw new Error("Selected theme was not found.");
  if (!sample && !options?.fallbackHome) throw new Error("This theme has no sample content.");
  await connectDb();
  const statuses = await Status.find({ group: "content", slug: "published" }).lean();
  const published = statuses[0]?._id;
  if (!published) throw new Error("The content statuses are missing (Master → Status).");
  const result = { pages: 0, menus: 0, skipped: [] as string[] };
  let hasHome = Boolean(await Page.exists({ is_homepage: true, deleted_at: null }));
  const samplePages = sample
    ? (sample.pages ?? []).slice(0, 30)
    : options?.fallbackHome && loaded.sections.size > 0
      ? [
          {
            name: "Home",
            slug: "home",
            homepage: true,
            sections: [...loaded.sections.values()].map((entry) => entry.def.type.replace(/^theme:/, "")),
          },
        ]
      : [];
  for (const page of samplePages) {
    const slug = toSlug(page.slug || page.name, true).slice(0, 100);
    if (!slug || (await Page.exists({ slug }))) {
      result.skipped.push(`Page /${slug}`);
      continue;
    }
    const layout = (page.sections ?? [])
      .map((item) => {
        const name = typeof item === "string" ? item : item?.section;
        const entry = name ? loaded.sections.get(`theme:${name}`) : undefined;
        if (!entry) return null;
        const extraProps = typeof item === "object" && item?.props ? item.props : {};
        return createThemeSection(entry.def.type, cleanThemeProps(entry.def.fields, extraProps));
      })
      .filter((section): section is NonNullable<typeof section> => Boolean(section));
    const isHomepage = page.homepage === true && !hasHome;
    await new Page({
      name: String(page.name).slice(0, 200),
      slug: await uniqueSlug(Page, slug),
      builder: true,
      layout,
      content: "",
      status: published,
      published_at: new Date(),
      is_homepage: isHomepage,
    }).save();
    if (isHomepage) hasHome = true;
    result.pages++;
  }
  for (const menu of sample?.menus ?? []) {
    const location = menuLocation(menu.location);
    if (!location) continue;
    if (await Navigation.exists({ name: location.id, deleted_at: null })) {
      result.skipped.push(`${location.name}`);
      continue;
    }
    const tree = cleanMenuTree(menu.items.slice(0, 30).map((item, index) => ({ id: `s${index}`, text: item.text, slug: "", type: "custom", key: "", link: item.link, icon: "", children: [] })));
    if (typeof tree === "string") continue;
    await new Navigation({ name: location.id, slug: await uniqueSlug(Navigation, location.id), view: location.type, value: tree }).save();
    result.menus++;
  }
  await seedThemeResources(theme);
  return result;
}
