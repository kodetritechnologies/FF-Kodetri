import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

const reviewSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", default: null },
    product_name: { type: String, default: "", trim: true, maxlength: 250 },
    customer: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
    customer_name: { type: String, required: true, trim: true, maxlength: 200 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, default: "", trim: true, maxlength: 200 },
    comment: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: ["active", "inactive"], default: "active", required: true },
    deleted_at: { type: Date, default: null },
  },
  { timestamps },
);

reviewSchema.plugin(websiteScopePlugin);
reviewSchema.index({ customer: 1, created_at: -1 });
reviewSchema.index({ product: 1, status: 1 });

export type ReviewDoc = InferSchemaType<typeof reviewSchema>;

export const Review: Model<ReviewDoc> =
  (models.Review as Model<ReviewDoc>) || model<ReviewDoc>("Review", reviewSchema);

