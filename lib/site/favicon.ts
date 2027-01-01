import "server-only";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { LRUCache } from "lru-cache";
import sharp from "sharp";
import { resolveAdminLogo } from "@/lib/admin/palette";
import { getAdminThemeSettings } from "@/lib/admin/theme";
import { resolveUploadFile } from "@/lib/files";
import { isInstalled } from "@/lib/install/state";
import { getThemeGlobals } from "@/lib/theme/globals";
import { resolveActiveTheme } from "@/lib/theme/loader";
import { siteCached } from "@/lib/site/site-cache";
import { resolveWebsiteContext, type WebsiteContext } from "@/lib/tenant/context";
import { getWebsiteSettings } from "@/lib/website-settings";

export type IconScope = "platform" | "admin" | "site";

const IMAGE_TYPES: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
};

const PLATFORM_ICON_VERSION = "p1";

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (ch) => {
    switch (ch) {
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "&":
        return "&amp;";
      case "'":
        return "&apos;";
      case '"':
        return "&quot;";
      default:
        return ch;
    }
  });
}

function normalizeHex(hex: string | undefined, fallback: string): string {
  const clean = (hex ?? "").trim();
  return /^#[0-9a-f]{6}$/i.test(clean) ? clean : fallback;
}

function safeInitial(name: string): string {
  const cleaned = name.trim();
  const match = /[A-Z0-9]/i.exec(cleaned);
  return match ? match[0].toUpperCase() : "W";
}

/** Platform Control (Super Admin / Install / New Website Registration) emblem. */
function platformSvg(): string {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">',
    "<defs>",
    '<linearGradient id="pg" x1="0%" y1="0%" x2="100%" y2="100%">',
    '<stop offset="0%" stop-color="#1d4a26"/>',
    '<stop offset="100%" stop-color="#2f6b3a"/>',
    "</linearGradient>",
    "</defs>",
    '<rect width="64" height="64" rx="16" fill="url(#pg)"/>',
    '<rect x="2" y="2" width="60" height="60" rx="14" fill="none" stroke="#f0c35a" stroke-opacity="0.45" stroke-width="2"/>',
    '<rect x="15" y="15" width="14" height="14" rx="4" fill="#ffffff"/>',
    '<rect x="35" y="15" width="14" height="14" rx="4" fill="#f0c35a"/>',
    '<rect x="15" y="35" width="14" height="14" rx="4" fill="#ffffff" fill-opacity="0.88"/>',
    '<rect x="35" y="35" width="14" height="14" rx="4" fill="#ffffff"/>',
    "</svg>",
  ].join("");
}

/** Clean rounded-square initial monogram fallback when a website has no image logo saved. */
function monogramSvg(options: {
  name: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex?: string;
}): string {
  const letter = escapeXml(safeInitial(options.name));
  const c1 = normalizeHex(options.primaryHex, "#2563eb");
  const c2 = normalizeHex(options.secondaryHex, "#0f766e");
  const accent = options.accentHex ? normalizeHex(options.accentHex, "#f0c35a") : "";
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">',
    "<defs>",
    '<linearGradient id="mg" x1="0%" y1="0%" x2="100%" y2="100%">',
    `<stop offset="0%" stop-color="${c1}"/>`,
    `<stop offset="100%" stop-color="${c2}"/>`,
    "</linearGradient>",
    "</defs>",
    '<rect width="64" height="64" rx="16" fill="url(#mg)"/>',
    accent
      ? `<circle cx="50" cy="14" r="6" fill="${accent}"/>`
      : "",
    `<text x="50%" y="54%" dominant-baseline="central" text-anchor="middle" fill="#ffffff" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="34" font-weight="800">${letter}</text>`,
    "</svg>",
  ].join("");
}

