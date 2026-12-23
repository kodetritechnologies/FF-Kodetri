import "server-only";
import * as cheerio from "cheerio";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import { maxFileBytes, saveUpload, todayFolder, ALLOWED_MIME_TYPES } from "@/lib/files";
import { fetchPublic } from "@/lib/http/public-fetch";
import { plainText, richText } from "@/lib/security/sanitize";
import { Blog } from "@/models/Blog";
import { Category } from "@/models/Category";
import { Page } from "@/models/Page";
import { Status } from "@/models/Status";
import { Tag } from "@/models/Tag";

export interface WpTerm {
  slug: string;
  name: string;
  parent: string;
}

export interface WpItem {
  id: string;
  type: "post" | "page" | "attachment";
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  status: string;
  date: string;
  url: string;
  thumbnail: string;
  categories: string[];
  tags: string[];
  parent: string;
}

/** A WooCommerce product, or one variation of a variable product. */
export interface WpProduct {
  id: string;
  parent: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  status: string;
  type: "simple" | "variable" | "variation";
  thumbnail: string;
  gallery: string[];
  categories: string[];
  tags: string[];
  brand: string;
  sku: string;
  regularPrice: string;
  salePrice: string;
  price: string;
  manageStock: boolean;
  stock: string;
  stockStatus: string;
  weight: string;
  length: string;
  width: string;
  height: string;
  virtual: boolean;
  featured: boolean;
  taxable: boolean;
  /** Variations: option name → value ("Color" → "Red"). */
  options: Record<string, string>;
  seoTitle: string;
  seoDescription: string;
}

export interface WpExport {
  siteUrl: string;
  categories: WpTerm[];
  tags: WpTerm[];
  attachments: WpItem[];
  posts: WpItem[];
  pages: WpItem[];
  productCategories: WpTerm[];
  products: WpProduct[];
  variations: WpProduct[];
}

const text = (node: { first(): { text(): string } }) => node.first().text().trim();

