import "server-only";
import fs from "fs/promises";
import path from "path";
import { minify } from "@/lib/assets/minify";
import { getPerformanceSettings } from "@/lib/performance";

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

/** Serves files from a theme's `assets/` folder safely with MIME, path-traversal, and ETag checks. */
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
    const stat = await fs.stat(/* turbopackIgnore: true */ target);
    if (!stat.isFile()) return new Response(null, { status: 404 });

    const shouldMinify =
      Boolean(options?.allowMinify) &&
      stat.size <= 512 * 1024 &&
      (extension === ".css" || extension === ".js" || extension === ".mjs") &&
      !/\.min\.[a-z]+$/i.test(target) &&
      (await getPerformanceSettings()).minify_assets;

    const etag = `"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}${shouldMinify ? "-m" : ""}"`;
    const versioned = new URL(request.url).searchParams.has("v");
    const headers = {
      "Content-Type": type,
      ETag: etag,
      "Cache-Control": versioned
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600, must-revalidate",
      "CDN-Cache-Control": versioned
        ? "public, max-age=31536000, immutable"
        : "public, max-age=86400, stale-while-revalidate=604800",
      "X-Content-Type-Options": "nosniff",
      ...(type.startsWith("font/") ? { "Access-Control-Allow-Origin": "*" } : {}),
    };

    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers });
    }
    if (shouldMinify) {
      const code = await minify(await fs.readFile(/* turbopackIgnore: true */ target, "utf8"), extension === ".css" ? "css" : "js");
      return new Response(code, { headers: { ...headers, "Content-Length": String(Buffer.byteLength(code)) } });
    }
    const data = await fs.readFile(/* turbopackIgnore: true */ target);
    return new Response(new Uint8Array(data), {
      headers: { ...headers, "Content-Length": String(data.length) },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
