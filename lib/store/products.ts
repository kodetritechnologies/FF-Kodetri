import "server-only";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { resolveTags } from "@/lib/cms/taxonomy";
import { connectDb } from "@/lib/db";
import { zonedTime } from "@/lib/marketing/schedule";
import { plainText, richText } from "@/lib/security/sanitize";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { File as FileModel } from "@/models/File";
import { Inventory } from "@/models/Inventory";
import { Product, PRODUCT_STATUSES, type ProductStatus } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Warehouse } from "@/models/Warehouse";
import { adjustStock, defaultWarehouse, syncProduct } from "./stock";

/** What the product form sends (lists already parsed from JSON). */
export interface VariantInput {
  id?: string;
  name: string;
  options: Record<string, string>;
  sku: string;
  barcode: string;
  price: string | number;
  sale_price: string | number;
  /** Stock is counted (false: unlimited). Missing: counted when a quantity is given. */
  track?: boolean;
  /** The starting stock (new variants only). */
  quantity: string | number;
  weight: string | number;
  length: string | number;
  width: string | number;
  height: string | number;
  image: string;
}

export interface ProductInput {
  id: string;
  name: string;
  slug: string;
  type: string;
  short_description: string;
  description: string;
  status: string;
  /** "YYYY-MM-DDTHH:MM" in the site's time zone, or empty. */
  published_at: string;
  categories: string[];
  tags: string[];
  brand: string;
  featured_image: string;
  gallery: string[];
  attributes: Array<{ name: string; values: string[] }>;
  variants: VariantInput[];
  taxable: boolean;
  tax_rate: string;
  featured: boolean;
  hot: boolean;
  trending: boolean;
  recommended: boolean;
  related_products: string[];
  requires_shipping: boolean;
  is_digital: boolean;
  digital_file: string;
  download_limit: string;
  download_days: string;
  /** Digital products: "YYYY-MM-DDTHH:MM" in the site's time zone after which it is no longer sold, or empty. */
  expiry_date?: string;
  meta_title: string;
  meta_keywords: string;
  meta_description: string;
  /** Focus keyword, robots, canonical address and schema markup, already checked. */
  advanced: { focus_keyword: string; robots_meta: string; canonical_url: string; schema_markup: string };
  custom_fields?: Record<string, unknown>;
  warehouse: string;
}

export type SaveResult = { ok: true; id: string; created: boolean; warning?: string } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);
const money = (value: unknown): number | null => {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) / 100 : NaN;
};
const count = (value: unknown): number | null => {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : NaN;
};
const measure = (value: unknown) => {
  const number = money(value);
  return number === null || Number.isNaN(number) || number < 0 ? null : number;
};

async function existingIds(model: typeof FileModel | typeof Category | typeof Product, ids: string[], extra: Record<string, unknown> = {}): Promise<string[]> {
  const wanted = [...new Set(ids.filter(isId))];
  if (!wanted.length) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the three models share this query
  const rows = await (model as any).find({ _id: { $in: wanted }, ...extra }).select("_id").lean();
  const found = new Set(rows.map((row: { _id: unknown }) => String(row._id)));
  return wanted.filter((id) => found.has(id));
}