/** Reads a WordPress export file (Tools → Export → All content, a WXR .xml). */
export function parseWordPress(xml: string): WpExport {
  const $ = cheerio.load(xml, { xml: true });
  if ($("rss channel").length === 0 || $("wp\\:wxr_version").length === 0)
    throw new Error("This is not a WordPress export file (WXR). In WordPress use Tools → Export → All content.");
  const terms = new Map<string, WpTerm>();
  const tags = new Map<string, WpTerm>();
  $("channel > wp\\:category").each((_, node) => {
    const row = $(node);
    const slug = text(row.find("wp\\:category_nicename"));
    if (slug && slug !== "uncategorized") terms.set(slug, { slug, name: text(row.find("wp\\:cat_name")) || slug, parent: text(row.find("wp\\:category_parent")) });
  });
  $("channel > wp\\:tag").each((_, node) => {
    const row = $(node);
    const slug = text(row.find("wp\\:tag_slug"));
    if (slug) tags.set(slug, { slug, name: text(row.find("wp\\:tag_name")) || slug, parent: "" });
  });
  // WooCommerce: product categories and attribute values ("pa_color" / "red" → "Red").
  const productTerms = new Map<string, WpTerm>();
  const attributeNames = new Map<string, string>();
  $("channel > wp\\:term").each((_, node) => {
    const row = $(node);
    const taxonomy = text(row.find("wp\\:term_taxonomy"));
    const slug = text(row.find("wp\\:term_slug"));
    const name = text(row.find("wp\\:term_name")) || slug;
    if (!slug) return;
    if (taxonomy === "product_cat" && slug !== "uncategorized") productTerms.set(slug, { slug, name, parent: text(row.find("wp\\:term_parent")) });
    if (taxonomy.startsWith("pa_")) attributeNames.set(`${taxonomy}:${slug}`, name);
  });
  const optionName = (key: string) => key.replace(/^attribute_/, "").replace(/^pa_/, "").replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()).trim();
  const products: WpProduct[] = [];
  const items: WpItem[] = [];
  $("channel > item").each((_, node) => {
    const row = $(node);
    const type = text(row.find("wp\\:post_type"));
    if (type === "product" || type === "product_variation") {
      const meta = new Map<string, string>();
      row.find("wp\\:postmeta").each((__, metaNode) => {
        meta.set($(metaNode).find("wp\\:meta_key").text().trim(), $(metaNode).find("wp\\:meta_value").text().trim());
      });
      const categories: string[] = [];
      const tagNames: string[] = [];
      let kind: WpProduct["type"] = type === "product_variation" ? "variation" : "simple";
      let brand = "";
      let featured = false;
      row.find("category").each((__, cat) => {
        const domain = $(cat).attr("domain") ?? "";
        const nicename = $(cat).attr("nicename") ?? "";
        const name = $(cat).text().trim();
        if (domain === "product_cat" && nicename && nicename !== "uncategorized") {
          categories.push(nicename);
          if (!productTerms.has(nicename)) productTerms.set(nicename, { slug: nicename, name, parent: "" });
        }
        if (domain === "product_tag" && name) tagNames.push(name);
        if (domain === "product_type" && nicename === "variable") kind = "variable";
        if ((domain === "product_brand" || domain === "pwb-brand" || domain === "pa_brand") && name) brand = name;
        if (domain === "product_visibility" && nicename === "featured") featured = true;
      });
      const options: Record<string, string> = {};
      for (const [key, value] of meta)
        if (key.startsWith("attribute_") && value) {
          const taxonomy = key.replace(/^attribute_/, "");
          options[optionName(key)] = attributeNames.get(`${taxonomy}:${value}`) ?? value.replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
        }
      products.push({
        id: text(row.find("wp\\:post_id")),
        parent: text(row.find("wp\\:post_parent")),
        title: text(row.find("title")),
        slug: text(row.find("wp\\:post_name")),
        content: row.find("content\\:encoded").first().text(),
        excerpt: row.find("excerpt\\:encoded").first().text(),
        status: text(row.find("wp\\:status")),
        type: kind,
        thumbnail: meta.get("_thumbnail_id") ?? "",
        gallery: (meta.get("_product_image_gallery") ?? "").split(",").map((value) => value.trim()).filter(Boolean),
        categories,
        tags: tagNames,
        brand,
        sku: meta.get("_sku") ?? "",
        regularPrice: meta.get("_regular_price") ?? "",
        salePrice: meta.get("_sale_price") ?? "",
        price: meta.get("_price") ?? "",
        manageStock: meta.get("_manage_stock") === "yes",
        stock: meta.get("_stock") ?? "",
        stockStatus: meta.get("_stock_status") ?? "",
        weight: meta.get("_weight") ?? "",
        length: meta.get("_length") ?? "",
        width: meta.get("_width") ?? "",
        height: meta.get("_height") ?? "",
        virtual: meta.get("_virtual") === "yes",
        featured: featured || meta.get("_featured") === "yes",
        taxable: (meta.get("_tax_status") ?? "taxable") !== "none",
        options,
        seoTitle: meta.get("_yoast_wpseo_title") ?? meta.get("rank_math_title") ?? "",
        seoDescription: meta.get("_yoast_wpseo_metadesc") ?? meta.get("rank_math_description") ?? "",
      });
      return;
    }
    if (type !== "post" && type !== "page" && type !== "attachment") return;
    const meta = new Map<string, string>();
    row.find("wp\\:postmeta").each((__, metaNode) => {
      meta.set($(metaNode).find("wp\\:meta_key").text().trim(), $(metaNode).find("wp\\:meta_value").text().trim());
    });
    const categories: string[] = [];
    const itemTags: string[] = [];
    row.find("category").each((__, cat) => {
      const nicename = $(cat).attr("nicename") ?? "";
      const name = $(cat).text().trim();
      if ($(cat).attr("domain") === "category" && nicename && nicename !== "uncategorized") {
        categories.push(nicename);
        if (!terms.has(nicename)) terms.set(nicename, { slug: nicename, name, parent: "" });
      }
      if ($(cat).attr("domain") === "post_tag" && nicename) {
        itemTags.push(nicename);
        if (!tags.has(nicename)) tags.set(nicename, { slug: nicename, name, parent: "" });
      }
    });
    items.push({
      id: text(row.find("wp\\:post_id")),
      type,
      title: text(row.find("title")),
      slug: text(row.find("wp\\:post_name")),
      content: row.find("content\\:encoded").first().text(),
      excerpt: row.find("excerpt\\:encoded").first().text(),
      status: text(row.find("wp\\:status")),
      date: text(row.find("wp\\:post_date_gmt")) || text(row.find("wp\\:post_date")),
      url: type === "attachment" ? text(row.find("wp\\:attachment_url")) : text(row.find("link")),
      thumbnail: meta.get("_thumbnail_id") ?? "",
      categories,
      tags: itemTags,
      parent: text(row.find("wp\\:post_parent")),
    });
  });
  const real = (item: WpItem) => item.status !== "trash" && item.status !== "auto-draft" && item.status !== "inherit";
  return {
    siteUrl: text($("channel > link")),
    categories: [...terms.values()],
    tags: [...tags.values()],
    attachments: items.filter((item) => item.type === "attachment" && /^https?:\/\//i.test(item.url)),
    posts: items.filter((item) => item.type === "post" && real(item)),
    pages: items.filter((item) => item.type === "page" && real(item)),
    productCategories: [...productTerms.values()],
    products: products.filter((item) => item.type !== "variation" && item.status !== "trash" && item.status !== "auto-draft"),
    variations: products.filter((item) => item.type === "variation" && item.status !== "trash"),
  };
}

