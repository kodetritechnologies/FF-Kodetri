import { serveThemeAssetResponse } from "@/lib/theme/assets-response";
import { resolveActiveTheme } from "@/lib/theme/loader";

/** Serves files from the active theme's assets/ folder: only known types, never anything outside it. */
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  const theme = await resolveActiveTheme();
  if (!theme) return new Response(null, { status: 404 });
  return serveThemeAssetResponse(request, theme.dir, parts, { allowMinify: true });
}
