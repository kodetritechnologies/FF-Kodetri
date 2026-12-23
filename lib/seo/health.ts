import "server-only";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { getSeoSettings } from "@/lib/settings";
import { getSiteUrl } from "@/lib/site";
import { sitemapEntries } from "@/lib/site/content";
import { Blog } from "@/models/Blog";
import { File } from "@/models/File";
import { NotFoundHit } from "@/models/NotFoundHit";
import { Page } from "@/models/Page";
import { Status } from "@/models/Status";

export interface HealthCheck {
  group: "SEO" | "Speed";
  status: "good" | "improvement" | "problem";
  title: string;
  detail: string;
  /** Where to fix it. */
  href?: string;
  items?: Array<{ name: string; href: string }>;
}

/** The checks on SEO Health: what search engines and visitors will run into, with where to fix it. */
export async function seoHealth(): Promise<HealthCheck[]> {
  await connectDb();
  const now = new Date();
  const published = await Status.findOne({ group: "content", slug: "published" }).select("_id").lean();
  const livePages = await Page.find({ deleted_at: null, status: published?._id, $or: [{ published_at: null }, { published_at: { $lte: now } }] })
    .select("name slug meta_title meta_description robots_meta featured_image")
    .lean();
  const liveBlogs = await Blog.find({ deleted_at: null, published_at: { $ne: null, $lte: now } }).select("name slug meta_title meta_description robots_meta featured_image").lean();
  const [seo, entries, notFound, noAlt, bigImages, siteBase] = await Promise.all([
    getSeoSettings(),
    sitemapEntries(now),
    NotFoundHit.countDocuments({ hits: { $gt: 0 } }),
    File.countDocuments({ kind: "image", alt_text: "" }),
    File.countDocuments({ kind: "image", size: { $gt: 500 * 1024 } }),
    getSiteUrl(),
  ]);
  const content = [
    ...livePages.map((row) => ({ ...row, href: `/admin/pages/${row._id}/edit`, kind: "Page" })),
    ...liveBlogs.map((row) => ({ ...row, href: `/admin/blogs/${row._id}/edit`, kind: "Blog" })),
  ];
  const list = (rows: typeof content) => rows.slice(0, 20).map((row) => ({ name: `${row.kind}: ${row.name}`, href: row.href }));
  const checks: HealthCheck[] = [];
  const add = (check: HealthCheck) => checks.push(check);

  add(seo.allowIndexing ? { group: "SEO", status: "good", title: "Search engines may index the website", detail: "Indexing is switched on." } : { group: "SEO", status: "problem", title: "Search engines are kept away", detail: "Indexing is switched off, so no page is shown in search results.", href: "/admin/settings" });
  add(seo.defaultDescription ? { group: "SEO", status: "good", title: "Default description is set", detail: "Pages without their own description use it." } : { group: "SEO", status: "improvement", title: "No default description", detail: "Set one in Settings → SEO; it is used where a page has none.", href: "/admin/settings" });
  add(seo.googleVerification ? { group: "SEO", status: "good", title: "Google Search Console is connected", detail: "The verification code is on every page." } : { group: "SEO", status: "improvement", title: "Google Search Console is not connected", detail: "Add the verification code under Website Setting to see how Google finds your pages.", href: "/admin/setting/website" });
  const homepage = await Page.exists({ deleted_at: null, is_homepage: true });
  add(homepage ? { group: "SEO", status: "good", title: "A homepage is set", detail: "The main address shows your own page." } : { group: "SEO", status: "problem", title: "No homepage", detail: "Tick “Use as homepage” on a page; the main address now shows a default welcome page.", href: "/admin/pages" });

  const noDescription = content.filter((row) => !row.meta_description?.trim());
  add(noDescription.length ? { group: "SEO", status: "improvement", title: `${noDescription.length} page(s) without a meta description`, detail: "Search engines then pick any text from the page.", items: list(noDescription) } : { group: "SEO", status: "good", title: "Every page has a meta description", detail: `${content.length} published page(s) and post(s) checked.` });
  const titles = new Map<string, typeof content>();
  for (const row of content) {
    const key = (row.meta_title || row.name).trim().toLowerCase();
    titles.set(key, [...(titles.get(key) ?? []), row]);
  }
  const duplicates = [...titles.values()].filter((rows) => rows.length > 1).flat();
  add(duplicates.length ? { group: "SEO", status: "problem", title: `${duplicates.length} pages share a title`, detail: "Each page should have its own title, so search engines can tell them apart.", items: list(duplicates) } : { group: "SEO", status: "good", title: "Every title is unique", detail: "No two pages share a title." });
  const hidden = content.filter((row) => String(row.robots_meta ?? "").includes("noindex"));
  if (hidden.length) add({ group: "SEO", status: "improvement", title: `${hidden.length} page(s) hidden from search results`, detail: "Their Robots setting says noindex. Fine for thank-you or private pages.", items: list(hidden) });
  const noImage = content.filter((row) => !row.featured_image);
  add(noImage.length ? { group: "SEO", status: "improvement", title: `${noImage.length} page(s) without a featured image`, detail: "When shared on social media they show no picture.", items: list(noImage) } : { group: "SEO", status: "good", title: "Every page has a featured image", detail: "Shared links show a picture." });
  add(noAlt ? { group: "SEO", status: "improvement", title: `${noAlt} image(s) without alt text`, detail: "Alt text describes an image for search engines and screen readers.", href: "/admin/file-manager" } : { group: "SEO", status: "good", title: "All images have alt text", detail: "Checked in the File Manager." });
  add(notFound ? { group: "SEO", status: "improvement", title: `${notFound} address(es) answered “Page not found”`, detail: "Redirect them to a useful page.", href: "/admin/setting/not-found" } : { group: "SEO", status: "good", title: "No broken addresses recorded", detail: "Visitors have not met any missing page." });
  add({ group: "SEO", status: "good", title: `The sitemap lists ${entries.length} address(es)`, detail: "Search engines read it at /sitemap.xml; robots.txt points to it.", href: `${siteBase}/sitemap.xml` });

  add(getEnv().REDIS_ENABLED ? { group: "Speed", status: "good", title: "Shared cache (Redis) is on", detail: "Cached website data is shared by all server processes." } : { group: "Speed", status: "improvement", title: "Cache in memory only", detail: "Fine for one server. With several, switch on Redis in .env.local (REDIS_ENABLED=true)." });
  add(bigImages ? { group: "Speed", status: "improvement", title: `${bigImages} image(s) larger than 500 KB`, detail: "Large images slow pages down. New uploads are resized to 2400 px and saved as WebP; replace older large files.", href: "/admin/file-manager" } : { group: "Speed", status: "good", title: "Images are a good size", detail: "None is larger than 500 KB." });
  add({ group: "Speed", status: "good", title: "Images load as they scroll into view", detail: "Images in page and post text load lazily and do not block the page." });
  add({ group: "Speed", status: "good", title: "Files are cached by browsers", detail: "Uploaded files, theme files and styles are sent with long cache times." });
  return checks;
}
