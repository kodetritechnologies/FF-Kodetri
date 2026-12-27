import { Schema, deleteModel, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

export const PRODUCT_STATUSES = ["draft", "published", "coming_soon", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

/**
 * A product of the store. Prices, SKUs and stock live on its variants: a simple product has
 * one default variant, a variable product one per option combination. `price_min`, `price_max`
 * and `stock` are kept here from the variants, for lists, sorting and the shop filters.
 */
const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    type: { type: String, enum: ["simple", "variable"], default: "simple" },
    short_description: { type: String, default: "" },
    description: { type: String, default: "" },
    status: { type: String, enum: PRODUCT_STATUSES, default: "draft", index: true },
    published_at: { type: Date, default: null },
    categories: [{ type: Schema.Types.ObjectId, ref: "Category" }],
    tags: [{ type: Schema.Types.ObjectId, ref: "Tag" }],
    brand: { type: Schema.Types.ObjectId, ref: "Brand", default: null, index: true },
    featured_image: { type: Schema.Types.ObjectId, ref: "File", default: null },
    gallery: [{ type: Schema.Types.ObjectId, ref: "File" }],
    /** Options of a variable product: [{ name: "Color", values: ["Red", "Blue"] }]. */
    attributes: { type: [{ _id: false, name: String, values: [String] }], default: [] },
    taxable: { type: Boolean, default: true },
    /** This product's own tax % (empty: the store's tax rules decide). */
    tax_rate: { type: Number, default: null },
    featured: { type: Boolean, default: false },
    hot: { type: Boolean, default: false },
    trending: { type: Boolean, default: false },
    recommended: { type: Boolean, default: false },
    related_products: [{ type: Schema.Types.ObjectId, ref: "Product" }],
    requires_shipping: { type: Boolean, default: true },
    /** Digital products: the file buyers may download, how often and for how many days. */
    is_digital: { type: Boolean, default: false },
    digital_file: { type: Schema.Types.ObjectId, ref: "File", default: null },
    download_limit: { type: Number, default: null },
    download_days: { type: Number, default: null },
    /** Digital products: after this moment the product can no longer be bought (hidden, then set to draft by the hourly job). */
    expiry_date: { type: Date, default: null },
    meta_title: { type: String, default: "" },
    meta_keywords: { type: String, default: "" },
    meta_description: { type: String, default: "" },
    focus_keyword: { type: String, default: "" },
    robots_meta: { type: String, default: "index, follow" },
    canonical_url: { type: String, default: "" },
    schema_markup: { type: String, default: "" },
    price_min: { type: Number, default: 0 },
    price_max: { type: Number, default: 0 },
    /** Total stock of all variants; null when any variant is unlimited. */
    stock: { type: Number, default: null },
    on_sale: { type: Boolean, default: false },
    custom_fields: { type: Schema.Types.Mixed, default: {} },
    created_by: { type: String, default: "" },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

productSchema.plugin(websiteScopePlugin);
productSchema.index({ website_id: 1, slug: 1 }, { unique: true });
productSchema.index({ status: 1, deleted_at: 1, published_at: -1 });
productSchema.index({ categories: 1, status: 1, deleted_at: 1 });
productSchema.index({ name: "text", short_description: "text" });

export type ProductDoc = InferSchemaType<typeof productSchema>;

watchSiteContent(productSchema);

if (models.Product && !models.Product.schema.path("custom_fields")) {
  deleteModel("Product");
}

export const Product: Model<ProductDoc> = (models.Product as Model<ProductDoc>) || model<ProductDoc>("Product", productSchema);
