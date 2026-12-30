import "server-only";
import { publicCustomFieldsBatch } from "@/lib/custom-fields/server";
import { getDefaultCurrency } from "@/lib/currency";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { themeModuleRows } from "@/lib/modules/site";
import { listWebsitePlans, type WebsitePlanDTO } from "@/lib/platform/plans";
import { getSite } from "@/lib/site";
import { getFaq, getSlider, listPublicBlogs } from "@/lib/site/content";
import { siteCached } from "@/lib/site/site-cache";
import { publicProductFilter } from "@/lib/store/catalog";
import { effectivePrice } from "@/lib/store/stock";
import { getThemeGlobals } from "@/lib/theme/globals";
import type { ThemeDataConfig } from "@/lib/theme/types";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { File as FileModel } from "@/models/File";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";

export interface ThemeDbProduct {
  id: string;
  name: string;
  slug: string;
  type: "simple" | "variable";
  shortDescription: string;
  description: string;
  priceMin: number;
  priceMax: number;
  mrp: number;
  onSale: boolean;
  inStock: boolean;
  image: string | null;
  gallery: string[];
  attributes: Array<{ name: string; values: string[] }>;
  variants: Array<{
    id: string;
    name: string;
    options: Record<string, string>;
    price: number;
    mrp: number;
    sku: string;
    stock: number | null;
    image: string | null;
  }>;
  categories: Array<{ name: string; slug: string }>;
  brand: string;
  badges: string[];
  flags: { featured: boolean; hot: boolean; trending: boolean; recommended: boolean };
  customFields: Record<string, string | number | string[]>;
}

export interface ThemeDataPayload {
  themeId: string;
  products?: ThemeDbProduct[];
  modules?: Record<string, Array<Record<string, string>>>;
  faqs?: Record<string, { slug: string; title: string; items: Array<{ question: string; answer: string }> }>;
  sliders?: Record<string, { slug: string; name: string; slides: unknown[] }>;
  blogs?: unknown[];
  categories?: Array<{ name: string; slug: string; type: string; description: string; image: string | null }>;
  brands?: Array<{ name: string; slug: string; image: string | null }>;
  plans?: WebsitePlanDTO[];
  site?: {
    name: string;
    type: string;
    currency: { code: string; symbol: string; name: string };
    globals: Record<string, unknown>;
  };
}

async function loadThemeProducts(
  now: Date,
  opts: { limit?: number; category?: string; includeVariants?: boolean },
): Promise<ThemeDbProduct[]> {
  return siteCached(`theme-data:products:${JSON.stringify(opts)}`, async () => {
    await connectDb();
    const filter: Record<string, unknown> = { ...publicProductFilter(now) };
    if (opts.category) {
      const cat = await Category.findOne({ slug: opts.category.toLowerCase(), type: "product" })
        .select("_id")
        .lean();
      if (!cat) return [];
      filter.categories = cat._id;
    }

    const limit = Math.min(200, Math.max(1, opts.limit ?? 100));
    const rows = await Product.find(filter)
      .sort({ featured: -1, published_at: 1, created_at: 1, _id: 1 })
      .limit(limit)
      .lean();
    if (rows.length === 0) return [];

    const productIds = rows.map((r) => r._id);
    const catIds = [...new Set(rows.flatMap((r) => (r.categories ?? []).map(String)))];
    const brandIds = [...new Set(rows.map((r) => r.brand).filter(Boolean).map(String))];

    const [variants, cats, brands, customFieldsList] = await Promise.all([
      ProductVariant.find({ product: { $in: productIds } })
        .sort({ position: 1 })
        .lean(),
      catIds.length
        ? Category.find({ _id: { $in: catIds } }).select("name slug").lean()
        : Promise.resolve([]),
      brandIds.length
        ? Brand.find({ _id: { $in: brandIds } }).select("name").lean()
        : Promise.resolve([]),
      publicCustomFieldsBatch(
        "products",
        rows.map((r) => (r.custom_fields ?? {}) as Record<string, unknown>),
      ),
    ]);

    const fileIds = [
      ...new Set(
        [
          ...rows.map((r) => r.featured_image),
          ...rows.flatMap((r) => r.gallery ?? []),
          ...(opts.includeVariants !== false ? variants.map((v) => v.image) : []),
        ]
          .filter(Boolean)
          .map(String),
      ),
    ];
    const files = fileIds.length
      ? await FileModel.find({ _id: { $in: fileIds } }).select("path").lean()
      : [];
    const fileUrl = new Map(files.map((f) => [String(f._id), mediaUrl(f.path)]));
    const catMap = new Map(cats.map((c) => [String(c._id), { name: c.name, slug: c.slug }]));
    const brandMap = new Map(brands.map((b) => [String(b._id), b.name]));

    return rows.map((row, idx) => {
      const pVars = variants.filter((v) => String(v.product) === String(row._id));
      const mrp = Math.max(0, ...pVars.map((v) => v.price));
      return {
        id: String(row._id),
        name: row.name,
        slug: row.slug,
        type: row.type === "variable" ? "variable" : "simple",
        shortDescription: row.short_description ?? "",
        description: row.description ?? "",
        priceMin: row.price_min,
        priceMax: row.price_max,
        mrp,
        onSale: Boolean(row.on_sale),
        inStock: row.stock === null || (row.stock ?? 1) > 0,
        image: row.featured_image ? (fileUrl.get(String(row.featured_image)) ?? null) : null,
        gallery: (row.gallery ?? [])
          .map((id) => fileUrl.get(String(id)))
          .filter((u): u is string => Boolean(u)),
        attributes: (row.attributes ?? []).map((a) => ({
          name: a.name ?? "",
          values: Array.isArray(a.values) ? a.values : [],
        })),
        variants:
          opts.includeVariants === false
            ? []
            : pVars.map((v) => ({
                id: String(v._id),
                name: v.name,
                options: (v.options ?? {}) as Record<string, string>,
                price: effectivePrice(v),
                mrp: v.price,
                sku: v.sku ?? "",
                stock: v.track_stock ? v.stock : null,
                image: v.image ? (fileUrl.get(String(v.image)) ?? null) : null,
              })),
        categories: (row.categories ?? [])
          .map((id) => catMap.get(String(id)))
          .filter((c): c is { name: string; slug: string } => Boolean(c)),
        brand: row.brand ? (brandMap.get(String(row.brand)) ?? "") : "",
        badges: [
          row.featured && "Featured",
          row.hot && "Hot",
          row.trending && "Trending",
          row.recommended && "Recommended",
        ].filter(Boolean) as string[],
        flags: {
          featured: Boolean(row.featured),
          hot: Boolean(row.hot),
          trending: Boolean(row.trending),
          recommended: Boolean(row.recommended),
        },
        customFields: customFieldsList[idx] ?? {},
      };
    });
  });
}

