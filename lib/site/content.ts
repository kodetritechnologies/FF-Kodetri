import "server-only";
import { cache } from "react";
import type { Section } from "@/lib/builder/types";
import { moduleSitemapEntries } from "@/lib/modules/site";
import { storeSitemapEntries } from "@/lib/store/sitemap";
import { expandShared } from "@/lib/builder/shared";
import { publicCustomFields } from "@/lib/custom-fields/server";
import { siteCached } from "@/lib/site/site-cache";

type CustomFieldValues = Record<string, string | number | string[]>;
import type { MenuItem } from "@/models/Navigation";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { Blog } from "@/models/Blog";
import { Category } from "@/models/Category";
import { Faq } from "@/models/Faq";
import { File } from "@/models/File";
import { Navigation } from "@/models/Navigation";
import { Page } from "@/models/Page";
import { Slider } from "@/models/Slider";
import { Status } from "@/models/Status";
import { Tag } from "@/models/Tag";

export type { MenuItem };

/**
 * Visibility rules for the public site:
 * - a page is public when its status is "Published" and its publish date (if any) has passed;
 * - a blog post is public once its publish date has passed (no date means not published).
 */

const notTrashed = { deleted_at: null };

const publishedStatusId = cache(async () => {
  await connectDb();
  const status = await Status.findOne({ group: "content", slug: "published" }).select("_id").lean();
  return status?._id ?? null;
});

async function publicPageFilter(now: Date) {
  const published = await publishedStatusId();
  return {
    ...notTrashed,
    status: published,
    $or: [{ published_at: null }, { published_at: { $lte: now } }],
  };
}

const publicBlogFilter = (now: Date) => ({ ...notTrashed, published_at: { $ne: null, $lte: now } });

/** File id → URL, for featured images. */
async function imageMap(ids: unknown[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter(Boolean).map(String))];
  if (wanted.length === 0) return new Map();
  const files = await File.find({ _id: { $in: wanted } }).select("path").lean();
  return new Map(files.map((file) => [String(file._id), mediaUrl(file.path)]));
}

