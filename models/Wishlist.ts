import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** Products a customer saved for later. */
const wishlistSchema = new Schema(
  {
    customer: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
    items: { type: [{ _id: false, product: { type: Schema.Types.ObjectId, ref: "Product", required: true }, added_at: { type: Date, default: () => new Date() } }], default: [] },
  },
  { timestamps },
);

wishlistSchema.plugin(websiteScopePlugin);
wishlistSchema.index({ website_id: 1, customer: 1 }, { unique: true });

export type WishlistDoc = InferSchemaType<typeof wishlistSchema>;

export const Wishlist: Model<WishlistDoc> = (models.Wishlist as Model<WishlistDoc>) || model<WishlistDoc>("Wishlist", wishlistSchema);