/** Downloads one media file from the old site. Addresses inside this network are refused. */
async function download(url: string): Promise<File> {
  const target = new URL(url);
  const response = await fetchPublic(url, maxFileBytes());
  if (response.status < 200 || response.status >= 300) throw new Error(`the old site answered ${response.status}`);
  if (!ALLOWED_MIME_TYPES.includes(response.contentType)) throw new Error(`file type ${response.contentType || "unknown"} is not allowed`);
  return new File([response.bytes], decodeURIComponent(target.pathname.split("/").pop() || "file"), { type: response.contentType });
}

/** WordPress keeps line breaks as paragraphs ("wpautop"); turn them into HTML and drop shortcodes it alone understands. */
function wpContent(html: string): string {
  let out = html.replace(/<!--\s*\/?wp:[\s\S]*?-->/g, "");
  out = out.replace(/\[caption[^\]]*\]([\s\S]*?)\[\/caption\]/g, "$1").replace(/\[\/?(gallery|embed|vc_[a-z_]+|et_pb_[a-z_]+)[^\]]*\]/g, "");
  if (!/<(p|div|h[1-6]|ul|ol|table|blockquote|figure)\b/i.test(out))
    out = out
      .split(/\n\s*\n/)
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block) => `<p>${block.replace(/\n/g, "<br>")}</p>`)
      .join("");
  return out;
}

export interface ImportOptions {
  media: boolean;
  blogs: boolean;
  pages: boolean;
  /** WooCommerce products, product categories and brands (store websites). */
  products?: boolean;
  /** Published items in WordPress are published here too; otherwise everything comes in as a draft. */
  keepStatus: boolean;
}

export interface ImportResult {
  counts: Record<string, { created: number; skipped: number; failed: number }>;
  duplicateBlogs: string[];
  duplicatePages: string[];
  errors: Record<string, string[]>;
}

type Progress = (step: string, message: string, percent: number) => void;

