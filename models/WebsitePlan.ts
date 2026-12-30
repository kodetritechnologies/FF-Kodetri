import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

export const PLAN_WEBSITE_TYPES = ["all", "informative", "ecommerce"] as const;
export type PlanWebsiteType = (typeof PLAN_WEBSITE_TYPES)[number];

/**
 * Subscription pricing plan created by Super Admin and displayed to Website Admins
 * with Monthly and Yearly billing cycles.
 */
const websitePlanSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    tagline: { type: String, default: "", trim: true, maxlength: 240 },
    badge: { type: String, default: "", trim: true, maxlength: 40 },
    currency: { type: String, required: true, uppercase: true, trim: true, default: "INR" },
    monthly_price: { type: Number, required: true, min: 0, default: 0 },
    yearly_price: { type: Number, required: true, min: 0, default: 0 },
    trial_days: { type: Number, min: 0, max: 365, default: 0 },
    website_type: { type: String, enum: PLAN_WEBSITE_TYPES, default: "all" },
    features: { type: [String], default: [] },
    is_popular: { type: Boolean, default: false },
    is_custom: { type: Boolean, default: false },
    is_active: { type: Boolean, default: true, index: true },
    sort_order: { type: Number, default: 0 },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

websitePlanSchema.index({ is_active: 1, deleted_at: 1, sort_order: 1 });

export type WebsitePlanDoc = InferSchemaType<typeof websitePlanSchema>;

export const WebsitePlan: Model<WebsitePlanDoc> =
  (models.WebsitePlan as Model<WebsitePlanDoc>) ||
  model<WebsitePlanDoc>("WebsitePlan", websitePlanSchema);
