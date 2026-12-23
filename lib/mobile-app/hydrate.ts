import "server-only";
import { absolute, origin } from "@/lib/api-v1/handler";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { getModuleBySlug } from "@/lib/modules/load";
import { serializeRecords } from "@/lib/modules/api";
import { getFaq, getSlider, listPublicBlogs } from "@/lib/site/content";
import { requestNow } from "@/lib/site/now";
import { listShop, shopCardsByIds, publicProductFilter, type ShopCard, type ShopQuery } from "@/lib/store/catalog";
import { getSite } from "@/lib/site";
import { Category } from "@/models/Category";
import { Faq } from "@/models/Faq";
import { File } from "@/models/File";
import { ModuleRecord } from "@/models/ModuleRecord";
import { Product } from "@/models/Product";
import type { ScreenContent, Section } from "./widgets";

type Raw = Record<string, unknown>;

const card = (item: ShopCard) => ({ ...item, image: absolute(item.image) });
const picked = (value: unknown) => {
  const url = (value as { url?: string } | null)?.url;
  return url ? absolute(url) : null;
};

/**
 * Fills a screen's visible sections with what the app shows: products, categories, posts,
 * slides, questions and full image addresses. Hidden sections are left out.
 */
export async function hydrateScreen(content: ScreenContent, options: { store: boolean }) {
  await connectDb();
  const now = requestNow();
  const sections = await Promise.all(
    content.sections
      .filter((section) => section.visible)
      .map(async (section) => {
        try {
          return { ...section, content_json: { ...section.content_json, ...(await sectionData(section, now, options.store)) } };
        } catch {
          // One broken widget never takes the whole screen down.
          return { ...section, content_json: { ...section.content_json, error: true } };
        }
      }),
  );
  return { theme_color: content.theme_color, sections };
}

async function categoryImages(ids: unknown[]) {
  const files = await File.find({ _id: { $in: ids.filter(Boolean) } }).select("path").lean();
  return new Map(files.map((file) => [String(file._id), absolute(mediaUrl(file.path))]));
}