/** Brings a parsed WordPress export into this site. Existing slugs are skipped, never overwritten. */
export async function importWordPress(data: WpExport, options: ImportOptions, uploadedBy: string, progress: Progress): Promise<ImportResult> {
  await connectDb();
  const result: ImportResult = { counts: {}, duplicateBlogs: [], duplicatePages: [], errors: {} };
  const count = (key: string) => (result.counts[key] ??= { created: 0, skipped: 0, failed: 0 });
  const fail = (key: string, message: string) => {
    count(key).failed++;
    (result.errors[key] ??= []).push(message);
  };

  // Categories (blog type), parents first.
  progress("categories", "Importing Blog Categories...", 10);
  const categoryIds = new Map<string, string>();
  const pending = options.blogs ? [...data.categories] : [];
  for (let round = 0; round < 10 && pending.length; round++) {
    for (const term of [...pending]) {
      if (term.parent && !categoryIds.has(term.parent) && pending.some((other) => other.slug === term.parent)) continue;
      pending.splice(pending.indexOf(term), 1);
      try {
        const slug = toSlug(term.slug) || toSlug(term.name);
        const existing = await Category.findOne({ slug }).lean();
        if (existing) {
          categoryIds.set(term.slug, String(existing._id));
          count("categories").skipped++;
          continue;
        }
        const doc = await new Category({ name: plainText(term.name).slice(0, 150) || slug, slug, type: "blog", parent: term.parent ? (categoryIds.get(term.parent) ?? null) : null }).save();
        categoryIds.set(term.slug, String(doc._id));
        count("categories").created++;
      } catch (error) {
        fail("categories", `${term.name}: ${(error as Error).message}`);
      }
    }
  }

  progress("tags", "Importing Tags...", 25);
  const tagIds = new Map<string, string>();
  for (const term of options.blogs ? data.tags : []) {
    try {
      const slug = toSlug(term.slug) || toSlug(term.name);
      const existing = await Tag.findOne({ slug }).lean();
      if (existing) {
        tagIds.set(term.slug, String(existing._id));
        count("tags").skipped++;
        continue;
      }
      const doc = await new Tag({ name: plainText(term.name).slice(0, 100) || slug, slug, type: "blog" }).save();
      tagIds.set(term.slug, String(doc._id));
      count("tags").created++;
    } catch (error) {
      fail("tags", `${term.name}: ${(error as Error).message}`);
    }
  }

  // Media: only files used by the imported posts and pages, at most 500.
  const used = [...(options.blogs ? data.posts : []), ...(options.pages ? data.pages : [])];
  const productImages = new Set(options.products ? [...data.products, ...data.variations].flatMap((item) => [item.thumbnail, ...item.gallery]).filter(Boolean) : []);
  const wanted = data.attachments.filter((file) => productImages.has(file.id) || used.some((item) => item.thumbnail === file.id || item.content.includes(file.url.replace(/\.[a-z0-9]+$/i, ""))));
  const fileIds = new Map<string, string>();
  const urlMap = new Map<string, string>();
  if (options.media) {
    const folder = todayFolder();
    for (const [index, file] of wanted.slice(0, 500).entries()) {
      progress("attachments", `Importing Attachments/Media (${index + 1} of ${Math.min(wanted.length, 500)})...`, 35 + Math.round((index / Math.max(1, wanted.length)) * 35));
      try {
        const saved = await saveUpload(await download(file.url), folder, uploadedBy);
        fileIds.set(file.id, saved.id);
        urlMap.set(file.url, saved.url);
        count("attachments").created++;
      } catch (error) {
        fail("attachments", `${file.url}: ${(error as Error).message}`);
      }
    }
    if (wanted.length > 500) (result.errors.attachments ??= []).push(`Only the first 500 of ${wanted.length} files were downloaded.`);
  }

  /** Points old media addresses (also WordPress's resized copies "-300x200") at the new files. */
  const rewrite = (html: string) => {
    let out = html;
    for (const [oldUrl, newUrl] of urlMap) {
      const stem = oldUrl.replace(/\.([a-z0-9]+)$/i, "");
      const ext = oldUrl.match(/\.([a-z0-9]+)$/i)?.[1] ?? "";
      out = out.split(oldUrl).join(newUrl);
      if (ext) out = out.replace(new RegExp(`${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-\\d+x\\d+\\.${ext}`, "g"), newUrl);
    }
    return richText(wpContent(out));
  };
  const date = (item: WpItem) => {
    const parsed = Date.parse(item.date.includes("T") ? item.date : `${item.date.replace(" ", "T")}Z`);
    return Number.isFinite(parsed) && !item.date.startsWith("0000") ? new Date(parsed) : new Date();
  };
  const excerpt = (item: WpItem) => plainText(item.excerpt || item.content).replace(/\s+/g, " ").slice(0, 300);

  progress("blogs", "Importing Blogs...", 75);
  for (const item of options.blogs ? data.posts : []) {
    const slug = toSlug(item.slug || item.title).slice(0, 100);
    try {
      if (!slug || !item.title.trim()) throw new Error("no title");
      if (await Blog.exists({ slug })) {
        count("blogs").skipped++;
        result.duplicateBlogs.push(slug);
        continue;
      }
      await new Blog({
        name: plainText(item.title).slice(0, 200),
        slug,
        content: rewrite(item.content),
        categories: item.categories.map((cat) => categoryIds.get(cat)).filter(Boolean),
        tags: item.tags.map((tag) => tagIds.get(tag)).filter(Boolean),
        featured_image: fileIds.get(item.thumbnail) ?? null,
        meta_description: excerpt(item),
        published_at: options.keepStatus && item.status === "publish" ? date(item) : null,
      }).save();
      count("blogs").created++;
    } catch (error) {
      fail("blogs", `${item.title || slug}: ${(error as Error).message}`);
    }
  }

  progress("pages", "Importing Pages...", 90);
  const statuses = await Status.find({ group: "content", slug: { $in: ["published", "draft"] } }).lean();
  const published = statuses.find((row) => row.slug === "published")?._id;
  const draft = statuses.find((row) => row.slug === "draft")?._id ?? published;
  // Child pages get nested slugs, like their WordPress address: about/team.
  const pageSlug = new Map(data.pages.map((item) => [item.id, toSlug(item.slug || item.title)]));
  const fullSlug = (item: WpItem): string => {
    const parts = [pageSlug.get(item.id) ?? ""];
    let parent = data.pages.find((other) => other.id === item.parent);
    for (let depth = 0; parent && depth < 5; depth++) {
      parts.unshift(pageSlug.get(parent.id) ?? "");
      const next = parent.parent;
      parent = data.pages.find((other) => other.id === next);
    }
    return toSlug(parts.filter(Boolean).join("/"), true).slice(0, 100);
  };
  for (const item of options.pages ? data.pages : []) {
    const slug = fullSlug(item);
    try {
      if (!slug || !item.title.trim()) throw new Error("no title");
      if (!draft) throw new Error("the content statuses are missing (Master → Status)");
      if (await Page.exists({ slug })) {
        count("pages").skipped++;
        result.duplicatePages.push(slug);
        continue;
      }
      await new Page({
        name: plainText(item.title).slice(0, 200),
        slug: await uniqueSlug(Page, slug),
        content: rewrite(item.content),
        featured_image: fileIds.get(item.thumbnail) ?? null,
        meta_description: excerpt(item),
        status: options.keepStatus && item.status === "publish" ? published : draft,
        published_at: options.keepStatus && item.status === "publish" ? date(item) : null,
      }).save();
      count("pages").created++;
    } catch (error) {
      fail("pages", `${item.title || slug}: ${(error as Error).message}`);
    }
  }
  if (options.products) await importWooProducts(data, options, rewrite, fileIds, count, fail, progress);
  progress("completed", "Import Completed!", 100);
  return result;
}

