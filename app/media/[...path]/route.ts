import fs from "fs/promises";
import path from "path";
import { LRUCache } from "lru-cache";
import { resolveUploadFile } from "@/lib/files";
import { FORMAT_TYPES, resizedImage, type ImageFormat } from "@/lib/media/image-cache";
import { IMAGE_WIDTHS } from "@/lib/media/responsive";
import { getPerformanceSettings } from "@/lib/performance";

/** Types that open in the browser. Everything else is sent as a download. */
const INLINE: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
};

const DOWNLOAD: Record<string, string> = {
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

const RESIZABLE = new Set([".webp", ".avif", ".jpg", ".jpeg", ".png"]);
const gMediaCache = globalThis as typeof globalThis & {
  __mediaRouteBytesCache?: LRUCache<string, { contentType: string; bytes: Uint8Array }>;
};
const mediaBytesCache = (gMediaCache.__mediaRouteBytesCache ??= new LRUCache({
  maxSize: 32 * 1024 * 1024,
  sizeCalculation: (item) => Math.max(256, item.bytes.byteLength),
  ttl: 300_000,
}));

/**
 * Serves uploaded files for the active website: only known types, never anything outside its upload folder.
 */
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  if (parts.length > 6 || parts.some((part) => !/^[\w.\-]+$/.test(part) || part.startsWith("."))) {
    return new Response(null, { status: 404 });
  }

  const relativePath = parts.join("/");
  const extension = path.extname(relativePath).toLowerCase();
  const type = INLINE[extension] ?? DOWNLOAD[extension];
  if (!type) return new Response(null, { status: 404 });

  const target = await resolveUploadFile(relativePath);
  if (!target) return new Response(null, { status: 404 });

  const search = new URL(request.url).searchParams;
  const width = search.get("w");
  const forced = search.get("fm");
  const accept = request.headers.get("accept") ?? "";
  if (width !== null) {
    if (!RESIZABLE.has(extension) || !(IMAGE_WIDTHS as readonly number[]).includes(Number(width))) return new Response(null, { status: 404 });
    if (forced !== null && !["jpeg", "png", "webp", "avif"].includes(forced)) return new Response(null, { status: 404 });
    const settings = await getPerformanceSettings();
    if (settings.resize_images || forced) {
      const format: ImageFormat = forced ? (forced as ImageFormat) : settings.avif && accept.includes("image/avif") ? "avif" : accept.includes("image/webp") || extension === ".webp" ? "webp" : extension === ".png" ? "png" : "jpeg";
      const resizedKey = `${target}:w${width}:${format}:${settings.quality}`;
      const hitResized = mediaBytesCache.get(resizedKey);
      if (hitResized) {
        return new Response(new Uint8Array(hitResized.bytes), {
          headers: {
            "Content-Type": hitResized.contentType,
            "Content-Length": String(hitResized.bytes.byteLength),
            "Cache-Control": "public, max-age=31536000, immutable",
            "CDN-Cache-Control": "public, max-age=31536000, immutable",
            Vary: "Accept",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }
      try {
        const file = await resizedImage(relativePath, target, Number(width), format, settings.quality);
        const bytes = new Uint8Array(await fs.readFile(file));
        if (bytes.byteLength <= 2 * 1024 * 1024) {
          mediaBytesCache.set(resizedKey, { contentType: FORMAT_TYPES[format], bytes });
        }
        return new Response(new Uint8Array(bytes), {
          headers: {
            "Content-Type": FORMAT_TYPES[format],
            "Content-Length": String(bytes.byteLength),
            "Cache-Control": "public, max-age=31536000, immutable",
            "CDN-Cache-Control": "public, max-age=31536000, immutable",
            Vary: "Accept",
            "X-Content-Type-Options": "nosniff",
          },
        });
      } catch {}
    }
  }

  try {
    const rawKey = `${target}:raw`;
    let cachedRaw = mediaBytesCache.get(rawKey);
    if (!cachedRaw) {
      const bytes = new Uint8Array(await fs.readFile(target));
      cachedRaw = { contentType: type, bytes };
      if (bytes.byteLength <= 2 * 1024 * 1024) {
        mediaBytesCache.set(rawKey, cachedRaw);
      }
    }
    return new Response(new Uint8Array(cachedRaw.bytes), {
      headers: {
        "Content-Type": cachedRaw.contentType,
        "Content-Length": String(cachedRaw.bytes.byteLength),
        "Cache-Control": width !== null ? "public, max-age=3600" : "public, max-age=31536000, immutable",
        "CDN-Cache-Control": width !== null ? "public, max-age=3600" : "public, max-age=31536000, immutable",
        ...(width !== null ? { Vary: "Accept" } : {}),
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        ...(DOWNLOAD[extension] ? { "Content-Disposition": `attachment; filename="${parts[parts.length - 1]}"` } : {}),
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