/** Checks and saves the product form: the product, its variants and (for new variants) their starting stock. */
export async function saveProduct(input: ProductInput, actor: { name: string }, timeZone: string): Promise<SaveResult> {
  const errors: Record<string, string> = {};
  const name = plainText(String(input.name ?? "")).slice(0, 200);
  if (!name) errors.name = "Product name is required.";
  const shortDescription = richText(String(input.short_description ?? "")).slice(0, 20_000);
  if (!plainText(shortDescription)) errors.short_description = "Short Description is required.";
  const type = input.type === "variable" ? "variable" : "simple";
  let status: ProductStatus = (PRODUCT_STATUSES as readonly string[]).includes(input.status) ? (input.status as ProductStatus) : "draft";

  let publishedAt: Date | null = null;
  if (input.published_at) {
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(input.published_at);
    if (!match) errors.published_at = "Enter a valid date and time.";
    else publishedAt = zonedTime(match[1], match[2], timeZone);
  }
  // A publish date in the future means "Coming Soon"; once it has passed, the product is live.
  if (status === "coming_soon" && !publishedAt) errors.published_at = "Publish Date is required for Coming Soon.";
  if (publishedAt && (status === "published" || status === "coming_soon")) status = publishedAt > new Date() ? "coming_soon" : "published";
  if (status === "published" && !publishedAt) publishedAt = new Date();

  const attributes = (Array.isArray(input.attributes) ? input.attributes : [])
    .map((attribute) => ({ name: plainText(String(attribute?.name ?? "")).slice(0, 50), values: [...new Set((Array.isArray(attribute?.values) ? attribute.values : []).map((value) => plainText(String(value)).slice(0, 50)).filter(Boolean))].slice(0, 50) }))
    .filter((attribute) => attribute.name && attribute.values.length)
    .slice(0, 5);

  const rawVariants = (Array.isArray(input.variants) ? input.variants : []).slice(0, type === "variable" ? 200 : 1);
  if (type === "variable" && rawVariants.length === 0) errors.variants = "Variable products must have at least one variant.";
  if (type === "simple" && rawVariants.length === 0) errors.price = "Price is required for simple products.";
  const variants = rawVariants.map((variant, index) => {
    const label = type === "simple" ? "" : ` at row ${index + 1}`;
    const price = money(variant.price);
    const sale = money(variant.sale_price);
    const quantity = count(variant.quantity);
    const variantName = type === "simple" ? name || "Default" : plainText(String(variant.name ?? "")).slice(0, 200);
    if (type === "variable" && !variantName) errors[`variant_${index}`] = `Variant${label} requires a name.`;
    if (price === null) errors[type === "simple" ? "price" : `variant_${index}`] = type === "simple" ? "Price is required for simple products." : `Variant${label} is missing a price.`;
    else if (Number.isNaN(price) || price < 0) errors[type === "simple" ? "price" : `variant_${index}`] = type === "simple" ? "Price must be a number." : `Variant price${label} must be a number.`;
    if (sale !== null && (Number.isNaN(sale) || sale < 0)) errors[type === "simple" ? "sale_price" : `variant_${index}`] = "Sale price must be a number.";
    else if (sale !== null && price !== null && sale > price) errors[type === "simple" ? "sale_price" : `variant_${index}`] = `Sale Price cannot be greater than MRP${label}.`;
    if (Number.isNaN(quantity)) errors[type === "simple" ? "quantity" : `variant_${index}`] = `Quantity${label} must be a whole number of 0 or more.`;
    const options: Record<string, string> = {};
    if (type === "variable" && variant.options && typeof variant.options === "object")
      for (const attribute of attributes) {
        const value = String((variant.options as Record<string, unknown>)[attribute.name] ?? "");
        if (attribute.values.includes(value)) options[attribute.name] = value;
      }
    return {
      id: isId(variant.id) ? variant.id : null,
      name: variantName,
      options,
      sku: plainText(String(variant.sku ?? "")).slice(0, 64),
      barcode: plainText(String(variant.barcode ?? "")).slice(0, 64),
      price: price ?? 0,
      sale_price: sale && sale > 0 ? sale : null,
      quantity,
      weight: measure(variant.weight),
      length: measure(variant.length),
      width: measure(variant.width),
      height: measure(variant.height),
      image: isId(variant.image) ? variant.image : null,
      track: typeof variant.track === "boolean" ? variant.track : quantity !== null,
    };
  });
  const skus = variants.map((variant) => variant.sku.toLowerCase()).filter(Boolean);
  if (new Set(skus).size !== skus.length) errors.variants = "Two variants have the same SKU.";

  const taxRate = input.tax_rate === "" || input.tax_rate === undefined ? null : Number(input.tax_rate);
  if (taxRate !== null && (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100)) errors.tax_rate = "Tax Rate must be between 0 and 100.";
  const downloadLimit = count(input.download_limit);
  const downloadDays = count(input.download_days);
  if (input.is_digital) {
    if (!isId(input.digital_file)) errors.digital_file = "Choose the file buyers download.";
    if (Number.isNaN(downloadLimit)) errors.download_limit = "Download Limit must be a whole number.";
    if (Number.isNaN(downloadDays)) errors.download_days = "Download days must be a whole number.";
  }
  let expiryDate: Date | null = null;
  if (input.is_digital && input.expiry_date) {
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(input.expiry_date);
    if (!match) errors.expiry_date = "Enter a valid expiry date and time.";
    else {
      expiryDate = zonedTime(match[1], match[2], timeZone);
      if (expiryDate <= new Date() && (status === "published" || status === "coming_soon")) errors.expiry_date = "The expiry date has passed. Choose a later date, clear it, or save the product as a draft.";
    }
  }
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors, error: Object.values(errors)[0] };

  await connectDb();
  const id = isId(input.id) ? input.id : "";
  const existing = id ? await Product.findOne({ _id: id, deleted_at: null }) : null;
  if (id && !existing) return { ok: false, error: "Product not found." };

  // SKUs must be unique across the store.
  if (skus.length) {
    const ownIds = variants.map((variant) => variant.id).filter(Boolean);
    const taken = await ProductVariant.findOne({ sku: { $in: variants.map((variant) => variant.sku).filter(Boolean) }, _id: { $nin: ownIds } }).select("sku").lean();
    if (taken) return { ok: false, fieldErrors: { variants: `The SKU "${taken.sku}" is used by another product.` }, error: `The SKU "${taken.sku}" is used by another product.` };
  }

  const slug = await uniqueSlug(Product, toSlug(String(input.slug || name)) || "product", id || undefined);
  const brand = isId(input.brand) && (await Brand.exists({ _id: input.brand })) ? input.brand : null;
  const fileIds = await existingIds(FileModel, [input.featured_image, ...(input.gallery ?? []), input.digital_file, ...variants.map((variant) => variant.image ?? "")]);
  const known = (value: string | null) => (value && fileIds.includes(value) ? value : null);

  const doc = existing ?? new Product({ created_by: actor.name });
  doc.set({
    name,
    slug,
    type,
    short_description: shortDescription,
    description: richText(String(input.description ?? "")).slice(0, 300_000),
    status,
    published_at: publishedAt,
    categories: await existingIds(Category, input.categories ?? [], { type: "product" }),
    tags: await resolveTags("product", (input.tags ?? []).map(String)),
    brand,
    featured_image: known(input.featured_image),
    gallery: (input.gallery ?? []).map(String).filter((value) => fileIds.includes(value)).slice(0, 30),
    attributes: type === "variable" ? attributes : [],
    taxable: input.taxable !== false,
    tax_rate: taxRate,
    featured: input.featured === true,
    hot: input.hot === true,
    trending: input.trending === true,
    recommended: input.recommended === true,
    related_products: (await existingIds(Product, input.related_products ?? [], { deleted_at: null })).filter((value) => value !== id).slice(0, 20),
    requires_shipping: input.is_digital ? false : input.requires_shipping !== false,
    is_digital: input.is_digital === true,
    digital_file: input.is_digital ? known(input.digital_file) : null,
    download_limit: input.is_digital ? downloadLimit : null,
    download_days: input.is_digital ? downloadDays : null,
    expiry_date: input.is_digital ? expiryDate : null,
    meta_title: plainText(String(input.meta_title ?? "")).slice(0, 200),
    meta_keywords: plainText(String(input.meta_keywords ?? "")).slice(0, 200),
    meta_description: plainText(String(input.meta_description ?? "")).slice(0, 300),
    custom_fields: input.custom_fields ?? doc.custom_fields ?? {},
    ...input.advanced,
  });
  await doc.save();

  // Variants: kept ones are updated, missing ones removed (with their warehouse stock), new ones created.
  const current = await ProductVariant.find({ product: doc._id }).lean();
  const keep = new Set(variants.map((variant) => variant.id).filter((value): value is string => !!value && current.some((row) => String(row._id) === value)));
  const removed = current.filter((row) => !keep.has(String(row._id)));
  if (removed.length) {
    await Inventory.deleteMany({ variant: { $in: removed.map((row) => row._id) } });
    await ProductVariant.deleteMany({ _id: { $in: removed.map((row) => row._id) } });
  }
  let warehouse: { _id: unknown } | null = isId(input.warehouse) ? await Warehouse.findOne({ _id: input.warehouse, deleted_at: null }).select("_id").lean() : null;
  let warning = "";
  for (const [position, variant] of variants.entries()) {
    const values = {
      product: doc._id,
      is_default: position === 0,
      name: variant.name,
      options: variant.options,
      sku: variant.sku,
      barcode: variant.barcode,
      price: variant.price,
      sale_price: variant.sale_price,
      weight: variant.weight,
      length: variant.length,
      width: variant.width,
      height: variant.height,
      image: known(variant.image),
      position,
    };
    if (variant.id && keep.has(variant.id)) {
      // Stock of a kept variant changes in the warehouses, not here.
      await ProductVariant.updateOne({ _id: variant.id }, { $set: { ...values, track_stock: variant.track } });
      continue;
    }
    const created = await new ProductVariant({ ...values, track_stock: variant.track, stock: 0 }).save();
    if (variant.track && variant.quantity) {
      warehouse ??= await defaultWarehouse();
      try {
        await adjustStock({ variant: created._id, warehouse: warehouse._id, change: variant.quantity, action: "restock", note: existing ? "Stock of a new variant" : "Initial stock on product creation", by: actor.name });
      } catch {
        warning = "Product saved, but the starting stock could not be added.";
      }
    }
  }
  await syncProduct(doc._id);
  return { ok: true, id: String(doc._id), created: !existing, ...(warning ? { warning } : {}) };
}

