import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isInstalled } from "@/lib/install/state";
import { isIpBlocked } from "@/lib/blocked-ips";
import { findRedirect } from "@/lib/redirect-rules";
import { clientIpFrom } from "@/lib/http/client-ip";
import { noteRequest, requestKind, type SpoolEntry } from "@/lib/request-log/spool";
import { isPlatformHost, normalizeHost } from "@/lib/platform/hosts";
import { lookupHostInMap } from "@/lib/platform/host-map-file";

const BLOCKED_PATH =
  /(^|\/)\.(env|git|svn|hg|htaccess|htpasswd|DS_Store)|\.(php\d?|phtml|asp|aspx|jsp|cgi|sql|bak|ini|sh)$|(^|\/)(wp-admin|wp-login|wp-content|wp-includes|phpmyadmin|cgi-bin)(\/|$)/i;

const PUBLIC_SITE_ADMIN_PATHS = [
  "/admin/login",
  "/admin/register",
  "/admin/login/code",
  "/admin/login/code/verify",
  "/admin/login/verify",
  "/admin/forgot-password",
  "/admin/reset-password",
  "/admin/accept-invite",
  "/admin/sso",
];

const PUBLIC_SUPER_ADMIN_PATHS = [
  "/super-admin/login",
  "/super-admin/login/verify",
  "/super-admin/forgot-password",
  "/super-admin/reset-password",
];

export const SUPER_ADMIN_COOKIE = "super_admin_session";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const rawHost = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const host = normalizeHost(rawHost);

  if (BLOCKED_PATH.test(pathname)) {
    return new NextResponse(null, { status: 404 });
  }

  const onInstallRoute = pathname === "/install" || pathname.startsWith("/install/");
  if (!isInstalled()) {
    if (onInstallRoute || pathname === "/api/health") return NextResponse.next();
    return NextResponse.redirect(new URL("/install", request.url));
  }
  if (onInstallRoute && pathname !== "/install") {
    return new NextResponse(null, { status: 404 });
  }

  if (!host) {
    return new NextResponse("Bad host", { status: 400 });
  }

  if (
    pathname === "/platform-home" ||
    pathname.startsWith("/platform-home/") ||
    pathname === "/uploads" ||
    pathname.startsWith("/uploads/")
  ) {
    return new NextResponse(null, { status: 404 });
  }

  const reqHeaders = new Headers(request.headers);
  reqHeaders.set("x-platform-host", rawHost || host);
  reqHeaders.set("x-site-host", rawHost || host);
  reqHeaders.set("x-site-path", pathname);

  // ── 1. Platform Host: Super Admin (/super-admin) + Default Website (/ and /admin) ──
  if (isPlatformHost(host)) {
    if (pathname === "/super-admin" || pathname.startsWith("/super-admin/")) {
      const isPublic = PUBLIC_SUPER_ADMIN_PATHS.some((path) => pathname === path);
      if (!isPublic && !request.cookies.has(SUPER_ADMIN_COOKIE)) {
        const login = new URL("/super-admin/login", request.url);
        if (pathname !== "/super-admin") login.searchParams.set("next", pathname);
        return NextResponse.redirect(login);
      }
      reqHeaders.set("x-platform-area", "super-admin");
      return NextResponse.next({ request: { headers: reqHeaders } });
    }

    if (pathname.startsWith("/api/super-admin/")) {
      reqHeaders.set("x-platform-area", "super-admin");
      return NextResponse.next({ request: { headers: reqHeaders } });
    }

    if (pathname === "/install") {
      reqHeaders.set("x-platform-area", "install");
      return NextResponse.next({ request: { headers: reqHeaders } });
    }
  } else {
    // ── 2. Website Host: block platform portal & install routes ──────────────────────────
    if (
      pathname === "/super-admin" ||
      pathname.startsWith("/super-admin/") ||
      onInstallRoute ||
      pathname.startsWith("/api/super-admin/")
    ) {
      return new NextResponse(null, { status: 404 });
    }
  }

  // ── 3. Website Routes (on website host OR default website on platform host, incl. /admin) ──
  const ip = clientIpFrom(request.headers);
  const mapped = lookupHostInMap(rawHost, { allowDefault: true });
  const websiteId = mapped?.websiteId ?? null;

  const note = (status: number | null, kind: SpoolEntry["kind"] = requestKind(pathname)) => {
    if (!isInstalled()) return;
    noteRequest({
      websiteId: websiteId ?? undefined,
      host,
      ip: ip ?? "",
      method: request.method,
      path: pathname + request.nextUrl.search,
      kind,
      status,
      ua: request.headers.get("user-agent") ?? "",
      referrer: request.headers.get("referer") ?? "",
      country: (request.headers.get("cf-ipcountry") ?? request.headers.get("x-vercel-ip-country") ?? "")
        .toUpperCase()
        .slice(0, 2),
      signedIn: request.cookies.has("admin_session")
        ? "admin"
        : request.cookies.has("customer_session")
          ? "customer"
          : "",
    });
  };

  if (websiteId && isIpBlocked(ip, websiteId)) {
    note(403, "blocked");
    return new NextResponse("Access denied.", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  if (mapped && (mapped.status === "suspended" || !mapped.adminActive)) {
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      if (pathname !== "/admin/login") {
        note(307);
        return NextResponse.redirect(new URL("/admin/login?suspended=1", request.url));
      }
    } else if (
      !pathname.startsWith("/vendor/") &&
      !pathname.startsWith("/site/") &&
      pathname !== "/api/health" &&
      pathname !== "/api/site/icon"
    ) {
      note(503);
      return new NextResponse(
        '<!doctype html><html><body style="font-family:system-ui,sans-serif;max-width:520px;margin:6rem auto;padding:2rem;text-align:center"><h1>Website unavailable</h1><p style="color:#64748b">This website is currently unavailable. Please check back later.</p></body></html>',
        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
      );
    }
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const isPublic = PUBLIC_SITE_ADMIN_PATHS.some((path) => pathname === path);
    if (!isPublic && !request.cookies.has("admin_session")) {
      const login = new URL("/admin/login", request.url);
      if (pathname !== "/admin") login.searchParams.set("next", pathname);
      note(307);
      return NextResponse.redirect(login);
    }
  }

  if (websiteId && (request.method === "GET" || request.method === "HEAD")) {
    const rule = findRedirect(pathname, websiteId);
    if (rule) {
      const target = new URL(rule.redirect_url, request.url);
      if (!target.search && request.nextUrl.search) target.search = request.nextUrl.search;
      if (target.href !== request.nextUrl.href) {
        note(rule.redirect_type === "302" ? 302 : 301);
        return NextResponse.redirect(target, rule.redirect_type === "302" ? 302 : 301);
      }
    }
  }

  note(null);
  return NextResponse.next({ request: { headers: reqHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
