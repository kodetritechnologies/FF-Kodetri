import { headers } from "next/headers";
import { after } from "next/server";
import { isBot } from "@/lib/analytics/ua";
import { connectDb } from "@/lib/db";
import { resolveWebsiteContext, runWithWebsite } from "@/lib/tenant/context";
import { resolveActiveTheme } from "@/lib/theme/loader";
import { NotFoundHit } from "@/models/NotFoundHit";

/** Counts the address for SEO → 404 Monitor (files like .map or favicons are left out). */
async function recordNotFound() {
  const ctx = await resolveWebsiteContext();
  if (!ctx) return;
  const list = await headers();
  const path = (list.get("x-site-path") ?? "").slice(0, 500);
  if (!path.startsWith("/") || /\.(map|ico|png|jpe?g|gif|svg|webp|css|js|txt|xml|json|woff2?)$/i.test(path)) return;
  const bot = isBot(list.get("user-agent") ?? "");
  const referrer = (list.get("referer") ?? "").slice(0, 500);
  after(async () => {
    try {
      await runWithWebsite(ctx, async () => {
        await connectDb();
        await NotFoundHit.updateOne(
          { path },
          { $inc: bot ? { bot_hits: 1 } : { hits: 1 }, $set: { last_seen: new Date(), ...(referrer ? { referrer } : {}) }, $setOnInsert: { first_seen: new Date() } },
          { upsert: true },
        );
      });
    } catch {
      // Counting a missing page must never break the page.
    }
  });
}

/** Shown inside the website's layout, so it keeps the theme's (or the built-in) header and footer. */
export default async function SiteNotFound() {
  await recordNotFound();
  const theme = await resolveActiveTheme();
  if (theme) {
    if (theme.info.id === "kodetri-portfolio") {
      return (
        <section className="vy-section">
          <div className="vy-container" style={{ textAlign: "center", maxWidth: 560 }}>
            <h1 style={{ fontSize: "clamp(1.85rem, 3.6vw, 2.5rem)", marginBottom: 12 }}>Page not found</h1>
            <p style={{ marginBottom: 24 }}>
              The page you are looking for does not exist or has been moved.
            </p>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load runs a clean page transition */}
            <a href="/" className="vy-btn vy-btn--primary">
              Back to Home
            </a>
          </div>
        </section>
      );
    }
    return (
      <div style={{ textAlign: "center", padding: "5rem 1.25rem" }}>
        <h1>Page not found</h1>
        <p>The page you are looking for does not exist or has been moved.</p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load runs the theme's scripts again */}
        <a href="/">Go to the homepage</a>
      </div>
    );
  }
  return (
    <div className="container py-5 text-center">
      <div className="display-1 fw-bold text-primary">404</div>
      <h1 className="h3">Page not found</h1>
      <p className="text-body-secondary">
        The page you are looking for does not exist or has been moved.
      </p>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- matches the theme branch above */}
      <a href="/" className="btn btn-primary">
        Go to the homepage
      </a>
    </div>
  );
}
