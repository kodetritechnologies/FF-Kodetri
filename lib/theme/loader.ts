import "server-only";
import fs from "fs";
import path from "path";
import { dataDir, siteDataDir } from "@/lib/data-dir";
import { getEnv } from "@/lib/config/env";
import { createLogger } from "@/lib/logger";
import { adminIdForWebsiteInMap, readHostMap } from "@/lib/platform/host-map-file";
import { getWebsiteContext, resolveWebsiteContext } from "@/lib/tenant/context";
import { globalFields, parseSection } from "./parse";
import type { ThemeDataConfig, ThemeField, ThemeInfo, ThemeSectionDef } from "./types";

const logger = createLogger("theme");

export const THEMES_ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), "themes");

const NAME = /^[a-z0-9_-]+$/i;

export function baseUploadedThemesRoot(): string {
  try {
    return path.resolve(/* turbopackIgnore: true */ getEnv().UPLOAD_DIR, "theme");
  } catch {
    return path.resolve(/* turbopackIgnore: true */ "./public/uploads", "theme");
  }
}

export function resolveAdminForWebsite(websiteId?: string | null, adminId?: string | null): string | null {
  if (adminId) return adminId;
  const ctx = getWebsiteContext();
  if (ctx && (!websiteId || ctx.websiteId === websiteId) && ctx.adminId) return ctx.adminId;
  return websiteId ? adminIdForWebsiteInMap(websiteId) : null;
}

export function uploadedThemesSiteDir(adminId: string, websiteId: string): string {
  return path.join(/* turbopackIgnore: true */ baseUploadedThemesRoot(), adminId, websiteId);
}

export function uploadedThemeDir(adminId: string, websiteId: string, id: string): string {
  return path.join(/* turbopackIgnore: true */ uploadedThemesSiteDir(adminId, websiteId), id);
}

/** Finds a per-website theme folder under `public/uploads/theme/<adminId>/<websiteId>/<id>`. */
export function findUploadedThemeDir(
  id: string,
  websiteId: string,
  adminId?: string | null,
): string | null {
  if (!NAME.test(id) || !websiteId) return null;
  const resolvedAdmin = resolveAdminForWebsite(websiteId, adminId);
  if (resolvedAdmin) {
    const exact = uploadedThemeDir(resolvedAdmin, websiteId, id);
    if (fs.existsSync(path.join(/* turbopackIgnore: true */ exact, "theme.json"))) return exact;
  }
  const root = baseUploadedThemesRoot();
  try {
    for (const adminEntry of fs.readdirSync(/* turbopackIgnore: true */ root, { withFileTypes: true })) {
      if (!adminEntry.isDirectory() || adminEntry.name.startsWith(".")) continue;
      const candidate = path.join(/* turbopackIgnore: true */ root, adminEntry.name, websiteId, id);
      if (fs.existsSync(path.join(/* turbopackIgnore: true */ candidate, "theme.json"))) return candidate;
    }
  } catch {}
  return null;
}

