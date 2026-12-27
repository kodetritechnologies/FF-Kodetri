import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { getCurrentAdmin } from "@/lib/auth/current";
import { destroyCurrentSession } from "@/lib/auth/session";
import { getRequestMeta } from "@/lib/http/request-meta";
import { normalizeHost, platformOrigin, websiteOrigin } from "@/lib/platform/hosts";
import { resolveWebsiteContext, runWithWebsite } from "@/lib/tenant/context";

/**
 * POST /api/admin/exit-impersonation
 * Ends the active Super Admin impersonation session on this website's /admin panel
 * and redirects cleanly back to the Super Admin portal.
 */
export async function POST(request: Request) {
  const reqHost =
    request.headers.get("x-site-host") ||
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host");
  const expectedHost = normalizeHost(reqHost);
  const sourceHeader = request.headers.get("origin") || request.headers.get("referer");
  if (sourceHeader) {
    try {
      const sourceHost = normalizeHost(new URL(sourceHeader).host);
      if (!sourceHost || !expectedHost || sourceHost !== expectedHost) {
        return NextResponse.json({ error: "Cross-origin request is forbidden." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
    }
  }

  const admin = await getCurrentAdmin();
  const ctx = await resolveWebsiteContext();
  const siteBase =
    ctx?.url ||
    (expectedHost ? websiteOrigin(expectedHost, reqHost) : new URL(request.url).origin);

  if (admin && !admin.isImpersonated) {
    return NextResponse.redirect(new URL("/admin", siteBase), 303);
  }

  if (admin?.isImpersonated) {
    if (ctx) {
      const meta = await getRequestMeta();
      await runWithWebsite(ctx, () =>
        logActivity({
          module: "Auth",
          action: "impersonation_ended",
          actorId: admin.id,
          actorName: admin.name || admin.email,
          summary: admin.impersonatedBy
            ? `Returned to Super Admin (${admin.impersonatedBy})`
            : "Returned to Super Admin",
          ip: meta.ip,
        }).catch(() => {}),
      );
    }
    await destroyCurrentSession();
  }

  return NextResponse.redirect(new URL("/super-admin", platformOrigin(reqHost)), 303);
}
