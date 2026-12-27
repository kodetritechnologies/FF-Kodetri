import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { createSession } from "@/lib/auth/session";
import { hashToken } from "@/lib/auth/tokens";
import { connectDb } from "@/lib/db";
import { getRequestMeta } from "@/lib/http/request-meta";
import { normalizeHost, websiteOrigin } from "@/lib/platform/hosts";
import { resolveWebsiteContext, runWithWebsite } from "@/lib/tenant/context";
import { Admin } from "@/models/Admin";
import { LoginLog } from "@/models/LoginLog";
import { SsoToken } from "@/models/SsoToken";

function redirectOrigin(request: Request, fallbackUrl?: string | null): string {
  if (fallbackUrl) return fallbackUrl;
  const host =
    request.headers.get("x-site-host") ||
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host");
  const clean = normalizeHost(host);
  if (clean) return websiteOrigin(clean, host);
  return new URL(request.url).origin;
}

/**
 * Single-use SSO handoff from Super Admin (`/admin/sso?token=...`)
 * into this website's CoreUI `/admin` panel.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawToken = url.searchParams.get("token") ?? "";
  if (!rawToken || rawToken.length < 20) {
    return NextResponse.redirect(new URL("/admin/login", redirectOrigin(request)));
  }

  const ctx = await resolveWebsiteContext();
  const baseOrigin = redirectOrigin(request, ctx?.url);
  if (!ctx || ctx.status === "suspended" || !ctx.adminActive) {
    return NextResponse.redirect(new URL("/admin/login?suspended=1", baseOrigin));
  }

  await connectDb();
  const sso = await SsoToken.findOneAndDelete({
    token_hash: hashToken(rawToken),
    website_id: ctx.websiteId,
    expires_at: { $gt: new Date() },
  }).lean();
  if (!sso) {
    return NextResponse.redirect(new URL("/admin/login", baseOrigin));
  }

  return runWithWebsite(ctx, async () => {
    const admin =
      (sso.admin_id
        ? await Admin.findOne({ _id: sso.admin_id, status: "active" }).lean()
        : null) ??
      (await Admin.findOne({ status: "active" }).sort({ is_primary: -1, created_at: 1 }).lean());
    if (!admin) {
      return NextResponse.redirect(new URL("/admin/login", baseOrigin), 303);
    }

    const meta = await getRequestMeta();
    await Admin.updateOne(
      { _id: admin._id },
      { $set: { login_attempts: 0, locked_until: null, last_login_at: new Date() } },
    );
    await createSession(
      String(admin._id),
      {
        ...meta,
        isImpersonated: sso.actor_type === "super_admin",
        impersonatedBy: sso.impersonated_by ?? "",
      },
      false,
    );
    await new LoginLog({
      admin: admin._id,
      email: admin.email,
      success: true,
      reason: sso.actor_type === "super_admin" ? "super_admin_sso" : "admin_sso",
      ip: meta.ip,
      user_agent: meta.userAgent,
    }).save();

    if (sso.actor_type === "super_admin") {
      await logActivity({
        module: "Auth",
        action: "impersonated",
        actorId: String(admin._id),
        actorName: `${admin.first_name} ${admin.last_name}`.trim() || admin.email,
        summary: sso.impersonated_by
          ? `Signed in via Super Admin impersonation (${sso.impersonated_by})`
          : "Signed in via Super Admin impersonation",
        ip: meta.ip,
      });
    }

    return NextResponse.redirect(new URL("/admin", baseOrigin), 303);
  });
}