async function sectionData(section: Section, now: Date, store: boolean): Promise<Raw> {
  const c = section.content_json as Raw;
  switch (section.type) {
    case "slider": {
      const slider = c.slider_id ? await getSlider(String(c.slider_id)) : null;
      return { slider: slider ? { name: slider.name, slides: slider.slides.map((slide) => ({ ...slide, image: absolute(slide.image) })) } : null };
    }
    case "banner": {
      const banners = (c.banners as Array<Raw & { items: Raw[] }>).map((banner) => ({ ...banner, items: banner.items.map((item) => ({ ...item, image: picked(item.image) })) }));
      return { banners };
    }
    case "icon_button":
      return { columns: (c.columns as Raw[]).map((column) => ({ ...column, image: picked(column.image) })) };
    case "trust_badges":
      return { cards: (c.cards as Raw[]).map((item) => ({ ...item, image: picked(item.image) })) };
    case "blog": {
      const limit = Number(c.no_of_blog);
      let items: Awaited<ReturnType<typeof listPublicBlogs>>["items"] = [];
      if (c.blog_type === "blog_category") {
        const categories = await Category.find({ slug: { $in: c.category_ids as string[] }, type: "blog" }).select("_id").lean();
        const lists = await Promise.all(categories.map((category) => listPublicBlogs(now, { limit, categoryId: String(category._id) })));
        const seen = new Set<string>();
        items = lists
          .flatMap((list) => list.items)
          .filter((item) => !seen.has(item.id) && !!seen.add(item.id))
          .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
          .slice(0, limit);
      } else items = (await listPublicBlogs(now, { limit, featured: c.blog_type === "featured" })).items;
      return { blogs: items.map((item) => ({ id: item.id, title: item.name, slug: item.slug, excerpt: item.excerpt, image: absolute(item.image), date: item.publishedAt, url: `${origin()}/blog/${item.slug}` })) };
    }
    case "categories": {
      if (!store) return { categories: [] };
      const limit = c.view === "grid" ? Number(c.rows) * Number(c.columns) : Number(c.no_of_items);
      let rows: Array<{ _id: unknown; name: string; slug: string; featured_image?: unknown; parent?: unknown }> = [];
      if (c.category_type === "specific_category") {
        const order = c.category_ids as string[];
        rows = (await Category.find({ slug: { $in: order }, type: "product" }).lean()).sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
      } else if (c.category_type === "random_category") rows = await Category.aggregate([{ $match: { type: "product" } }, { $sample: { size: limit } }]);
      else if (c.category_type === "children") {
        const parent = await Category.findOne({ slug: String(c.parent), type: "product" }).select("_id").lean();
        rows = parent ? await Category.find({ parent: parent._id, type: "product" }).sort({ name: 1 }).limit(limit).lean() : [];
      } else rows = await Category.find({ parent: null, type: "product" }).sort({ name: 1 }).limit(limit).lean();
      rows = rows.slice(0, limit);
      const images = await categoryImages(rows.map((row) => row.featured_image));
      return { categories: rows.map((row) => ({ id: String(row._id), name: row.name, slug: row.slug, image: row.featured_image ? (images.get(String(row.featured_image)) ?? null) : null })) };
    }
    case "products": {
      if (!store) return { products: [], query: {} };
      const count = Number(c.count);
      const source = String(c.category_type);
      const flags: Record<string, ShopQuery["flag"]> = { featured_products: "featured", hot_products: "hot", trending_products: "trending", recommended_products: "recommended" };
      // The same filter the app sends to /api/v1/products for "View all" and endless scrolling.
      const query: Record<string, string> = {};
      if (source === "parent_category") query.category = String(c.parent);
      if (source === "specific_category") query.category = (c.category_ids as string[]).join(",");
      if (flags[source]) query.flag = flags[source]!;
      if (source === "discounted_products") query.on_sale = "1";
      let items: ShopCard[];
      if (source === "random_category") {
        const sample = await Product.aggregate<{ _id: unknown }>([{ $match: publicProductFilter(now) }, { $sample: { size: count } }, { $project: { _id: 1 } }]);
        items = await shopCardsByIds(sample.map((row) => String(row._id)), now);
      } else {
        const result = await listShop(now, { category: query.category, flag: flags[source], onSale: source === "discounted_products", limit: count, sort: "newest" });
        items = result.items;
      }
      return { products: items.map(card), query: source === "random_category" ? null : query };
    }
    case "price_filter": {
      return { currency: (await getSite())?.currency?.symbol ?? "" };
    }
    case "faq": {
      const limit = Number(c.no_of_faqs);
      if (c.faq_type === "specific_faq") {
        const faq = await getFaq(String((c.faq_id as { value?: string } | null)?.value ?? ""));
        return { faqs: faq?.items ?? [] };
      }
      const all = await Faq.find({ deleted_at: null }).select("question_answers").lean();
      let items = all.flatMap((faq) => faq.question_answers.map((item) => ({ question: item.ques, answer: item.ans })));
      if (c.faq_type === "random_faqs") items = items.map((item) => ({ item, key: Math.random() })).sort((a, b) => a.key - b.key).map((row) => row.item);
      return { faqs: items.slice(0, limit) };
    }
    case "formbuilder": {
      const slug = (c.form_id as { value?: string } | null)?.value;
      return { form_url: slug ? `${origin()}/api/v1/forms/${slug}` : null };
    }
    case "modulebuilder": {
      const def = await getModuleBySlug(String((c.module_id as { value?: string } | null)?.value ?? ""));
      if (!def) return { items: [] };
      const rows = await ModuleRecord.find({ module: def.id, deleted_at: null, ...(def.statusColumn ? { status: "active" } : {}) }).sort({ created_at: -1 }).limit(Number(c.item_count)).lean();
      const records = await serializeRecords(def, rows);
      return { module: { name: def.name, type: def.type }, items: records.map((record) => ({ id: record.id, url: (record as { url?: string }).url ?? null, ...summary(record.data) })) };
    }
    default:
      return {};
  }
}

const IMAGE = /\.(png|jpe?g|webp|gif|avif|svg)(\?|$)/i;

/** A title, a line of text and a picture from a record's values, whatever its fields are. */
function summary(data: Record<string, unknown>) {
  const flat: unknown[] = [];
  for (const value of Object.values(data)) flat.push(...(Array.isArray(value) ? value : [value]));
  const strings = flat.filter((value): value is string => typeof value === "string" && !!value.trim());
  const imageOf = (value: unknown) => (typeof value === "string" && IMAGE.test(value) ? value : value && typeof value === "object" && IMAGE.test(String((value as { url?: string }).url ?? "")) ? String((value as { url: string }).url) : null);
  const image = flat.map(imageOf).find(Boolean) ?? null;
  const words = strings.filter((value) => !/^https?:\/\//.test(value) && !IMAGE.test(value)).map((value) => value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  return { title: words[0] ?? "", text: (words.find((value, index) => index > 0 && value.length > 20) ?? words[1] ?? "").slice(0, 240), image: image ? absolute(image) : null };
}
