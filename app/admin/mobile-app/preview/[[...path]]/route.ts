import { promises as fs } from "fs";
import path from "path";
import { getCurrentAdmin } from "@/lib/auth/current";
import { appConfig, ensureApiKey } from "@/lib/mobile-app/builder";
import { getMobileSettings } from "@/lib/mobile-app/settings";
import { resolveMobileDataDir } from "@/lib/mobile-app/toolchain";
import { can } from "@/lib/permissions";
import { getWebsiteBaseUrl } from "@/lib/tenant/context";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".css": "text/css",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff2": "font/woff2",
  ".frag": "text/plain",
  ".bin": "application/octet-stream",
  ".symbols": "text/plain",
};

/**
 * The web build of the app, for the screen editor's phone preview. Admins only. index.html gets
 * the app's settings (API address and key, colours) written in, so the preview reads live data.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "MobileApp", "view")) return new Response("Not allowed", { status: 403 });
  const parts = (await params).path ?? [];
  const root = await resolveMobileDataDir("web");
  const file = path.resolve(root, ...(parts.length ? parts : ["index.html"]));
  if (!file.startsWith(root + path.sep)) return new Response("Not found", { status: 404 });
  const body = await fs.readFile(file).catch(() => null);
  if (!body) return new Response("Not found", { status: 404 });
  const type = TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  if (path.basename(file) === "index.html") {
    const settings = await getMobileSettings();
    const key = await ensureApiKey(settings, { id: admin.id, name: admin.name });
    const base = await getWebsiteBaseUrl();
    const config = JSON.stringify({ ...appConfig(settings, key, settings.version_name, base), preview: true }).replace(/</g, "\\u003c");
    const html = body.toString("utf8").replace("<head>", `<head>\n<script>window.APP_CONFIG = ${config};</script>`);
    return new Response(html, { headers: { "Content-Type": type, "Cache-Control": "no-store", "X-Frame-Options": "SAMEORIGIN" } });
  }
  return new Response(new Uint8Array(body), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=300" } });
}
