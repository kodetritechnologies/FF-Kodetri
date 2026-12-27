import "server-only";
import { aiReady } from "@/lib/ai";
import { customFieldView } from "@/lib/custom-fields/server";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { can, type RoleAccess } from "@/lib/permissions";
import { getSite, getSiteUrl } from "@/lib/site";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { File as FileModel } from "@/models/File";
import { Inventory } from "@/models/Inventory";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Tag } from "@/models/Tag";
import { Warehouse } from "@/models/Warehouse";
import type { ProductValues, VariantRow } from "@/app/admin/(panel)/products/product-form";

const blank: ProductValues = {
  name: "",
  slug: "",
  type: "simple",
  shortDescription: "",
  description: "",
  status: "draft",
  publishedAt: "",
  categories: [],
  tags: [],
  brand: "",
  featuredImage: null,
  gallery: [],
  attributes: [],
  variants: [],
  taxable: true,
  taxRate: "",
  featured: false,
  hot: false,
  trending: false,
  recommended: false,
  related: [],
  requiresShipping: true,
  isDigital: false,
  digitalFile: null,
  downloadLimit: "",
  downloadDays: "",
  expiryDate: "",
  metaTitle: "",
  metaKeywords: "",
  metaDescription: "",
  focusKeyword: "",
  robots: "index, follow",
  canonical: "",
  schema: "",
};

/** "2026-10-16T14:30" in the site's time zone (for a datetime-local box). */
function localInput(date: Date | null | undefined, timeZone: string): string {
  if (!date) return "";
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));

/** Everything the product form needs; `id` loads that product's values. */
export async function productFormData(access: RoleAccess, id?: string) {
  await connectDb();
  const site = await getSite();
  const timeZone = site?.timezone ?? "UTC";
  const [categories, tags, brands, products, warehouses] = await Promise.all([
    Category.find({ type: "product" }).sort({ name: 1 }).select("name parent").lean(),
    Tag.find({ type: "product" }).sort({ created_at: -1 }).limit(15).select("name").lean(),
    Brand.find().sort({ name: 1 }).select("name").lean(),
    Product.find({ deleted_at: null, ...(id ? { _id: { $ne: id } } : {}) }).sort({ name: 1 }).limit(500).select("name").lean(),
    Warehouse.find({ deleted_at: null }).sort({ is_default: -1, name: 1 }).select("name is_default").lean(),
  ]);

  let values: ProductValues | null = blank;
  let savedCustomFields: Record<string, unknown> | null = null;
  if (id) {
    const product = await Product.findOne({ _id: id, deleted_at: null }).lean();
    if (!product) values = null;
    else {
      savedCustomFields = (product.custom_fields ?? {}) as Record<string, unknown>;
      const variants = await ProductVariant.find({ product: product._id }).sort({ position: 1 }).lean();
      const stock = await Inventory.find({ variant: { $in: variants.map((variant) => variant._id) } }).lean();
      const fileIds = [product.featured_image, ...(product.gallery ?? []), product.digital_file, ...variants.map((variant) => variant.image)].filter(Boolean);
      const files = new Map((await FileModel.find({ _id: { $in: fileIds } }).select("path original_name kind").lean()).map((file) => [String(file._id), { id: String(file._id), url: mediaUrl(file.path), name: file.original_name, isImage: file.kind === "image" }]));
      const file = (value: unknown) => (value ? (files.get(String(value)) ?? null) : null);
      const warehouseName = new Map(warehouses.map((warehouse) => [String(warehouse._id), warehouse.name]));
      const tagRows = await Tag.find({ _id: { $in: product.tags } }).select("name").lean();
      values = {
        id: String(product._id),
        name: product.name,
        slug: product.slug,
        type: product.type === "variable" ? "variable" : "simple",
        shortDescription: product.short_description,
        description: product.description,
        status: product.status,
        publishedAt: localInput(product.published_at, timeZone),
        categories: product.categories.map(String),
        tags: tagRows.map((tag) => ({ id: String(tag._id), name: tag.name })),
        brand: product.brand ? String(product.brand) : "",
        featuredImage: file(product.featured_image),
        gallery: (product.gallery ?? []).map(file).filter((item): item is NonNullable<typeof item> => !!item),
        attributes: (product.attributes ?? []).map((attribute) => ({ name: attribute.name ?? "", values: attribute.values ?? [] })),
        variants: variants.map(
          (variant, index): VariantRow => ({
            key: index,
            id: String(variant._id),
            name: variant.name,
            options: (variant.options ?? {}) as Record<string, string>,
            sku: variant.sku,
            barcode: variant.barcode,
            price: text(variant.price),
            sale_price: text(variant.sale_price),
            track: variant.track_stock,
            quantity: "",
            stock: variant.stock,
            warehouses: stock.filter((row) => String(row.variant) === String(variant._id)).map((row) => ({ id: String(row.warehouse), name: warehouseName.get(String(row.warehouse)) ?? "Warehouse", quantity: row.quantity })),
            weight: text(variant.weight),
            length: text(variant.length),
            width: text(variant.width),
            height: text(variant.height),
            image: file(variant.image),
          }),
        ),
        taxable: product.taxable,
        taxRate: text(product.tax_rate),
        featured: product.featured,
        hot: product.hot,
        trending: product.trending,
        recommended: product.recommended,
        related: (product.related_products ?? []).map(String),
        requiresShipping: product.requires_shipping,
        isDigital: product.is_digital,
        digitalFile: file(product.digital_file),
        downloadLimit: text(product.download_limit),
        downloadDays: text(product.download_days),
        expiryDate: localInput(product.expiry_date ?? null, timeZone),
        metaTitle: product.meta_title,
        metaKeywords: product.meta_keywords,
        metaDescription: product.meta_description,
        focusKeyword: product.focus_keyword,
        robots: product.robots_meta,
        canonical: product.canonical_url,
        schema: product.schema_markup,
      };
    }
  }

  const siteUrl = await getSiteUrl();
  return {
    values,
    siteName: site?.name ?? "",
    siteUrl,
    categories: categories.map((category) => ({ id: String(category._id), name: category.name, parent: category.parent ? String(category.parent) : null })),
    canAddCategory: can(access, "Category", "create"),
    tagSuggestions: tags.map((tag) => ({ id: String(tag._id), name: tag.name })),
    brands: brands.map((brand) => ({ id: String(brand._id), name: brand.name })),
    products: products.map((product) => ({ id: String(product._id), name: product.name })),
    warehouses: warehouses.map((warehouse) => ({ id: String(warehouse._id), name: warehouse.name, isDefault: warehouse.is_default })),
    canStock: can(access, "Warehouse", "update"),
    fileAccess: { canUpload: can(access, "File", "create"), canDelete: can(access, "File", "delete"), siteUrl },
    customFields: await customFieldView("products", savedCustomFields),
    aiReady: await aiReady(),
  };
}