function scanThemeNames(dir: string | null): string[] {
  if (!dir) return [];
  try {
    return fs
      .readdirSync(/* turbopackIgnore: true */ dir, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() &&
          NAME.test(entry.name) &&
          fs.existsSync(path.join(/* turbopackIgnore: true */ dir, entry.name, "theme.json")),
      )
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

export function siteUploadedThemeNames(websiteId?: string | null, adminId?: string | null): string[] {
  const siteId = websiteId ?? getWebsiteContext()?.websiteId ?? null;
  if (!siteId) return [];
  const names = new Set<string>();
  const resolvedAdmin = resolveAdminForWebsite(siteId, adminId);
  if (resolvedAdmin) {
    for (const n of scanThemeNames(uploadedThemesSiteDir(resolvedAdmin, siteId))) names.add(n);
  }
  const root = baseUploadedThemesRoot();
  try {
    for (const adminEntry of fs.readdirSync(/* turbopackIgnore: true */ root, { withFileTypes: true })) {
      if (!adminEntry.isDirectory() || adminEntry.name.startsWith(".")) continue;
      for (const n of scanThemeNames(path.join(/* turbopackIgnore: true */ root, adminEntry.name, siteId))) {
        names.add(n);
      }
    }
  } catch {}
  for (const n of scanThemeNames(siteDataDir(siteId, "themes"))) names.add(n);
  return [...names].sort();
}

export interface LoadedTheme {
  info: ThemeInfo;
  dir: string;
  stamp?: number;
  layout: string;
  partials: Map<string, string>;
  sections: Map<string, { def: ThemeSectionDef; html: string }>;
  /** Editable fields of the layout and its partials (header, footer), set once for the whole site. */
  globalFields: ThemeField[];
  /** Problems found while loading, shown in the admin panel. */
  warnings: string[];
}

/**
 * Every theme available: starter folders under `themes/`, plus per-website themes
 * under `public/uploads/theme/<adminId>/<websiteId>/` when scoped to a website.
 */
export function installedThemes(websiteId?: string | null, adminId?: string | null): string[] {
  const names = new Set<string>(scanThemeNames(THEMES_ROOT));
  const siteId = websiteId ?? getWebsiteContext()?.websiteId ?? null;
  if (siteId) {
    for (const n of siteUploadedThemeNames(siteId, adminId)) names.add(n);
  }
  return [...names].sort();
}

export function isStarterTheme(id: string): boolean {
  return NAME.test(id) && fs.existsSync(path.join(/* turbopackIgnore: true */ THEMES_ROOT, id, "theme.json"));
}

export function isUploadedSiteTheme(
  id: string,
  websiteId?: string | null,
  adminId?: string | null,
): boolean {
  const siteId = websiteId ?? getWebsiteContext()?.websiteId ?? null;
  if (!siteId || !NAME.test(id)) return false;
  if (findUploadedThemeDir(id, siteId, adminId)) return true;
  return fs.existsSync(path.join(/* turbopackIgnore: true */ siteDataDir(siteId, "themes", id), "theme.json"));
}

export interface CatalogThemeEntry {
  id: string;
  siteId: string | null;
  adminId: string | null;
  dir: string;
}

function addUploadedEntriesForAdminSite(
  byId: Map<string, CatalogThemeEntry>,
  siteId: string,
  adminId: string | null,
) {
  for (const id of siteUploadedThemeNames(siteId, adminId)) {
    if (byId.has(id)) continue;
    const dir = findUploadedThemeDir(id, siteId, adminId) ?? siteDataDir(siteId, "themes", id);
    if (fs.existsSync(path.join(/* turbopackIgnore: true */ dir, "theme.json"))) {
      byId.set(id, { id, siteId, adminId, dir });
    }
  }
}

/**
 * All themes shown during new-website registration and Super Admin provisioning:
 * shared `themes/` plus any themes uploaded by Admins on `Main Website` or other sites.
 */
export function catalogThemes(): CatalogThemeEntry[] {
  const byId = new Map<string, CatalogThemeEntry>();
  for (const id of scanThemeNames(THEMES_ROOT)) {
    byId.set(id, {
      id,
      siteId: null,
      adminId: null,
      dir: path.join(/* turbopackIgnore: true */ THEMES_ROOT, id),
    });
  }
  const defaultSite = readHostMap().defaultSite;
  if (defaultSite?.websiteId) {
    addUploadedEntriesForAdminSite(byId, defaultSite.websiteId, defaultSite.adminId ?? null);
  }
  const root = baseUploadedThemesRoot();
  try {
    for (const adminEntry of fs.readdirSync(/* turbopackIgnore: true */ root, { withFileTypes: true })) {
      if (!adminEntry.isDirectory() || adminEntry.name.startsWith(".")) continue;
      const adminDir = path.join(/* turbopackIgnore: true */ root, adminEntry.name);
      for (const siteEntry of fs.readdirSync(/* turbopackIgnore: true */ adminDir, { withFileTypes: true })) {
        if (!siteEntry.isDirectory() || siteEntry.name.startsWith(".")) continue;
        addUploadedEntriesForAdminSite(byId, siteEntry.name, adminEntry.name);
      }
    }
  } catch {}
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function resolveCatalogThemeSourceDir(id: string): string | null {
  if (!NAME.test(id)) return null;
  return catalogThemes().find((entry) => entry.id === id)?.dir ?? null;
}

export const THEME_CHOICE_FILE = dataDir("active-theme.json");

export function themeChoiceFileFor(websiteId?: string | null): string {
  return websiteId ? siteDataDir(websiteId, "active-theme.json") : THEME_CHOICE_FILE;
}

export function siteThemeDir(websiteId: string, id: string, adminId?: string | null): string {
  const aid = resolveAdminForWebsite(websiteId, adminId);
  if (aid) return uploadedThemeDir(aid, websiteId, id);
  return siteDataDir(websiteId, "themes", id);
}

const choiceCache = new Map<string, { stamp: number; theme: string | null }>();

/** null: nothing chosen in the admin panel; "": the built-in design; else a theme folder. */
export function chosenTheme(websiteId?: string | null): string | null {
  const id = websiteId ?? getWebsiteContext()?.websiteId ?? null;
  if (!id) return null;
  const file = themeChoiceFileFor(id);
  let stamp = -1;
  try {
    stamp = fs.statSync(file).mtimeMs;
  } catch {
    return null;
  }
  const hit = choiceCache.get(id);
  if (hit && hit.stamp === stamp) return hit.theme;
  let theme: string | null = null;
  try {
    const value = JSON.parse(fs.readFileSync(file, "utf8"))?.theme;
    theme = typeof value === "string" && (value === "" || NAME.test(value)) ? value : null;
  } catch {}
  choiceCache.set(id, { stamp, theme });
  return theme;
}

export function writeThemeChoice(theme: string, websiteId?: string | null): void {
  const id = websiteId ?? getWebsiteContext()?.websiteId ?? null;
  const file = themeChoiceFileFor(id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temp, JSON.stringify({ theme }));
  fs.renameSync(temp, file);
  if (id) choiceCache.delete(id);
}

function themeExists(id: string, websiteId?: string | null, adminId?: string | null): boolean {
  if (!id || !NAME.test(id)) return false;
  if (isStarterTheme(id)) return true;
  if (!websiteId) return false;
  if (findUploadedThemeDir(id, websiteId, adminId)) return true;
  return fs.existsSync(path.join(/* turbopackIgnore: true */ siteDataDir(websiteId, "themes", id), "theme.json"));
}

export function activeThemeId(
  websiteId?: string | null,
  fallbackTheme?: string | null,
  adminId?: string | null,
): string | null {
  const ctx = getWebsiteContext();
  const id = websiteId ?? ctx?.websiteId ?? null;
  let wanted = chosenTheme(id);
  if (wanted === null) wanted = fallbackTheme ?? ctx?.theme ?? null;
  if (wanted === null) {
    try {
      wanted = getEnv().THEME;
    } catch {
      wanted = "";
    }
  }
  const aid = adminId ?? ctx?.adminId ?? null;
  return wanted && themeExists(wanted, id, aid) ? wanted : null;
}

export function resolveActiveThemeId(): Promise<string | null> {
  return (async () => {
    const ctx = await resolveWebsiteContext();
    if (!ctx) return null;
    return activeThemeId(ctx.websiteId, ctx.theme, ctx.adminId);
  })();
}

const ASSET_VERSION_TTL_MS = process.env.NODE_ENV === "production" ? 60_000 : 5_000;

export function clearThemeMemoryCache(): void {
  cache.clear();
  choiceCache.clear();
  assetVersionCache.clear();
}

function readText(file: string): string {
  return fs.readFileSync(file, "utf8");
}

function stamp(dir: string): number {
  let newest = 0;
  for (const sub of ["", "partials", "sections"]) {
    try {
      const subDir = path.join(/* turbopackIgnore: true */ dir, sub);
      for (const entry of fs.readdirSync(/* turbopackIgnore: true */ subDir, { withFileTypes: true })) {
        if (entry.isFile())
          newest = Math.max(newest, fs.statSync(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ subDir, entry.name)).mtimeMs);
      }
      newest = Math.max(newest, fs.statSync(/* turbopackIgnore: true */ subDir).mtimeMs);
    } catch {}
  }
  return newest;
}

const cache =
  (
    globalThis as typeof globalThis & {
      __themeCache?: Map<string, { stamp: number; checkedAt: number; theme: LoadedTheme }>;
    }
  ).__themeCache ?? new Map();
(globalThis as typeof globalThis & { __themeCache?: typeof cache }).__themeCache = cache;

const assetVersionCache =
  (
    globalThis as typeof globalThis & {
      __themeAssetVersionCache?: Map<string, { at: number; version: string }>;
    }
  ).__themeAssetVersionCache ?? new Map();
(globalThis as typeof globalThis & { __themeAssetVersionCache?: typeof assetVersionCache }).__themeAssetVersionCache =
  assetVersionCache;

function loadFromDisk(id: string, dir: string, dirStamp = 0): LoadedTheme {
  const warnings: string[] = [];

  let manifest: Record<string, unknown> = {};
  try {
    manifest = JSON.parse(readText(path.join(dir, "theme.json")));
  } catch (error) {
    warnings.push(`theme.json could not be read: ${(error as Error).message}`);
  }
  const list = (value: unknown) =>
    Array.isArray(value)
      ? value.filter(
          (item): item is string =>
            typeof item === "string" &&
            (/^https:\/\/[^\s"'<>]+$/.test(item) ||
              (/^[\w./-]+$/.test(item) && !item.includes(".."))),
        )
      : [];
  const dataCfg =
    manifest.data && typeof manifest.data === "object" && !Array.isArray(manifest.data)
      ? (manifest.data as ThemeDataConfig)
      : undefined;
  const info: ThemeInfo = {
    id,
    name: typeof manifest.name === "string" ? manifest.name : id,
    version: typeof manifest.version === "string" ? manifest.version : "1.0.0",
    author: typeof manifest.author === "string" ? manifest.author : "",
    css: list(manifest.css),
    js: list(manifest.js),
    ...(dataCfg ? { data: dataCfg } : {}),
  };

  let layout = "<main data-content></main>";
  try {
    layout = readText(path.join(dir, "layout.html"));
  } catch {
    warnings.push("layout.html is missing, so pages show without the theme's header and footer.");
  }

  const partials = new Map<string, string>();
  try {
    for (const file of fs.readdirSync(path.join(dir, "partials"))) {
      if (file.endsWith(".html") && NAME.test(file.slice(0, -5)))
        partials.set(file.slice(0, -5), readText(path.join(dir, "partials", file)));
    }
  } catch {}

  const sections = new Map<string, { def: ThemeSectionDef; html: string }>();
  try {
    for (const file of fs.readdirSync(path.join(dir, "sections")).sort()) {
      const base = file.slice(0, -5);
      if (!file.endsWith(".html") || !NAME.test(base)) continue;
      try {
        const html = readText(path.join(dir, "sections", file));
        const def = parseSection(base, html, partials);
        sections.set(def.type, { def, html });
      } catch (error) {
        warnings.push(`sections/${file}: ${(error as Error).message}`);
      }
    }
  } catch {}

  let layoutFields: ThemeField[] = [];
  try {
    layoutFields = globalFields(layout, partials);
  } catch (error) {
    warnings.push(`layout.html: ${(error as Error).message}`);
  }

  for (const warning of warnings) logger.warn(`Theme "${id}": ${warning}`);
  return { info, dir, stamp: dirStamp, layout, partials, sections, globalFields: layoutFields, warnings };
}

export function resolveThemeDiskDir(id: string, websiteId?: string | null, adminId?: string | null): string {
  const ctx = getWebsiteContext();
  const siteId = websiteId ?? ctx?.websiteId ?? null;
  const aid = adminId ?? (siteId && ctx?.websiteId === siteId ? ctx.adminId : null);
  if (siteId) {
    const uploaded = findUploadedThemeDir(id, siteId, aid);
    if (uploaded) return uploaded;
    const legacyCustomDir = siteDataDir(siteId, "themes", id);
    if (fs.existsSync(path.join(/* turbopackIgnore: true */ legacyCustomDir, "theme.json"))) return legacyCustomDir;
  }
  return path.join(/* turbopackIgnore: true */ THEMES_ROOT, id);
}

/** The active theme, read from disk and kept in memory until one of its files changes. */
export function loadTheme(
  id: string | null = activeThemeId(),
  websiteId?: string | null,
  adminId?: string | null,
): LoadedTheme | null {
  if (!id || !NAME.test(id)) return null;
  const ctx = getWebsiteContext();
  const siteId = websiteId ?? ctx?.websiteId ?? null;
  const aid = adminId ?? (siteId && ctx?.websiteId === siteId ? ctx.adminId : null);
  const dir = resolveThemeDiskDir(id, siteId, aid);
  if (!fs.existsSync(path.join(/* turbopackIgnore: true */ dir, "theme.json"))) return null;
  const cacheKey = `${dir}:${id}`;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && now - hit.checkedAt < ASSET_VERSION_TTL_MS) return hit.theme;
  const current = stamp(dir);
  if (hit && hit.stamp === current) {
    hit.checkedAt = now;
    return hit.theme;
  }
  const theme = loadFromDisk(id, dir, current);
  cache.set(cacheKey, { stamp: current, checkedAt: now, theme });
  return theme;
}

export async function resolveActiveTheme(id?: string | null): Promise<LoadedTheme | null> {
  const ctx = await resolveWebsiteContext();
  if (!ctx) return id ? loadTheme(id, null) : null;
  const resolvedId = id !== undefined ? id : activeThemeId(ctx.websiteId, ctx.theme);
  return loadTheme(resolvedId, ctx.websiteId, ctx.adminId);
}

export function themeSectionDefs(): ThemeSectionDef[] {
  const theme = loadTheme();
  return theme ? [...theme.sections.values()].map((entry) => entry.def) : [];
}

export async function resolveThemeSectionDefs(): Promise<ThemeSectionDef[]> {
  const theme = await resolveActiveTheme();
  return theme ? [...theme.sections.values()].map((entry) => entry.def) : [];
}

/** Changes whenever a theme file changes, so its address can be cached for a long time. */
export function assetVersion(theme: LoadedTheme, file: string): string {
  if (file.startsWith("https://")) return "";
  const cacheKey = `${theme.dir}:${file}`;
  const now = Date.now();
  const hit = assetVersionCache.get(cacheKey);
  if (hit && now - hit.at < ASSET_VERSION_TTL_MS) return hit.version;
  let version = theme.info.version;
  try {
    const relative = file.replace(/^(\.\/)+/, "").replace(/^assets\//, "");
    const stat = fs.statSync(path.join(theme.dir, "assets", relative));
    version = `${stat.size.toString(36)}${Math.floor(stat.mtimeMs).toString(36)}`;
  } catch {}
  assetVersionCache.set(cacheKey, { at: now, version });
  return version;
}