/** Loads every DB collection declared in `theme.json -> data` in parallel for SSR + client hydration. */
export async function loadThemeDataPayload(
  themeId: string,
  config: ThemeDataConfig | undefined,
  now: Date,
): Promise<ThemeDataPayload | null> {
  if (!config) return null;
  const payload: ThemeDataPayload = { themeId };
  const tasks: Array<Promise<void>> = [];

  if (config.products) {
    const opts = typeof config.products === "object" ? config.products : {};
    tasks.push(
      loadThemeProducts(now, opts).then((items) => {
        payload.products = items;
      }),
    );
  }

  if (Array.isArray(config.modules) && config.modules.length > 0) {
    payload.modules = {};
    for (const slug of config.modules) {
      const cleanSlug = slug.trim().toLowerCase();
      if (!cleanSlug) continue;
      tasks.push(
        themeModuleRows(cleanSlug, 100, { sort: "order" }).then((rows) => {
          payload.modules![cleanSlug] = rows ?? [];
        }),
      );
    }
  }

  if (Array.isArray(config.faqs) && config.faqs.length > 0) {
    payload.faqs = {};
    for (const slug of config.faqs) {
      const cleanSlug = slug.trim().toLowerCase();
      if (!cleanSlug) continue;
      tasks.push(
        getFaq(cleanSlug).then((faq) => {
          if (faq) payload.faqs![cleanSlug] = faq;
        }),
      );
    }
  }

  if (Array.isArray(config.sliders) && config.sliders.length > 0) {
    payload.sliders = {};
    for (const slug of config.sliders) {
      const cleanSlug = slug.trim().toLowerCase();
      if (!cleanSlug) continue;
      tasks.push(
        getSlider(cleanSlug).then((slider) => {
          if (slider) payload.sliders![cleanSlug] = { ...slider, slug: cleanSlug };
        }),
      );
    }
  }

  if (config.blogs) {
    const limit = typeof config.blogs === "object" ? Math.min(24, config.blogs.limit ?? 12) : 12;
    tasks.push(
      listPublicBlogs(now, { limit }).then((res) => {
        payload.blogs = res.items;
      }),
    );
  }

  if (config.categories) {
    const types = Array.isArray(config.categories)
      ? config.categories.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
      : typeof config.categories === "string"
        ? [config.categories.trim().toLowerCase()].filter(Boolean)
        : ["product"];
    tasks.push(
      siteCached(`theme-data:cats:${types.join(",")}`, async () => {
        await connectDb();
        const cats = await Category.find(types.length > 1 ? { type: { $in: types } } : { type: types[0] ?? "product" })
          .sort({ name: 1 })
          .lean();
        const fIds = cats.map((c) => c.featured_image).filter(Boolean);
        const files = fIds.length ? await FileModel.find({ _id: { $in: fIds } }).select("path").lean() : [];
        const urls = new Map(files.map((f) => [String(f._id), mediaUrl(f.path)]));
        return cats.map((c) => ({
          name: c.name,
          slug: c.slug,
          type: c.type,
          description: "",
          image: c.featured_image ? (urls.get(String(c.featured_image)) ?? null) : null,
        }));
      }).then((rows) => {
        payload.categories = rows;
      }),
    );
  }

  if (config.brands) {
    tasks.push(
      siteCached("theme-data:brands", async () => {
        await connectDb();
        const brands = await Brand.find({}).sort({ name: 1 }).lean();
        const fIds = brands.map((b) => b.featured_image).filter(Boolean);
        const files = fIds.length ? await FileModel.find({ _id: { $in: fIds } }).select("path").lean() : [];
        const urls = new Map(files.map((f) => [String(f._id), mediaUrl(f.path)]));
        return brands.map((b) => ({
          name: b.name,
          slug: b.slug,
          image: b.featured_image ? (urls.get(String(b.featured_image)) ?? null) : null,
        }));
      }).then((rows) => {
        payload.brands = rows;
      }),
    );
  }

  if (config.plans) {
    tasks.push(
      listWebsitePlans({ activeOnly: true })
        .then((plans) => {
          payload.plans = plans;
        })
        .catch(() => {
          payload.plans = [];
        }),
    );
  }

  if (config.site) {
    tasks.push(
      Promise.all([getSite(), getDefaultCurrency(), getThemeGlobals(themeId)]).then(
        ([site, currency, globals]) => {
          payload.site = {
            name: site?.name ?? "Website",
            type: site?.type ?? "informative",
            currency,
            globals,
          };
        },
      ),
    );
  }

  await Promise.all(tasks);
  return payload;
}

export function serializeThemeDataForHtml(payload: ThemeDataPayload | null): string {
  if (!payload) return "";
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}
