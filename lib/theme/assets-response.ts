import "server-only";
import fs from "fs/promises";
import path from "path";
import { LRUCache } from "lru-cache";
import { minify } from "@/lib/assets/minify";
import { getPerformanceSettings } from "@/lib/performance";

const STAT_TTL_MS = process.env.NODE_ENV === "production" ? 30_000 : 3_000;
const gAssetCache = globalThis as typeof globalThis & {
  __themeAssetBytesCache?: LRUCache<string, { checkedAt: number; mtimeMs: number; etag: string; body: Uint8Array }>;
};
const assetCache = (gAssetCache.__themeAssetBytesCache ??= new LRUCache({
  maxSize: 32 * 1024 * 1024,
  sizeCalculation: (item) => Math.max(256, item.body.byteLength),
  ttl: 120_000,
}));

const TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".eot": "application/vnd.ms-fontobject",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
};

/** Serves files from a theme's `assets/` folder safely with MIME, path-traversal, ETag, and RAM caching. */
export async function serveThemeAssetResponse(
  request: Request,
  themeDir: string,
  parts: string[],
  options?: { allowMinify?: boolean },
): Promise<Response> {
  if (
    parts.length === 0 ||
    parts.length > 10 ||
    parts.some((part) => !/^[\w@.%+-]+$/.test(part) || part.startsWith("."))
  ) {
    return new Response(null, { status: 404 });
  }

  const root = path.join(/* turbopackIgnore: true */ themeDir, "assets");
  const target = path.join(/* turbopackIgnore: true */ root, ...parts.map((part) => decodeURIComponent(part)));
  const extension = path.extname(target).toLowerCase();
  const type = TYPES[extension];
  if (!type || !target.startsWith(root + path.sep)) return new Response(null, { status: 404 });

  try {
    const versioned = new URL(request.url).searchParams.has("v");
    const allowMinify =
      Boolean(options?.allowMinify) &&
      (extension === ".css" || extension === ".js" || extension === ".mjs") &&
      !/\.min\.[a-z]+$/i.test(target);
    const shouldMinify = allowMinify && (await getPerformanceSettings()).minify_assets;
    const cacheKey = `${target}:${shouldMinify ? "m" : "r"}`;
    const now = Date.now();
    const hit = assetCache.get(cacheKey);

    let entry = hit;
    if (!entry || now - entry.checkedAt >= STAT_TTL_MS) {
      const stat = await fs.stat(/* turbopackIgnore: true */ target);
      if (!stat.isFile()) return new Response(null, { status: 404 });
      const mtimeMs = Math.floor(stat.mtimeMs);
      if (entry && entry.mtimeMs === mtimeMs) {
        entry.checkedAt = now;
      } else {
        const useMinified = shouldMinify && stat.size <= 512 * 1024;
        const etag = `"${stat.size.toString(36)}-${mtimeMs.toString(36)}${useMinified ? "-m" : ""}"`;
        let body: Uint8Array;
        if (useMinified) {
          const code = await minify(
            await fs.readFile(/* turbopackIgnore: true */ target, "utf8"),
            extension === ".css" ? "css" : "js",
          );
          body = new Uint8Array(Buffer.from(code, "utf8"));
        } else {
          body = new Uint8Array(await fs.readFile(/* turbopackIgnore: true */ target));
        }
        entry = { checkedAt: now, mtimeMs, etag, body };
        if (body.byteLength <= 2 * 1024 * 1024) {
          assetCache.set(cacheKey, entry);
        }
      }
    }

    const headers = {
      "Content-Type": type,
      ETag: entry.etag,
      "Cache-Control": versioned
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600, must-revalidate",
      "CDN-Cache-Control": versioned
        ? "public, max-age=31536000, immutable"
        : "public, max-age=86400, stale-while-revalidate=604800",
      "X-Content-Type-Options": "nosniff",
      ...(type.startsWith("font/") ? { "Access-Control-Allow-Origin": "*" } : {}),
    };

    if (request.headers.get("if-none-match") === entry.etag) {
      return new Response(null, { status: 304, headers });
    }
    return new Response(new Uint8Array(entry.body), {
      headers: { ...headers, "Content-Length": String(entry.body.byteLength) },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
