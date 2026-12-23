import { NextResponse } from "next/server";
import { readAgent, isBot, trafficSource } from "@/lib/analytics/ua";
import { connectDb } from "@/lib/db";
import { countryFromIp } from "@/lib/geoip";
import { getClientIp } from "@/lib/http/request";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getSiteUrl } from "@/lib/site";
import { PageView } from "@/models/PageView";
import { currentCustomer } from "@/lib/store/customer-auth";

const ID = /^[a-z0-9_-]{8,40}$/i;
const MAX_DURATION = 30 * 60;
const none = () => new NextResponse(null, { status: 204 });

/**
 * The visitor's country: from the network (Cloudflare, Vercel and similar), else the GEOIP_DB
 * country database, else the browser's language region.
 */
function countryOf(request: Request): string {
  for (const header of ["cf-ipcountry", "x-vercel-ip-country", "x-country-code", "cloudfront-viewer-country"]) {
    const value = (request.headers.get(header) ?? "").toUpperCase();
    if (/^[A-Z]{2}$/.test(value) && value !== "XX" && value !== "T1") return value;
  }
  const fromIp = countryFromIp(getClientIp(request.headers));
  if (fromIp) return fromIp;
  const region = (request.headers.get("accept-language") ?? "").match(/^[a-z]{2,3}-([A-Z]{2})\b/i)?.[1];
  return region ? region.toUpperCase() : "";
}

/**
 * The website's visit counter (public/site/track.js). Three kinds of message:
 *   view  a page was opened: stored with the visitor's random id, page, source, device, country
 *   ping  the page is still open (every 30 s): keeps it "live" and counts the time spent
 *   leave the page was closed or left
 * Bots, admins previewing the site and "Do Not Track" browsers are not counted. No IP is kept.
 */
export async function POST(request: Request) {
  const ua = request.headers.get("user-agent") ?? "";
  if (isBot(ua) || request.headers.get("cookie")?.includes("admin_session=")) return none();
  const limit = await checkRateLimit({ scope: "track", identifier: getClientIp(request.headers), max: 240, windowMs: 60 * 1000 }).catch(() => ({ allowed: true }));
  if (!limit.allowed) return none();

  let body: Record<string, unknown>;
  try {
    body = JSON.parse((await request.text()).slice(0, 4000)) as Record<string, unknown>;
  } catch {
    return none();
  }
  if (typeof body !== "object" || body === null) return none();
  await connectDb();

  if (body.t === "ping" || body.t === "leave") {
    const id = String(body.id ?? "");
    if (!/^[0-9a-f]{24}$/.test(id)) return none();
    const view = await PageView.findById(id).select("created_at left").lean();
    if (!view || view.left) return none();
    const now = new Date();
    const seconds = Math.min(MAX_DURATION, Math.round((now.getTime() - new Date(view.created_at).getTime()) / 1000));
    await PageView.updateOne({ _id: id }, { $set: { last_seen: now, duration: seconds, ...(body.t === "leave" ? { left: true } : {}) } });
    return none();
  }

  if (body.t !== "view") return none();
  const visitor = String(body.v ?? "");
  const session = String(body.s ?? "");
  if (!ID.test(visitor) || !ID.test(session)) return none();
  const base = await getSiteUrl();
  let url: URL;
  try {
    url = new URL(String(body.u ?? ""), base);
  } catch {
    return none();
  }
  const path = url.pathname.slice(0, 500);
  if (path.startsWith("/admin") || path.startsWith("/api") || path.startsWith("/install")) return none();
  const ownHost = new URL(base).hostname;
  let referrer = "";
  try {
    referrer = body.r ? new URL(String(body.r)).hostname.replace(/^www\./, "").slice(0, 200) : "";
  } catch {
    referrer = "";
  }
  if (referrer === ownHost.replace(/^www\./, "")) referrer = "";
  // The same page again within 5 seconds (a reload) counts once: the page carries on with that view.
  const recent = await PageView.findOneAndUpdate(
    { visitor, path, created_at: { $gte: new Date(Date.now() - 5000) } },
    { $set: { left: false, last_seen: new Date() } },
    { sort: { created_at: -1 }, projection: { _id: 1 } },
  ).lean();
  if (recent) return NextResponse.json({ id: String(recent._id) });

  const agent = readAgent(ua);
  const entry = body.e === true;
  // A signed-in customer's views are kept with them (Customers → Viewed Pages).
  const customer = request.headers.get("cookie")?.includes("customer_session=") ? await currentCustomer().catch(() => null) : null;
  const view = await new PageView({
    visitor,
    customer: customer?.id ?? null,
    session,
    entry,
    path,
    title: String(body.ti ?? "").replace(/\s+/g, " ").trim().slice(0, 300),
    referrer,
    source: entry ? trafficSource(url.searchParams, referrer, ownHost.replace(/^www\./, "")) : "internal",
    utm_medium: (url.searchParams.get("utm_medium") ?? "").slice(0, 60),
    utm_campaign: (url.searchParams.get("utm_campaign") ?? "").slice(0, 100),
    country: countryOf(request),
    device: agent.device,
    browser: agent.browser,
    browser_version: agent.browserVersion,
    os: agent.os,
  }).save();
  return NextResponse.json({ id: String(view._id) });
}