/** "Duplicate": a draft copy with " (Copy)" and copies of the variants (no stock, no SKUs). */
export async function duplicateProduct(id: string, actor: { name: string }): Promise<{ ok: boolean; message: string; id?: string }> {
  await connectDb();
  const source = await Product.findOne({ _id: id, deleted_at: null }).lean();
  if (!source) return { ok: false, message: "Product not found." };
  const { _id, created_at, updated_at, ...rest } = source as typeof source & { created_at?: Date; updated_at?: Date };
  void _id;
  void created_at;
  void updated_at;
  const copy = await new Product({ ...rest, name: `${source.name} (Copy)`.slice(0, 200), slug: await uniqueSlug(Product, `${source.slug}-copy`), status: "draft", published_at: null, created_by: actor.name }).save();
  const variants = await ProductVariant.find({ product: id }).lean();
  for (const variant of variants) {
    const { _id: variantId, created_at: c, updated_at: u, ...fields } = variant as typeof variant & { created_at?: Date; updated_at?: Date };
    void variantId;
    void c;
    void u;
    await new ProductVariant({ ...fields, product: copy._id, sku: "", stock: 0 }).save();
  }
  await syncProduct(copy._id);
  return { ok: true, message: `Product duplicated as "${copy.name}"`, id: String(copy._id) };
}

/** Coming Soon products whose publish date has passed go live (scheduled task). */
export async function publishDueProducts(): Promise<number> {
  await connectDb();
  const now = new Date();
  // A digital product already past its expiry date is never published.
  const result = await Product.updateMany({ status: "coming_soon", published_at: { $lte: now }, deleted_at: null, $or: [{ expiry_date: null }, { expiry_date: { $gt: now } }] }, { $set: { status: "published" } });
  return result.modifiedCount;
}

/** Digital products whose expiry date has passed can no longer be bought: they go back to draft (scheduled task). */
export async function unpublishExpiredProducts(): Promise<number> {
  await connectDb();
  const result = await Product.updateMany({ is_digital: true, expiry_date: { $ne: null, $lte: new Date() }, status: { $in: ["published", "coming_soon"] }, deleted_at: null }, { $set: { status: "draft" } });
  return result.modifiedCount;
}
