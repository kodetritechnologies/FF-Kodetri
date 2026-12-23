import { getCurrentAdmin } from "@/lib/auth/current";
import { resolveActiveTheme } from "@/lib/theme/loader";
import { scopedThemeCss } from "@/lib/theme/scoped-css";

/** The active theme's styles limited to the visual editor's canvas. Only for signed-in admins. */
export async function GET() {
  const admin = await getCurrentAdmin();
  const theme = await resolveActiveTheme();
  if (!admin || !theme)
    return new Response("", {
      status: admin ? 200 : 401,
      headers: { "Content-Type": "text/css; charset=utf-8" },
    });
  return new Response(await scopedThemeCss(theme), {
    headers: { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "private, no-cache" },
  });
}
