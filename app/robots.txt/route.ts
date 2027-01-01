import { isInstalled } from "@/lib/install/state";
import { getSeoSettings } from "@/lib/settings";
import { getSiteUrl } from "@/lib/site";
import { getWebsiteSettings } from "@/lib/website-settings";

export const dynamic = "force-dynamic";

const SYSTEM_PATHS = ["/admin", "/super-admin", "/api", "/install", "/unsubscribe", "/account", "/cart", "/checkout"];

/**
 * robots.txt: the text from Website Setting → Robot.txt Data when there is one, otherwise the
 * standard rules. The admin panel is always kept out and the sitemap is always listed.
 */
export async function GET() {
  const lines: string[] = [];
  if (!isInstalled()) {
    lines.push("User-agent: *", "Disallow: /");
    return reply(lines);
  }
  const [seo, website, base] = await Promise.all([getSeoSettings(), getWebsiteSettings(), getSiteUrl()]);
  // While indexing is switched off in Settings → SEO, search engines are asked to stay away.
  if (!seo.allowIndexing) {
    lines.push("User-agent: *", "Disallow: /");
    return reply(lines);
  }
  const custom = website.robots_data.robotsdata.trim();
  if (custom) {
    lines.push(custom);
    for (const path of SYSTEM_PATHS)
      if (!new RegExp(`^\\s*Disallow:\\s*${path}\\b`, "im").test(custom))
        lines.push(`Disallow: ${path}`);
  } else {
    lines.push("User-agent: *", "Allow: /", ...SYSTEM_PATHS.map((path) => `Disallow: ${path}`));
  }
  if (!/^\s*Sitemap:/im.test(custom)) lines.push("", `Sitemap: ${base}/sitemap.xml`);
  return reply(lines);
}

function reply(lines: string[]) {
  return new Response(`${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
