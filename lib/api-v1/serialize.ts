import "server-only";
import { menuHref, type MenuItem, type PublicBlog, type PublicBlogCard, type PublicPage, type PublicPageCard } from "@/lib/site/content";
import { absolute, origin } from "./handler";

/** Page and post addresses as the website serves them. */
const pageUrl = (slug: string, home = false) => `${origin()}${home ? "/" : `/${slug}`}`;

export const pageCard = (page: PublicPageCard) => ({
  id: page.id,
  name: page.name,
  slug: page.slug,
  url: pageUrl(page.slug, page.isHomepage),
  title: page.title,
  description: page.description,
  image: absolute(page.image),
  is_homepage: page.isHomepage,
  updated_at: page.updatedAt,
});

export const pageDetail = (page: PublicPage) => ({
  id: page.id,
  name: page.name,
  slug: page.slug,
  url: pageUrl(page.slug),
  editor: page.builder ? "visual" : "content",
  /** Visual-editor pages: the sections; other pages: the HTML. */
  layout: page.builder ? page.layout : [],
  content: page.builder ? "" : page.content,
  image: absolute(page.image),
  seo: { title: page.metaTitle || page.name, description: page.metaDescription, keywords: page.metaKeywords, robots: page.robots, canonical: page.canonical || pageUrl(page.slug) },
  custom_fields: page.customFields,
  updated_at: page.updatedAt,
});

export const blogCard = (blog: PublicBlogCard) => ({
  id: blog.id,
  name: blog.name,
  slug: blog.slug,
  url: `${origin()}/blog/${blog.slug}`,
  excerpt: blog.excerpt,
  image: absolute(blog.image),
  featured: blog.featured,
  published_at: blog.publishedAt,
});

export const blogDetail = (blog: PublicBlog) => ({
  ...blogCard(blog),
  content: blog.content,
  categories: blog.categories,
  tags: blog.tags,
  seo: { title: blog.metaTitle || blog.name, description: blog.metaDescription || blog.excerpt, keywords: blog.metaKeywords, robots: blog.robots, canonical: blog.canonical || `${origin()}/blog/${blog.slug}` },
  custom_fields: blog.customFields,
  updated_at: blog.updatedAt,
});

type ApiMenuItem = { label: string; url: string; type: string; icon: string; children: ApiMenuItem[] };

export function menuItems(items: MenuItem[]): ApiMenuItem[] {
  return items.map((item) => {
    const href = menuHref(item);
    return {
      label: item.text,
      url: href.startsWith("/") ? `${origin()}${href}` : href,
      type: item.type,
      icon: absolute(item.icon) ?? "",
      children: menuItems(Array.isArray(item.children) ? item.children : []),
    };
  });
}
