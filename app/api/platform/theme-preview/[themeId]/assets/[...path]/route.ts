import { serveThemeAssetResponse } from "@/lib/theme/assets-response";
import { catalogThemes } from "@/lib/theme/loader";

/**
 * Serves static CSS/JS/images/fonts for any theme in the registration catalog
 * so `/admin/register` can display live visual theme previews before a site exists.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ themeId: string; path: string[] }> },
) {
  const { themeId, path: parts } = await params;
  const entry = catalogThemes().find((item) => item.id === themeId);
  if (!entry) return new Response(null, { status: 404 });
  return serveThemeAssetResponse(request, entry.dir, parts, { allowMinify: false });
}
