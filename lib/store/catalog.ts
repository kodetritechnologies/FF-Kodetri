import "server-only";
import { connectDb } from "@/lib/db";
import { publicCustomFieldsBatch } from "@/lib/custom-fields/server";
import { mediaUrl } from "@/lib/files";
import { siteCached } from "@/lib/site/site-cache";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { File as FileModel } from "@/models/File";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { effectivePrice } from "./stock";

/**
 * What the shop shows: published products whose publish date has come (never drafts), and never a
 * digital product past its expiry date, even before the hourly job sets it to draft.
 * Both "one of" conditions sit in $and; callers adding their own add to that list, never replace it.
 */
export const publicProductFilter = (now: Date) => ({
  deleted_at: null,
  status: "published" as const,
  $and: [{ $or: [{ published_at: null }, { published_at: { $lte: now } }] }, { $or: [{ expiry_date: null }, { expiry_date: { $gt: now } }] }] as Record<string, unknown>[],
});

export interface ShopCard {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  priceMin: number;
  priceMax: number;
  /** Highest MRP, shown struck through when on sale. */
  mrp: number;
  onSale: boolean;
  inStock: boolean;
  variable: boolean;
  badges: string[];
  brand: string;
  shortDescription?: string;
  categories?: Array<{ name: string; slug: string }>;
  customFields?: Record<string, string | number | string[]>;
}

export interface ShopQuery {
  q?: string;
  category?: string;
  brand?: string;
  min?: number;
  max?: number;
  sort?: "newest" | "price_asc" | "price_desc" | "name";
  inStock?: boolean;
  flag?: "featured" | "hot" | "trending" | "recommended";
  onSale?: boolean;
  /** Variant options that must match, e.g. { Color: "Red", Size: "M" }. */
  attributes?: Record<string, string>;
  page?: number;
  limit?: number;
}

const SORTS = { newest: { published_at: -1, _id: -1 }, price_asc: { price_min: 1, _id: 1 }, price_desc: { price_max: -1, _id: 1 }, name: { name: 1, _id: 1 } } as const;

async function images(ids: unknown[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter(Boolean).map(String))];
  if (!wanted.length) return new Map();
  return new Map((await FileModel.find({ _id: { $in: wanted } }).select("path").lean()).map((file) => [String(file._id), mediaUrl(file.path)]));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- lean product rows
async function toCards(rows: any[]): Promise<ShopCard[]> {
  const catIds = [...new Set(rows.flatMap((row) => (row.categories ?? []).map(String)))];
  const [files, brands, variants, categories, customFieldsList] = await Promise.all([
    images(rows.map((row) => row.featured_image)),
    Brand.find({ _id: { $in: rows.map((row) => row.brand).filter(Boolean) } }).select("name").lean(),
    ProductVariant.find({ product: { $in: rows.map((row) => row._id) } }).select("product price sale_price").lean(),
    catIds.length ? Category.find({ _id: { $in: catIds } }).select("name slug").lean() : Promise.resolve([]),
    publicCustomFieldsBatch("products", rows.map((row) => (row.custom_fields ?? {}) as Record<string, unknown>)),
  ]);
  const brandName = new Map(brands.map((brand) => [String(brand._id), brand.name]));
  const catById = new Map(categories.map((cat) => [String(cat._id), { name: cat.name, slug: cat.slug }]));
  return rows.map((row, index) => ({
    id: String(row._id),
    name: row.name,
    slug: row.slug,
    image: row.featured_image ? (files.get(String(row.featured_image)) ?? null) : null,
    priceMin: row.price_min,
    priceMax: row.price_max,
    mrp: Math.max(0, ...variants.filter((variant) => String(variant.product) === String(row._id)).map((variant) => variant.price)),
    onSale: row.on_sale,
    inStock: row.stock === null || row.stock > 0,
    variable: row.type === "variable",
    badges: [row.featured && "Featured", row.hot && "Hot", row.trending && "Trending", row.recommended && "Recommended"].filter(Boolean) as string[],
    brand: row.brand ? (brandName.get(String(row.brand)) ?? "") : "",
    shortDescription: row.short_description ?? "",
    categories: (row.categories ?? []).map((id: unknown) => catById.get(String(id))).filter((c: unknown): c is { name: string; slug: string } => Boolean(c)),
    customFields: customFieldsList[index] ?? {},
  }));
}

