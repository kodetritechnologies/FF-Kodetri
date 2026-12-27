import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { hashToken, newToken } from "@/lib/auth/tokens";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { effectivePrimaryDomain, isLocalHost, platformDomainFor, websiteOrigin } from "@/lib/platform/hosts";
import { Admin } from "@/models/Admin";
import { PlatformSession, type PlatformSessionKind } from "@/models/PlatformSession";
import { SsoToken } from "@/models/SsoToken";
import { SuperAdmin } from "@/models/SuperAdmin";
import { Website } from "@/models/Website";

export const SUPER_ADMIN_COOKIE = "super_admin_session";

const DAY_MS = 24 * 60 * 60 * 1000;
const REMEMBER_DAYS = 30;
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export interface CurrentSuperAdmin {
  id: string;
  name: string;
  email: string;
  isPrimary: boolean;
}

const cookieNameFor = (kind: PlatformSessionKind) =>
  kind === "super_admin" ? SUPER_ADMIN_COOKIE : SUPER_ADMIN_COOKIE;

export async function createPlatformSession(
  kind: PlatformSessionKind,
  userId: string,
  meta: { ip: string; userAgent: string },
  remember: boolean,
): Promise<void> {
  await connectDb();
  const token = newToken();
  const lifetimeMs = (remember ? REMEMBER_DAYS : 1) * DAY_MS;

  await new PlatformSession({
    kind,
    user_id: userId,
    token_hash: hashToken(token),
    ip: meta.ip,
    user_agent: meta.userAgent,
    expires_at: new Date(Date.now() + lifetimeMs),
  }).save();

  const store = await cookies();
  store.set(cookieNameFor(kind), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: getEnv().APP_URL.startsWith("https://"),
    path: "/",
    ...(remember ? { maxAge: REMEMBER_DAYS * 24 * 60 * 60 } : {}),
  });
}

export async function destroyPlatformSession(kind: PlatformSessionKind): Promise<void> {
  const store = await cookies();
  const cookieName = cookieNameFor(kind);
  const token = store.get(cookieName)?.value;
  store.delete(cookieName);
  if (!token) return;
  await connectDb();
  await PlatformSession.deleteOne({ kind, token_hash: hashToken(token) });
}

export const getCurrentSuperAdmin = cache(async (): Promise<CurrentSuperAdmin | null> => {
  const store = await cookies();
  const token = store.get(SUPER_ADMIN_COOKIE)?.value;
  if (!token) return null;

  await connectDb();
  const session = await PlatformSession.findOne({
    kind: "super_admin",
    token_hash: hashToken(token),
  }).lean();
  if (!session || session.expires_at.getTime() <= Date.now()) return null;

  const user = await SuperAdmin.findById(session.user_id).lean();
  if (!user || user.status !== "active") return null;

  if (Date.now() - new Date(session.last_used_at).getTime() > TOUCH_INTERVAL_MS) {
    PlatformSession.updateOne({ _id: session._id }, { $set: { last_used_at: new Date() } }).catch(() => {});
  }

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    isPrimary: Boolean(user.is_primary),
  };
});

export async function requireSuperAdmin(): Promise<CurrentSuperAdmin> {
  const user = await getCurrentSuperAdmin();
  if (!user) redirect("/super-admin/login");
  return user;
}

/** Creates a 60-second single-use SSO URL to open a website's CoreUI /admin panel directly. */
export async function createWebsiteSsoUrl(input: {
  websiteId: string;
  actorType: "super_admin" | "admin";
  adminId?: string;
  impersonatedBy?: string;
  requestHost?: string | null;
}): Promise<string> {
  await connectDb();
  const site = await Website.findById(input.websiteId).lean();
  if (!site) throw new Error("Website not found.");
  if (site.status === "suspended") {
    throw new Error("This website is suspended.");
  }

  let targetAdminId: string | null = null;
  if (input.adminId) {
    if (!/^[0-9a-f]{24}$/.test(input.adminId)) {
      throw new Error("Invalid admin account.");
    }
    const targetAdmin = await Admin.findOne({
      _id: input.adminId,
      website_id: site._id,
      status: "active",
      deleted_at: null,
    })
      .select("_id")
      .setOptions({ skipWebsiteScope: true })
      .lean();
    if (!targetAdmin) {
      throw new Error("Target admin account is inactive or missing.");
    }
    targetAdminId = String(targetAdmin._id);
  } else {
    const primaryAdmin =
      (site.admin_id
        ? await Admin.findOne({ _id: site.admin_id, deleted_at: null })
            .select("_id status")
            .setOptions({ skipWebsiteScope: true })
            .lean()
        : null) ??
      (await Admin.findOne({ website_id: site._id, is_primary: true, deleted_at: null })
        .select("_id status")
        .setOptions({ skipWebsiteScope: true })
        .lean()) ??
      (await Admin.findOne({ website_id: site._id, status: "active", deleted_at: null })
        .select("_id status")
        .setOptions({ skipWebsiteScope: true })
        .lean());
    if (!primaryAdmin || primaryAdmin.status !== "active") {
      throw new Error("This website has no active admin account.");
    }
    targetAdminId = String(primaryAdmin._id);
  }

  const raw = newToken();
  await new SsoToken({
    token_hash: hashToken(raw),
    website_id: site._id,
    admin_id: targetAdminId,
    actor_type: input.actorType,
    impersonated_by: input.impersonatedBy ?? "",
    expires_at: new Date(Date.now() + 60_000),
  }).save();

  let reqHost: string | null = input.requestHost ?? null;
  if (!reqHost) {
    try {
      const hdrs = await headers();
      reqHost = hdrs.get("x-platform-host") || hdrs.get("x-forwarded-host") || hdrs.get("host");
    } catch {}
  }

  const targetDomain =
    reqHost && isLocalHost(reqHost)
      ? platformDomainFor(site.slug, reqHost)
      : effectivePrimaryDomain(site.slug, site.primary_domain, reqHost);
  const origin = websiteOrigin(targetDomain, reqHost);
  return `${origin}/admin/sso?token=${encodeURIComponent(raw)}`;
}
