import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/**
 * A shopping cart: a customer's, or a visitor's (kept by a cookie, merged into the customer's
 * cart at sign-in). Prices are never stored here: they are read fresh every time.
 */
const cartSchema = new Schema(
  {
    customer: { type: Schema.Types.ObjectId, ref: "Customer", default: null },
    guest_key: { type: String, default: null },
    items: {
      type: [{ _id: false, product: { type: Schema.Types.ObjectId, ref: "Product", required: true }, variant: { type: Schema.Types.ObjectId, ref: "ProductVariant", required: true }, quantity: { type: Number, min: 1, required: true } }],
      default: [],
    },
    coupon: { type: String, default: "" },
    expires_at: { type: Date, default: null },
  },
  { timestamps },
);

cartSchema.plugin(websiteScopePlugin);
cartSchema.index({ website_id: 1, customer: 1 }, { unique: true, partialFilterExpression: { customer: { $type: "objectId" } } });
cartSchema.index({ website_id: 1, guest_key: 1 }, { unique: true, partialFilterExpression: { guest_key: { $type: "string" } } });
// Visitors' carts go away 30 days after their last change.
cartSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export type CartDoc = InferSchemaType<typeof cartSchema>;

export const Cart: Model<CartDoc> = (models.Cart as Model<CartDoc>) || model<CartDoc>("Cart", cartSchema);