const money = (value: string) => {
  const number = Number(String(value ?? "").replace(/[^\d.]/g, ""));
  return value && Number.isFinite(number) ? Math.round(number * 100) / 100 : null;
};
/** The first sentences of a description, when the product has no short description. */
const firstWords = (html: string, fallback: string) => {
  const words = plainText(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
  return words ? (words.length > 250 ? `${words.slice(0, 247).replace(/\s+\S*$/, "")}...` : words) : fallback;
};

/** WooCommerce: product categories (parents first), brands, then the products with their variations. */
async function importWooProducts(
  data: WpExport,
  options: ImportOptions,
  rewrite: (html: string) => string,
  fileIds: Map<string, string>,
  count: (key: string) => { created: number; skipped: number; failed: number },
  fail: (key: string, message: string) => void,
  progress: Progress,
) {
  const [{ saveProduct }, { Brand }, { Product }, { getSite }] = await Promise.all([import("@/lib/store/products"), import("@/models/Brand"), import("@/models/Product"), import("@/lib/site")]);
  const site = await getSite();
  if (site?.type !== "ecommerce") {
    fail("products", "This website is not a store (Settings → Website type), so products were not imported.");
    return;
  }
  progress("productCategories", "Importing Product Categories...", 92);
  const categoryIds = new Map<string, string>();
  const pending = [...data.productCategories];
  for (let round = 0; round < 10 && pending.length; round++) {
    for (const term of [...pending]) {
      if (term.parent && !categoryIds.has(term.parent) && pending.some((other) => other.slug === term.parent)) continue;
      pending.splice(pending.indexOf(term), 1);
      try {
        const existing = await Category.findOne({ type: "product", $or: [{ slug: toSlug(term.slug) }, { name: term.name }] }).lean();
        if (existing) {
          categoryIds.set(term.slug, String(existing._id));
          count("productCategories").skipped++;
          continue;
        }
        const slug = await uniqueSlug(Category, toSlug(term.slug) || toSlug(term.name) || "category");
        const doc = await new Category({ name: plainText(term.name).slice(0, 150) || slug, slug, type: "product", parent: term.parent ? (categoryIds.get(term.parent) ?? null) : null }).save();
        categoryIds.set(term.slug, String(doc._id));
        count("productCategories").created++;
      } catch (error) {
        fail("productCategories", `${term.name}: ${(error as Error).message}`);
      }
    }
  }
  progress("products", "Importing Products...", 96);
  const brandIds = new Map<string, string>();
  const timeZone = site.timezone ?? "UTC";
  for (const item of data.products) {
    const label = item.title || item.slug;
    try {
      const slug = toSlug(item.slug || item.title).slice(0, 100);
      if (!slug || !item.title.trim()) throw new Error("no title");
      if (await Product.exists({ slug, deleted_at: null })) {
        count("products").skipped++;
        continue;
      }
      let brand = "";
      if (item.brand) {
        if (!brandIds.has(item.brand.toLowerCase())) {
          const found = (await Brand.findOne({ name: item.brand }).lean()) ?? (await new Brand({ name: plainText(item.brand).slice(0, 100), slug: await uniqueSlug(Brand, toSlug(item.brand) || "brand") }).save());
          brandIds.set(item.brand.toLowerCase(), String(found._id));
        }
        brand = brandIds.get(item.brand.toLowerCase()) ?? "";
      }
      const variant = (row: WpProduct, name: string, options: Record<string, string>) => {
        const regular = money(row.regularPrice) ?? money(row.price);
        const sale = money(row.salePrice);
        if (regular === null) throw new Error(`${name ? `variation ${name}: ` : ""}no price`);
        return {
          name,
          options,
          sku: row.sku.slice(0, 64),
          barcode: "",
          price: regular,
          sale_price: sale !== null && sale < regular ? sale : "",
          track: row.manageStock,
          quantity: row.manageStock ? Math.max(0, Math.trunc(Number(row.stock) || 0)) : "",
          weight: row.weight,
          length: row.length,
          width: row.width,
          height: row.height,
          image: fileIds.get(row.thumbnail) ?? "",
        };
      };
      const own = data.variations.filter((row) => row.parent === item.id);
      const variable = item.type === "variable" && own.length > 0;
      const variants = variable ? own.map((row) => variant(row, Object.values(row.options).join(" / ") || row.title, row.options)) : [variant(item, "", {})];
      const attributes = variable
        ? [...new Set(own.flatMap((row) => Object.keys(row.options)))].slice(0, 5).map((name) => ({ name, values: [...new Set(own.map((row) => row.options[name]).filter(Boolean))] }))
        : [];
      const description = rewrite(item.content);
      const saved = await saveProduct(
        {
          id: "",
          name: plainText(item.title).slice(0, 200),
          slug,
          type: variable ? "variable" : "simple",
          short_description: `<p>${firstWords(item.excerpt || item.content, item.title).replace(/[<>&]/g, "")}</p>`,
          description,
          status: options.keepStatus && item.status === "publish" ? "published" : "draft",
          published_at: "",
          categories: item.categories.map((cat) => categoryIds.get(cat)).filter((id): id is string => Boolean(id)),
          tags: item.tags.map((name) => `new:${plainText(name).slice(0, 100)}`),
          brand,
          featured_image: fileIds.get(item.thumbnail) ?? "",
          gallery: item.gallery.map((id) => fileIds.get(id)).filter((id): id is string => Boolean(id)),
          attributes,
          variants,
          taxable: item.taxable,
          tax_rate: "",
          featured: item.featured,
          hot: false,
          trending: false,
          recommended: false,
          related_products: [],
          requires_shipping: !item.virtual,
          is_digital: false,
          digital_file: "",
          download_limit: "",
          download_days: "",
          meta_title: plainText(item.seoTitle).replace(/%%\w+%%/g, "").trim().slice(0, 200),
          meta_keywords: "",
          meta_description: plainText(item.seoDescription).replace(/%%\w+%%/g, "").trim().slice(0, 300),
          advanced: { focus_keyword: "", robots_meta: "index, follow", canonical_url: "", schema_markup: "" },
          warehouse: "",
        },
        { name: "WordPress import" },
        timeZone,
      );
      if (!saved.ok) throw new Error(saved.error ?? Object.values(saved.fieldErrors ?? {})[0] ?? "could not be saved");
      count("products").created++;
    } catch (error) {
      fail("products", `${label}: ${(error as Error).message}`);
    }
  }
}