async function resolveThemeDefaultLogo(themeId: string): Promise<string> {
  const theme = await resolveActiveTheme();
  if (!theme || theme.info.id !== themeId) return "";
  const globals = await getThemeGlobals(theme.info.id).catch(() => ({} as Record<string, unknown>));
  for (const key of ["favicon", "brand_logo", "site_logo", "header_logo", "logo"]) {
    const val = globals[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  const logoFields = theme.globalFields.filter(
    (field) =>
      field.kind === "image" &&
      typeof field.defaultValue === "string" &&
      field.defaultValue.trim().length > 0,
  );
  const exact = logoFields.find((field) =>
    /^(favicon|brand_logo|site_logo|header_logo|logo)$/i.test(field.name),
  );
  if (exact && typeof exact.defaultValue === "string") return exact.defaultValue.trim();
  const fallback = logoFields.find((field) => /(favicon|logo)/i.test(field.name));
  return fallback && typeof fallback.defaultValue === "string" ? fallback.defaultValue.trim() : "";
}

async function resolveLocalImagePath(
  rawUrl: string,
  themeDir: string | null,
): Promise<{ filePath: string; ext: string; mtimeMs: number } | null> {
  const clean = rawUrl.split(/[?#]/)[0]?.trim() ?? "";
  if (!clean) return null;

  if (clean.startsWith("/media/")) {
    let rel = "";
    try {
      rel = decodeURIComponent(clean.slice("/media/".length));
    } catch {
      return null;
    }
    const parts = rel.split("/").filter(Boolean);
    if (
      parts.length === 0 ||
      parts.length > 6 ||
      parts.some((part) => !/^[\w.\-]+$/.test(part) || part.startsWith("."))
    ) {
      return null;
    }
    const resolved = await resolveUploadFile(parts.join("/"));
    if (!resolved) return null;
    const ext = path.extname(resolved).toLowerCase();
    if (!IMAGE_TYPES[ext]) return null;
    const stat = await fs.stat(resolved).catch(() => null);
    if (!stat?.isFile()) return null;
    return { filePath: resolved, ext, mtimeMs: Math.floor(stat.mtimeMs) };
  }

  if (themeDir && (clean.startsWith("/theme/assets/") || !/^([a-z][\w+.-]*:|\/)/i.test(clean))) {
    const stripped = clean
      .replace(/^\/theme\/assets\//, "")
      .replace(/^(\.\/)+/, "")
      .replace(/^assets\//, "");
    const parts = stripped.split("/").filter(Boolean);
    if (
      parts.length === 0 ||
      parts.length > 10 ||
      parts.some((part) => !/^[\w@.%+-]+$/.test(part) || part.startsWith("."))
    ) {
      return null;
    }
    const assetsRoot = path.join(/* turbopackIgnore: true */ themeDir, "assets");
    const target = path.resolve(assetsRoot, ...parts);
    if (!target.startsWith(assetsRoot + path.sep)) return null;
    const ext = path.extname(target).toLowerCase();
    if (!IMAGE_TYPES[ext]) return null;
    const stat = await fs.stat(target).catch(() => null);
    if (!stat?.isFile()) return null;
    return { filePath: target, ext, mtimeMs: Math.floor(stat.mtimeMs) };
  }

  return null;
}

interface ResolvedIconSpec {
  scope: IconScope;
  mime: string;
  tag: string;
  file?: { filePath: string; ext: string };
  svg?: string;
}

async function resolveIconSpec(scope: IconScope): Promise<ResolvedIconSpec> {
  if (scope === "platform" || !isInstalled()) {
    return {
      scope: "platform",
      mime: "image/svg+xml",
      tag: PLATFORM_ICON_VERSION,
      svg: platformSvg(),
    };
  }

  let ctx: WebsiteContext | null = null;
  try {
    ctx = await resolveWebsiteContext();
  } catch {
    ctx = null;
  }

  if (!ctx || ctx.status === "suspended" || !ctx.adminActive) {
    if (!ctx) {
      return {
        scope: "platform",
        mime: "image/svg+xml",
        tag: PLATFORM_ICON_VERSION,
        svg: platformSvg(),
      };
    }
  }

  return siteCached(`icon-spec:v1:${scope}:${ctx.theme}:${ctx.name}`, async () => {
    const [websiteSettings, adminTheme, activeTheme] = await Promise.all([
      getWebsiteSettings().catch(() => null),
      scope === "admin" ? getAdminThemeSettings().catch(() => null) : Promise.resolve(null),
      resolveActiveTheme().catch(() => null),
    ]);

    const logos = (websiteSettings?.store_logo ?? {}) as Record<string, string | undefined>;
    const candidates: string[] = [];

    if (scope === "admin") {
      const pickedAdminLogo = resolveAdminLogo(logos, adminTheme?.sidebar ?? "#1d4a26");
      for (const url of [
        logos.favicon,
        logos.admin_logo,
        pickedAdminLogo,
        logos.primary_logo,
        logos.header_logo_light,
        logos.header_logo_dark,
        logos.secondary_logo,
      ]) {
        if (url && !candidates.includes(url)) candidates.push(url);
      }
    } else {
      for (const url of [
        logos.favicon,
        logos.primary_logo,
        logos.header_logo_light,
        logos.header_logo_dark,
        logos.secondary_logo,
        logos.admin_logo,
      ]) {
        if (url && !candidates.includes(url)) candidates.push(url);
      }
    }

    if (activeTheme) {
      const themeLogo = await resolveThemeDefaultLogo(activeTheme.info.id);
      if (themeLogo && !candidates.includes(themeLogo)) candidates.push(themeLogo);
    }

    for (const candidate of candidates) {
      const localFile = await resolveLocalImagePath(candidate, activeTheme?.dir ?? null);
      if (!localFile) continue;
      const outMime =
        localFile.ext === ".svg"
          ? "image/svg+xml"
          : localFile.ext === ".ico"
            ? "image/x-icon"
            : "image/png";
      const hash = crypto
        .createHash("sha1")
        .update(`${scope}:${ctx.websiteId}:${candidate}:${localFile.mtimeMs}`)
        .digest("hex")
        .slice(0, 8);
      return {
        scope,
        mime: outMime,
        tag: hash,
        file: { filePath: localFile.filePath, ext: localFile.ext },
      };
    }

    const primaryHex =
      scope === "admin" ? normalizeHex(adminTheme?.primary, "#2f6b3a") : "#0b3982";
    const secondaryHex =
      scope === "admin" ? normalizeHex(adminTheme?.sidebar, "#1d4a26") : "#0f766e";
    const accentHex = scope === "admin" ? normalizeHex(adminTheme?.accent, "#f0c35a") : undefined;
    const svg = monogramSvg({
      name: ctx.name || "Website",
      primaryHex,
      secondaryHex,
      accentHex,
    });
    const hash = crypto
      .createHash("sha1")
      .update(`${scope}:${ctx.websiteId}:${ctx.name}:${primaryHex}:${secondaryHex}`)
      .digest("hex")
      .slice(0, 8);
    return { scope, mime: "image/svg+xml", tag: hash, svg };
  });
}

/** Static metadata descriptor for Platform/Super Admin routes (no DB call required). */
export function platformIconsMetadata(): NonNullable<Metadata["icons"]> {
  const url = `/api/site/icon?scope=platform&v=${PLATFORM_ICON_VERSION}`;
  return {
    icon: [{ url, type: "image/svg+xml", sizes: "any" }],
    shortcut: [{ url, type: "image/svg+xml" }],
  };
}

/** Builds tenant-aware & cache-busted Next.js `metadata.icons` for storefront or admin routes. */
export async function resolveSiteIconMetadata(
  scope: IconScope,
): Promise<NonNullable<Metadata["icons"]>> {
  const spec = await resolveIconSpec(scope);
  const url = `/api/site/icon?scope=${spec.scope}&v=${spec.tag}`;
  const isPng = spec.mime === "image/png";
  return {
    icon: [
      {
        url,
        type: spec.mime,
        ...(isPng ? { sizes: "64x64" } : { sizes: "any" }),
      },
    ],
    shortcut: [{ url, type: spec.mime }],
    ...(isPng ? { apple: [{ url, sizes: "64x64", type: "image/png" }] } : {}),
  };
}

const gIconBytes = globalThis as typeof globalThis & {
  __iconBytesCache?: LRUCache<string, Uint8Array>;
};
const iconBytesCache = (gIconBytes.__iconBytesCache ??= new LRUCache<string, Uint8Array>({
  max: 256,
  ttl: 300_000,
}));

/** Serves the actual icon bytes (`PNG`, `SVG`, or `ICO`) for `/api/site/icon` and `/favicon.ico`. */
export async function resolveSiteIconResponse(
  scope: IconScope,
  options?: { versioned?: boolean },
): Promise<Response> {
  const spec = await resolveIconSpec(scope);
  const cacheControl = options?.versioned
    ? "public, max-age=3600, stale-while-revalidate=86400"
    : "public, max-age=60, must-revalidate";

  if (spec.file) {
    const byteKey = `${spec.scope}:${spec.tag}:${spec.mime}`;
    const cachedBytes = iconBytesCache.get(byteKey);
    if (cachedBytes) {
      return new Response(new Uint8Array(cachedBytes), {
        headers: {
          "Content-Type": spec.mime,
          "Content-Length": String(cachedBytes.byteLength),
          "Cache-Control": cacheControl,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    try {
      const raw = await fs.readFile(spec.file.filePath);
      const bytes =
        spec.file.ext === ".svg" || spec.file.ext === ".ico"
          ? new Uint8Array(raw)
          : new Uint8Array(
              await sharp(raw, { failOn: "none" })
                .rotate()
                .resize(64, 64, {
                  fit: "contain",
                  background: { r: 0, g: 0, b: 0, alpha: 0 },
                })
                .png({ compressionLevel: 9 })
                .toBuffer(),
            );
      iconBytesCache.set(byteKey, bytes);
      return new Response(new Uint8Array(bytes), {
        headers: {
          "Content-Type": spec.file.ext === ".svg" || spec.file.ext === ".ico" ? spec.mime : "image/png",
          "Content-Length": String(bytes.byteLength),
          "Cache-Control": cacheControl,
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      // Fall back below if file read/resize unexpectedly fails
    }
  }

  const body = spec.svg ?? platformSvg();
  return new Response(body, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
