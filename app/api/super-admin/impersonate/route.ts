import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import { createWebsiteSsoUrl, getCurrentSuperAdmin } from "@/lib/platform/auth";
import { normalizeHost, platformOrigin } from "@/lib/platform/hosts";
import { Website } from "@/models/Website";

const OBJECT_ID_RE = /^[0-9a-f]{24}$/;

/**
 * POST /api/super-admin/impersonate
 * Generates a 60-second single-use SSO handoff token and redirects (`303`) into the target
 * website's CoreUI `/admin` panel (works directly with `<form target="_blank">`).
 */
export async function POST(request: Request) {
  const reqHost =
    request.headers.get("x-platform-host") ||
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host");
  const superAdmin = await getCurrentSuperAdmin();
  if (!superAdmin) {
    return NextResponse.redirect(new URL("/super-admin/login", platformOrigin(reqHost)), 303);
  }
  const expectedHost = normalizeHost(reqHost);
  const sourceHeader = request.headers.get("origin") || request.headers.get("referer");
  if (sourceHeader) {
    try {
      const sourceHost = normalizeHost(new URL(sourceHeader).host);
      if (!sourceHost || !expectedHost || sourceHost !== expectedHost) {
        return NextResponse.json({ error: "Cross-origin impersonation is forbidden." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
    }
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form payload." }, { status: 400 });
  }

  let websiteId = String(formData.get("websiteId") ?? "").trim();
  const adminId = String(formData.get("adminId") ?? "").trim();

  await connectDb();

  if (!websiteId && OBJECT_ID_RE.test(adminId)) {
    const firstActive = await Website.findOne({
      admin_id: adminId,
      status: { $ne: "suspended" },
    })
      .sort({ is_default: -1, created_at: 1 })
      .select("_id")
      .lean();
    if (firstActive) websiteId = String(firstActive._id);
  }

  if (!OBJECT_ID_RE.test(websiteId)) {
    return NextResponse.json({ error: "No active website selected to impersonate." }, { status: 400 });
  }

  try {
    const ssoUrl = await createWebsiteSsoUrl({
      websiteId,
      actorType: "super_admin",
      adminId: OBJECT_ID_RE.test(adminId) ? adminId : undefined,
      impersonatedBy: superAdmin.email,
      requestHost: reqHost,
    });
    return NextResponse.redirect(ssoUrl, 303);
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Could not start impersonation session." },
      { status: 400 },
    );
  }
}
