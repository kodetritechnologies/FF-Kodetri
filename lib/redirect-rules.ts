import fs from "fs";
import path from "path";
import { dataDir, siteDataDir } from "@/lib/data-dir";

/**
 * URL redirect rules, shared by the admin screen (which writes them) and the proxy (which
 * applies them). The database is the source; per-website files let the proxy read them on
 * every request without a database query. No server-only imports here.
 */
export interface RedirectRule {
  /** Path on this site, e.g. "/old-page". */
  current_url: string;
  /** Path on this site or a full https address. */
  redirect_url: string;
  redirect_type: "301" | "302";
}

export const REDIRECT_FILE = dataDir("redirects.json");

export function redirectFileFor(websiteId?: string | null): string {
  return websiteId ? siteDataDir(websiteId, "redirects.json") : REDIRECT_FILE;
}

/** Paths the redirect rules never touch, so a rule cannot lock anyone out of the admin panel. */
const PROTECTED = /^\/(admin|api|_next|install|media|theme|vendor|site|owner|super-admin)(\/|$)/;

/** "/Old-Page/" and "/old-page" are the same rule. Query strings are not part of a rule. */
export function normalRedirectPath(value: string): string {
  const pathOnly = value.trim().split(/[?#]/)[0];
  const decoded = (() => {
    try {
      return decodeURI(pathOnly);
    } catch {
      return pathOnly;
    }
  })();
  return (decoded.replace(/\/+$/, "") || "/").toLowerCase();
}

export function isProtectedPath(value: string): boolean {
  return PROTECTED.test(value);
}

const FILE_CHECK_TTL_MS = 2_000;
const cachedByFile = new Map<string, { stamp: number; checkedAt: number; map: Map<string, RedirectRule> }>();

function rules(file: string): Map<string, RedirectRule> {
  const now = Date.now();
  const hit = cachedByFile.get(file);
  if (hit && now - hit.checkedAt < FILE_CHECK_TTL_MS) return hit.map;
  let stamp = -1;
  try {
    stamp = fs.statSync(file).mtimeMs;
  } catch {
    cachedByFile.set(file, { stamp: -1, checkedAt: now, map: new Map() });
    return new Map();
  }
  if (hit && hit.stamp === stamp) {
    hit.checkedAt = now;
    return hit.map;
  }
  const map = new Map<string, RedirectRule>();
  try {
    const list = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Array.isArray(list)) {
      for (const rule of list as RedirectRule[]) {
        if (rule && typeof rule.current_url === "string" && typeof rule.redirect_url === "string")
          map.set(normalRedirectPath(rule.current_url), rule);
      }
    }
  } catch {}
  cachedByFile.set(file, { stamp, checkedAt: now, map });
  return map;
}

/** The rule for a request path, if there is one. */
export function findRedirect(pathname: string, websiteId?: string | null): RedirectRule | null {
  if (isProtectedPath(pathname)) return null;
  if (!websiteId) return null;
  const map = rules(redirectFileFor(websiteId));
  if (map.size === 0) return null;
  return map.get(normalRedirectPath(pathname)) ?? null;
}

/** Writes the proxy's copy of the rules. */
export function writeRedirectFile(list: RedirectRule[], websiteId?: string | null): void {
  const file = redirectFileFor(websiteId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(list));
  fs.renameSync(temp, file);
  cachedByFile.delete(file);
}