export interface PublicPage {
  id: string;
  /** Designed in the visual editor: show `layout`, not `content`. */
  builder: boolean;
  layout: Section[];
  name: string;
  slug: string;
  content: string;
  metaTitle: string;
  metaKeywords: string;
  metaDescription: string;
  robots: string;
  canonical: string;
  schema: string;
  image: string | null;
  updatedAt: string;
  /** Custom Field values, for the [custom-field] shortcode. */
  customFields: CustomFieldValues;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean Page document
async function toPublicPage(row: any): Promise<PublicPage> {
  const images = await imageMap([row.featured_image]);
  return {
    id: String(row._id),
    builder: row.builder === true,
    // Shared sections show their current content on every page that uses them.
    layout: Array.isArray(row.layout) ? await expandShared(row.layout as Section[]) : [],
    name: row.name,
    slug: row.slug,
    content: row.content ?? "",
    metaTitle: row.meta_title ?? "",
    metaKeywords: row.meta_keywords ?? "",
    metaDescription: row.meta_description ?? "",
    robots: row.robots_meta || "index, follow",
    canonical: row.canonical_url ?? "",
    schema: row.schema_markup ?? "",
    image: row.featured_image ? (images.get(String(row.featured_image)) ?? null) : null,
    updatedAt: new Date(row.updated_at).toISOString(),
    customFields: await publicCustomFields("pages", row.custom_fields),
  };
}

export const getPublicPage = cache((slug: string, now: Date): Promise<PublicPage | null> =>
  siteCached(`page:${slug.toLowerCase()}`, async () => {
    await connectDb();
    const row = await Page.findOne({ ...(await publicPageFilter(now)), slug: slug.toLowerCase() }).lean();
    return row ? toPublicPage(row) : null;
  }),
);

/** The page marked as homepage, else a page with the slug "home". */
export const getHomePage = cache((now: Date): Promise<PublicPage | null> =>
  siteCached("home", async () => {
    await connectDb();
    const filter = await publicPageFilter(now);
    const row =
      (await Page.findOne({ ...filter, is_homepage: true }).lean()) ?? (await Page.findOne({ ...filter, slug: "home" }).lean());
    return row ? toPublicPage(row) : null;
  }),
);

export interface PublicPageCard {
  id: string;
  name: string;
  slug: string;
  title: string;
  description: string;
  image: string | null;
  isHomepage: boolean;
  updatedAt: string;
}

/** Published pages, by name (for the API). */
export function listPublicPages(now: Date, options: { page: number; limit: number }): Promise<{ items: PublicPageCard[]; total: number }> {
  return siteCached(`pages:${options.page}:${options.limit}`, async () => {
    await connectDb();
    const filter = await publicPageFilter(now);
    const [total, rows] = await Promise.all([
      Page.countDocuments(filter),
      Page.find(filter)
        .select("name slug meta_title meta_description content featured_image is_homepage updated_at")
        .sort({ name: 1, _id: 1 })
        .skip((options.page - 1) * options.limit)
        .limit(options.limit)
        .lean(),
    ]);
    const images = await imageMap(rows.map((row) => row.featured_image));
    return {
      total,
      items: rows.map((row) => ({
        id: String(row._id),
        name: row.name,
        slug: row.slug,
        title: row.meta_title || row.name,
        description: row.meta_description || excerptOf(row.content ?? ""),
        image: row.featured_image ? (images.get(String(row.featured_image)) ?? null) : null,
        isHomepage: row.is_homepage === true,
        updatedAt: new Date(row.updated_at).toISOString(),
      })),
    };
  });
}

export interface PublicBlogCard {
  id: string;
  name: string;
  slug: string;
  excerpt: string;
  image: string | null;
  publishedAt: string;
  readTime: string;
  featured: boolean;
}

export interface PublicBlog extends PublicBlogCard {
  content: string;
  metaTitle: string;
  metaKeywords: string;
  metaDescription: string;
  robots: string;
  canonical: string;
  schema: string;
  updatedAt: string;
  categories: Array<{ name: string; slug: string }>;
  tags: Array<{ name: string; slug: string }>;
  customFields: CustomFieldValues;
}

export function excerptOf(html: string, length = 160): string {
  const text = html
    .replace(/<[^>]*>/g, " ")
    .replace(/\[[a-z-]+[^\]]*\]/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > length ? `${text.slice(0, length).replace(/\s+\S*$/, "")}…` : text;
}

export function readTimeOf(html: string): string {
  const words = excerptOf(html, 50_000).split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.ceil(words / 180))} Min Read`;
}

export interface BlogListing {
  items: PublicBlogCard[];
  page: number;
  pages: number;
  total: number;
}

const BLOGS_PER_PAGE = 9;

/** Published blog posts, newest first, optionally only one category or tag. */
export function listPublicBlogs(
  now: Date,
  options: { page?: number; limit?: number; categoryId?: string; tagId?: string; featured?: boolean } = {},
): Promise<BlogListing> {
  const key = `blogs:${options.page ?? 1}:${options.limit ?? ""}:${options.categoryId ?? ""}:${options.tagId ?? ""}:${options.featured ? "f" : ""}`;
  return siteCached(key, () => readPublicBlogs(now, options));
}

async function readPublicBlogs(
  now: Date,
  options: { page?: number; limit?: number; categoryId?: string; tagId?: string; featured?: boolean },
): Promise<BlogListing> {
  await connectDb();
  const filter: Record<string, unknown> = { ...publicBlogFilter(now) };
  if (options.featured) filter.featured = true;
  if (options.categoryId) filter.categories = options.categoryId;
  if (options.tagId) filter.tags = options.tagId;

  const limit = options.limit ?? BLOGS_PER_PAGE;
  const total = await Blog.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(1, options.page ?? 1), pages);
  const rows = await Blog.find(filter)
    .sort({ published_at: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();
  const images = await imageMap(rows.map((row) => row.featured_image));

  return {
    page,
    pages,
    total,
    items: rows.map((row) => ({
      id: String(row._id),
      name: row.name,
      slug: row.slug,
      excerpt: row.meta_description || excerptOf(row.content),
      image: row.featured_image ? (images.get(String(row.featured_image)) ?? null) : null,
      publishedAt: new Date(row.published_at!).toISOString(),
      readTime: readTimeOf(row.content),
      featured: row.featured,
    })),
  };
}

export const getPublicBlog = cache((slug: string, now: Date): Promise<PublicBlog | null> =>
  siteCached(`blog:${slug.toLowerCase()}`, () => readPublicBlog(slug, now)),
);

async function readPublicBlog(slug: string, now: Date): Promise<PublicBlog | null> {
  await connectDb();
  const row = await Blog.findOne({ ...publicBlogFilter(now), slug: slug.toLowerCase() }).lean();
  if (!row) return null;
  const [images, categories, tags] = await Promise.all([
    imageMap([row.featured_image]),
    Category.find({ _id: { $in: row.categories } }).select("name slug").lean(),
    Tag.find({ _id: { $in: row.tags } }).select("name slug").lean(),
  ]);
  return {
    id: String(row._id),
    name: row.name,
    slug: row.slug,
    content: row.content,
    excerpt: row.meta_description || excerptOf(row.content),
    image: row.featured_image ? (images.get(String(row.featured_image)) ?? null) : null,
    publishedAt: new Date(row.published_at!).toISOString(),
    readTime: readTimeOf(row.content),
    featured: row.featured,
    metaTitle: row.meta_title,
    metaKeywords: row.meta_keywords,
    metaDescription: row.meta_description,
    robots: row.robots_meta || "index, follow",
    canonical: row.canonical_url ?? "",
    schema: row.schema_markup ?? "",
    updatedAt: new Date(row.updated_at).toISOString(),
    categories: categories.map((category) => ({ name: category.name, slug: category.slug })),
    tags: tags.map((tag) => ({ name: tag.name, slug: tag.slug })),
    customFields: await publicCustomFields("blog", row.custom_fields as Record<string, unknown>),
  };
}

export async function findBlogCategory(slug: string) {
  await connectDb();
  return Category.findOne({ slug: slug.toLowerCase(), type: "blog" }).lean();
}

export async function findBlogTag(slug: string) {
  await connectDb();
  return Tag.findOne({ slug: slug.toLowerCase(), type: "blog" }).lean();
}

/** Blog categories that have at least one published post, with their counts. */
export function blogCategoriesWithPosts(now: Date): Promise<Array<{ name: string; slug: string; count: number }>> {
  return siteCached("blog-categories", () => readBlogCategories(now));
}

async function readBlogCategories(now: Date): Promise<Array<{ name: string; slug: string; count: number }>> {
  await connectDb();
  const counts = await Blog.aggregate<{ _id: unknown; count: number }>([
    { $match: publicBlogFilter(now) },
    { $unwind: "$categories" },
    { $group: { _id: "$categories", count: { $sum: 1 } } },
  ]);
  if (counts.length === 0) return [];
  const categories = await Category.find({ _id: { $in: counts.map((row) => row._id) } }).select("name slug").sort({ name: 1 }).lean();
  const byId = new Map(counts.map((row) => [String(row._id), row.count]));
  return categories.map((category) => ({ name: category.name, slug: category.slug, count: byId.get(String(category._id)) ?? 0 }));
}

/** The menu filling a location ("header-menu", "footer-menu", ...), or an empty list. */
export const getMenu = cache((location: string): Promise<MenuItem[]> =>
  siteCached(`menu:${location}`, async () => {
    await connectDb();
    const menu = await Navigation.findOne({ ...notTrashed, name: location }).sort({ updated_at: -1 }).lean();
    return Array.isArray(menu?.value) ? (menu.value as MenuItem[]) : [];
  }),
);

/** Turns a stored menu item into the address it should open. */
export function menuHref(item: MenuItem): string {
  if (item.type === "page") return `/${item.slug}`;
  if (item.type === "category") return `/category/${item.slug}`;
  return item.link || "#";
}

export interface PublicSlide {
  heading: string;
  description: string;
  link: string;
  image: string;
  alt: string;
}

export const getSlider = cache((slug: string): Promise<{ name: string; view: string; slides: PublicSlide[] } | null> =>
  siteCached(`slider:${slug.toLowerCase()}`, () => readSlider(slug)),
);

async function readSlider(slug: string): Promise<{ name: string; view: string; slides: PublicSlide[] } | null> {
  await connectDb();
  const slider = await Slider.findOne({ ...notTrashed, slug: slug.toLowerCase() }).lean();
  if (!slider) return null;
  return {
    name: slider.name,
    view: slider.view,
    slides: [...slider.content]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((slide) => ({
        heading: slide.heading ?? "",
        description: slide.description ?? "",
        link: slide.link ?? "",
        image: mediaUrl(slide.file_path),
        alt: slide.alt_text || slide.heading || slider.name,
      })),
  };
}

export const getFaq = cache((slug: string): Promise<{ title: string; slug: string; items: Array<{ question: string; answer: string }> } | null> =>
  siteCached(`faq:${slug.toLowerCase()}`, () => readFaq(slug)),
);

async function readFaq(slug: string): Promise<{ title: string; slug: string; items: Array<{ question: string; answer: string }> } | null> {
  await connectDb();
  const faq = await Faq.findOne({ ...notTrashed, slug: slug.toLowerCase() }).lean();
  if (!faq) return null;
  return {
    title: faq.title,
    slug: faq.slug,
    items: faq.question_answers.map((item) => ({ question: item.ques, answer: item.ans })),
  };
}

export interface SitemapEntry {
  path: string;
  updatedAt: Date;
  priority?: number;
  changeFrequency?: "daily" | "weekly" | "monthly";
}

/** Pages marked "noindex" are left out of the sitemap: search engines would only be told to drop them. */
const indexable = { robots_meta: { $not: /noindex/i } };

/** Every public address, for sitemap.xml. */
export async function sitemapEntries(now: Date): Promise<SitemapEntry[]> {
  await connectDb();
  const [pages, blogs, faqs] = await Promise.all([
    Page.find({ ...(await publicPageFilter(now)), ...indexable }).select("slug is_homepage updated_at").lean(),
    Blog.find({ ...publicBlogFilter(now), ...indexable }).select("slug updated_at").lean(),
    Faq.find(notTrashed).select("slug updated_at").lean(),
  ]);
  const categories = await blogCategoriesWithPosts(now);
  return [
    { path: "/", updatedAt: now, priority: 1, changeFrequency: "daily" },
    ...pages
      .filter((page) => !page.is_homepage)
      .map((page) => ({ path: `/${page.slug}`, updatedAt: page.updated_at, priority: 0.8, changeFrequency: "weekly" as const })),
    ...(blogs.length > 0 ? [{ path: "/blog", updatedAt: blogs[0].updated_at, priority: 0.8, changeFrequency: "daily" as const }] : []),
    ...blogs.map((blog) => ({ path: `/blog/${blog.slug}`, updatedAt: blog.updated_at, priority: 0.7, changeFrequency: "weekly" as const })),
    ...categories.map((category) => ({ path: `/category/${category.slug}`, updatedAt: now, priority: 0.5, changeFrequency: "weekly" as const })),
    ...faqs.map((faq) => ({ path: `/faq/${faq.slug}`, updatedAt: faq.updated_at, priority: 0.5, changeFrequency: "monthly" as const })),
    ...(await moduleSitemapEntries()),
    ...(await storeSitemapEntries(now)),
  ];
}