/** A page of the shop, with the filters applied. */
/** Category ids with all their sub-categories, at every level. */
export async function withSubCategories(ids: unknown[]): Promise<unknown[]> {
  const all = [...ids];
  let level = ids;
  for (let depth = 0; depth < 8 && level.length; depth++) {
    const rows: Array<{ _id: unknown }> = await Category.find({ parent: { $in: level as never[] }, type: "product" }).select("_id").lean();
    level = rows.map((row) => row._id).filter((id) => !all.some((known) => String(known) === String(id)));
    all.push(...level);
  }
  return all;
}

/** A few products picked at random (from a category, when given), for "you may also like" lists. */
export function randomShopCards(now: Date, options: { category?: string; limit?: number }): Promise<ShopCard[]> {
  return siteCached(`shop-random:${JSON.stringify(options)}:${Math.floor(Date.now() / 60_000)}`, async () => {
    await connectDb();
    const filter: Record<string, unknown> = { ...publicProductFilter(now) };
    if (options.category) {
      const found = await Category.find({ slug: { $in: options.category.split(",").slice(0, 20) }, type: "product" }).select("_id").lean();
      filter.categories = { $in: await withSubCategories(found.map((row) => row._id)) };
    }
    const limit = Math.min(24, Math.max(1, options.limit ?? 6));
    const picked = await Product.aggregate<{ _id: unknown }>([{ $match: filter }, { $sample: { size: limit } }, { $project: { _id: 1 } }]);
    const rows = await Product.find({ _id: { $in: picked.map((row) => row._id) } }).lean();
    return toCards(rows);
  });
}

