import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

export const BILLING_CYCLES = ["monthly", "yearly"] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

export const SUBSCRIPTION_STATUSES = [
  "initiated",
  "active",
  "failed",
  "cancelled",
  "expired",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** Tracks Website Admin plan purchases & renewals paid through Super Admin gateways. */
const websiteSubscriptionSchema = new Schema(
  {
    website_id: { type: Schema.Types.ObjectId, ref: "Website", required: true, index: true },
    website_name: { type: String, default: "", trim: true },
    website_slug: { type: String, default: "", trim: true },
    admin_id: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    admin_email: { type: String, default: "", trim: true, lowercase: true },
    plan_id: { type: Schema.Types.ObjectId, ref: "WebsitePlan", required: true, index: true },
    plan_name: { type: String, required: true, trim: true },
    billing_cycle: { type: String, enum: BILLING_CYCLES, required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, uppercase: true, trim: true },
    gateway: { type: String, required: true, trim: true },
    gateway_reference: { type: String, default: "", trim: true, index: true },
    status: { type: String, enum: SUBSCRIPTION_STATUSES, default: "initiated", index: true },
    started_at: { type: Date, default: null },
    expires_at: { type: Date, default: null },
    paid_at: { type: Date, default: null },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps },
);

websiteSubscriptionSchema.index({ website_id: 1, status: 1, created_at: -1 });

export type WebsiteSubscriptionDoc = InferSchemaType<typeof websiteSubscriptionSchema>;

export const WebsiteSubscription: Model<WebsiteSubscriptionDoc> =
  (models.WebsiteSubscription as Model<WebsiteSubscriptionDoc>) ||
  model<WebsiteSubscriptionDoc>("WebsiteSubscription", websiteSubscriptionSchema);
