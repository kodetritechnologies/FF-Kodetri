import { resolveSiteIconResponse, type IconScope } from "@/lib/site/favicon";

export const dynamic = "force-dynamic";

function inferScopeFromRequest(request: Request): IconScope {
  const referer = request.headers.get("referer");
  if (!referer) return "site";
  try {
    const pathname = new URL(referer).pathname;
    if (pathname === "/super-admin" || pathname.startsWith("/super-admin/")) return "platform";
    if (pathname === "/admin/register") return "platform";
    if (pathname === "/admin" || pathname.startsWith("/admin/")) return "admin";
  } catch {
    return "site";
  }
  return "site";
}

/** Handles fallback direct requests to `/favicon.ico` without returning a Next.js icon. */
export async function GET(request: Request) {
  return resolveSiteIconResponse(inferScopeFromRequest(request), { versioned: false });
}
