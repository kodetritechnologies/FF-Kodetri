import "server-only";
import type { Metadata } from "next";
import { getSeoSettings } from "@/lib/settings";
import { getSite, getSiteUrl } from "@/lib/site";

/**
 * Builds the <head> metadata of a public page from its own SEO fields and the site-wide
 * SEO settings (title format, default description, indexing switch, verification code).
 */
export async function pageMetadata(input: {
  title: string;
  metaTitle?: string;
  description?: string;
  keywords?: string;
  image?: string | null;
  path: string;
  robots?: string;
  type?: "website" | "article";
  publishedAt?: string;
  /** Another address to name as the original (Advanced SEO → Canonical URL). */
  canonical?: string;
  /** Start of the text, for %%excerpt%%. */
  excerpt?: string;
}): Promise<Metadata> {
  const [seo, site, base] = await Promise.all([getSeoSettings(), getSite(), getSiteUrl()]);
  const siteName = site?.name ?? "Website";
  // SEO variables typed in the meta fields (%%title%%, %%sitename%% …).
  const fill = (text: string) =>
    text
      .replace(/%%title%%/g, input.title)
      .replace(/%%sitename%%/g, siteName)
      .replace(/%%separator%%/g, "-")
      .replace(/%%excerpt%%/g, (input.excerpt ?? "").slice(0, 150))
      .replace(/%%currentyear%%/g, String(new Date().getFullYear()))
      .replace(/%%date%%/g, new Date(input.publishedAt ?? Date.now()).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }))
      .replace(/%%[a-z_]+%%/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const title = fill(input.metaTitle ?? "") || (seo.titleTemplate.includes("%s") ? seo.titleTemplate.replace("%s", input.title) : input.title);
  const description = fill(input.description ?? "") || seo.defaultDescription || undefined;
  const url = input.canonical ? (input.canonical.startsWith("/") ? `${base}${input.canonical}` : input.canonical) : `${base}${input.path}`;

  // The site-wide switch wins: while it is off, nothing is indexed.
  const pageRobots = (input.robots ?? "index, follow").toLowerCase();
  const index = seo.allowIndexing && !pageRobots.includes("noindex");
  const follow = seo.allowIndexing && !pageRobots.includes("nofollow");

  return {
    title: { absolute: title },
    description,
    keywords: input.keywords?.trim() || undefined,
    alternates: { canonical: url },
    robots: { index, follow },
    verification: seo.googleVerification ? { google: seo.googleVerification } : undefined,
    openGraph: {
      title,
      description,
      url: `${base}${input.path}`,
      siteName,
      type: input.type ?? "website",
      images: input.image ? [{ url: `${base}${input.image}` }] : undefined,
      ...(input.publishedAt ? { publishedTime: input.publishedAt } : {}),
    },
    twitter: { card: input.image ? "summary_large_image" : "summary", title, description },
  };
}