export function listShop(now: Date, query: ShopQuery): Promise<{ items: ShopCard[]; total: number; page: number; pages: number }> {
  return siteCached(`shop:${JSON.stringify(query)}`, async () => {
    await connectDb();
    const filter: Record<string, unknown> = { ...publicProductFilter(now) };
    if (query.category) {
      // "a,b" means either category. A category also shows the products of its sub-categories.
      const found = await Category.find({ slug: { $in: query.category.split(",").slice(0, 20) }, type: "product" }).select("_id").lean();
      filter.categories = { $in: await withSubCategories(found.map((row) => row._id)) };
    }
    if (query.brand) {
      const brand = await Brand.findOne({ slug: query.brand }).select("_id").lean();
      filter.brand = brand?._id ?? null;
      if (!brand) filter._id = null;
    }
    // Extra "one of" conditions go in $and: the publish filter already uses $or.
    const and: Record<string, unknown>[] = [];
    if (query.q) {
      const pattern = query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      and.push({ $or: [{ name: { $regex: pattern, $options: "i" } }, { meta_keywords: { $regex: pattern, $options: "i" } }] });
    }
    if (typeof query.min === "number" && Number.isFinite(query.min)) filter.price_max = { $gte: query.min };
    if (typeof query.max === "number" && Number.isFinite(query.max)) filter.price_min = { $lte: query.max };
    if (query.inStock) and.push({ $or: [{ stock: null }, { stock: { $gt: 0 } }] });
    if (and.length) filter.$and = [...((filter.$and as Record<string, unknown>[] | undefined) ?? []), ...and];
    if (query.flag) filter[query.flag] = true;
    const wanted = Object.entries(query.attributes ?? {}).filter(([name, value]) => name && value).slice(0, 5);
    if (wanted.length) {
      // Products with a variant that has every chosen option (case of the value ignored).
      const match = Object.fromEntries(wanted.map(([name, value]) => [`options.${name.replace(/[.$]/g, "")}`, { $regex: `^${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" }]));
      const ids = await ProductVariant.distinct("product", match);
      filter.$and = [...((filter.$and as Record<string, unknown>[] | undefined) ?? []), { _id: { $in: ids } }];
    }
    if (query.onSale) filter.on_sale = true;
    const limit = Math.min(48, Math.max(1, query.limit ?? 12));
    const total = await Product.countDocuments(filter);
    const pages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(Math.max(1, query.page ?? 1), pages);
    const rows = await Product.find(filter)
      .sort(SORTS[query.sort ?? "newest"] ?? SORTS.newest)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    return { items: await toCards(rows), total, page, pages };
  });
}

/** Product categories and brands that have products in the shop, for the filters. */
export function shopFilters(now: Date) {
  return siteCached("shop:filters", async () => {
    await connectDb();
    const base = publicProductFilter(now);
    const [categoryCounts, brandCounts, prices] = await Promise.all([
      Product.aggregate<{ _id: unknown; n: number }>([{ $match: base }, { $unwind: "$categories" }, { $group: { _id: "$categories", n: { $sum: 1 } } }]),
      Product.aggregate<{ _id: unknown; n: number }>([{ $match: { ...base, brand: { $ne: null } } }, { $group: { _id: "$brand", n: { $sum: 1 } } }]),
      Product.aggregate<{ min: number; max: number }>([{ $match: base }, { $group: { _id: null, min: { $min: "$price_min" }, max: { $max: "$price_max" } } }]),
    ]);
    const [categories, brands] = await Promise.all([
      Category.find({ _id: { $in: categoryCounts.map((row) => row._id) } }).select("name slug parent").sort({ name: 1 }).lean(),
      Brand.find({ _id: { $in: brandCounts.map((row) => row._id) } }).select("name slug").sort({ name: 1 }).lean(),
    ]);
    const count = (rows: Array<{ _id: unknown; n: number }>, id: unknown) => rows.find((row) => String(row._id) === String(id))?.n ?? 0;
    return {
      categories: categories.map((row) => ({ name: row.name, slug: row.slug, count: count(categoryCounts, row._id) })),
      brands: brands.map((row) => ({ name: row.name, slug: row.slug, count: count(brandCounts, row._id) })),
      price: { min: Math.floor(prices[0]?.min ?? 0), max: Math.ceil(prices[0]?.max ?? 0) },
    };
  });
}

export interface ShopVariant {
  id: string;
  name: string;
  options: Record<string, string>;
  price: number;
  mrp: number;
  sku: string;
  /** null: unlimited. */
  stock: number | null;
  image: string | null;
}

export interface ShopProduct extends ShopCard {
  shortDescription: string;
  description: string;
  gallery: string[];
  attributes: Array<{ name: string; values: string[] }>;
  variants: ShopVariant[];
  categories: Array<{ name: string; slug: string }>;
  brandSlug: string;
  isDigital: boolean;
  related: ShopCard[];
  metaTitle: string;
  metaDescription: string;
  metaKeywords: string;
  robots: string;
  canonical: string;
  schema: string;
  updatedAt: string;
}

/** One product page, or null when it is not in the shop. */
export function getShopProduct(slug: string, now: Date): Promise<ShopProduct | null> {
  return siteCached(`product:${slug.toLowerCase()}`, async () => {
    await connectDb();
    const row = await Product.findOne({ ...publicProductFilter(now), slug: slug.toLowerCase() }).lean();
    if (!row) return null;
    const [variants, card, categories, brand, related] = await Promise.all([
      ProductVariant.find({ product: row._id }).sort({ position: 1 }).lean(),
      toCards([row]),
      Category.find({ _id: { $in: row.categories } }).select("name slug").lean(),
      row.brand ? Brand.findById(row.brand).select("slug").lean() : null,
      Product.find({ ...publicProductFilter(now), _id: { $in: row.related_products ?? [] } }).limit(8).lean(),
    ]);
    const files = await images([...(row.gallery ?? []), ...variants.map((variant) => variant.image)]);
    return {
      ...card[0],
      shortDescription: row.short_description,
      description: row.description,
      gallery: (row.gallery ?? []).map((id) => files.get(String(id))).filter((url): url is string => !!url),
      attributes: (row.attributes ?? []).map((attribute) => ({ name: attribute.name ?? "", values: attribute.values ?? [] })),
      variants: variants.map((variant) => ({
        id: String(variant._id),
        name: variant.name,
        options: (variant.options ?? {}) as Record<string, string>,
        price: effectivePrice(variant),
        mrp: variant.price,
        sku: variant.sku,
        stock: variant.track_stock ? variant.stock : null,
        image: variant.image ? (files.get(String(variant.image)) ?? null) : null,
      })),
      categories: categories.map((category) => ({ name: category.name, slug: category.slug })),
      brandSlug: brand?.slug ?? "",
      isDigital: row.is_digital,
      related: await toCards(related),
      metaTitle: row.meta_title,
      metaDescription: row.meta_description,
      metaKeywords: row.meta_keywords,
      robots: row.robots_meta || "index, follow",
      canonical: row.canonical_url,
      schema: row.schema_markup,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  });
}

/** Shop cards of chosen products (wishlist), in the given order, leaving out those not on sale. */
export async function shopCardsByIds(ids: string[], now: Date): Promise<ShopCard[]> {
  if (!ids.length) return [];
  await connectDb();
  const rows = await Product.find({ ...publicProductFilter(now), _id: { $in: ids } }).lean();
  const cards = await toCards(rows);
  return ids.map((id) => cards.find((card) => card.id === id)).filter((card): card is ShopCard => !!card);
}
