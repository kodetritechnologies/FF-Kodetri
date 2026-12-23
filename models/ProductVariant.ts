import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/**
 * One buyable version of a product (a simple product has exactly one, marked default).
 * `stock` is the sum of its warehouse stock when `track_stock` is on; off means unlimited.
 */
const variantSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true, index: true },
    is_default: { type: Boolean, default: false },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    /** Option values: { Color: "Red", Size: "M" }. Empty for simple products. */
    options: { type: Schema.Types.Mixed, default: {} },
    sku: { type: String, default: "", trim: true },
    barcode: { type: String, default: "", trim: true },
    price: { type: Number, required: true, min: 0 },
    sale_price: { type: Number, default: null },
    track_stock: { type: Boolean, default: true },
    stock: { type: Number, default: 0 },
    weight: { type: Number, default: null },
    length: { type: Number, default: null },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    image: { type: Schema.Types.ObjectId, ref: "File", default: null },
    position: { type: Number, default: 0 },
  },
  { timestamps },
);

variantSchema.plugin(websiteScopePlugin);
variantSchema.index({ website_id: 1, sku: 1 }, { unique: true, partialFilterExpression: { sku: { $gt: "" } } });

export type ProductVariantDoc = InferSchemaType<typeof variantSchema>;

watchSiteContent(variantSchema);

export const ProductVariant: Model<ProductVariantDoc> =
  (models.ProductVariant as Model<ProductVariantDoc>) || model<ProductVariantDoc>("ProductVariant", variantSchema);
