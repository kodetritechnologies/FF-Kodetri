import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

export const WEBSITE_STATUSES = ["active", "draft", "suspended"] as const;
export type WebsiteStatus = (typeof WEBSITE_STATUSES)[number];

/** One tenant website, served on <slug>.<PLATFORM_ROOT_DOMAIN> or a verified custom domain. */
const websiteSchema = new Schema(
  {
    admin_id: { type: Schema.Types.ObjectId, ref: "Admin", default: null, index: true },
    admin_email: { type: String, default: "", lowercase: true, trim: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 63,
      match: /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/,
    },
    primary_domain: { type: String, required: true, lowercase: true, trim: true },
    type: { type: String, enum: ["informative", "ecommerce"], default: "informative" },
    status: { type: String, enum: WEBSITE_STATUSES, default: "active", index: true },
    status_before_suspension: { type: String, enum: [...WEBSITE_STATUSES, null], default: null },
    theme: { type: String, default: "", trim: true },
    timezone: { type: String, default: "UTC", trim: true },
    default_language: { type: String, default: "en", trim: true },
    category_id: { type: Schema.Types.ObjectId, ref: "ThemeCategory", default: null, index: true },
    region_id: { type: Schema.Types.ObjectId, ref: "PlatformRegion", default: null, index: true },
    country_id: { type: Schema.Types.ObjectId, ref: "PlatformRegion", default: null },
    state_id: { type: Schema.Types.ObjectId, ref: "PlatformRegion", default: null },
    city_id: { type: Schema.Types.ObjectId, ref: "PlatformRegion", default: null },
    postal_code: { type: String, default: "", trim: true, maxlength: 20 },
    landmark: { type: String, default: "", trim: true, maxlength: 160 },
    street: { type: String, default: "", trim: true, maxlength: 250 },
    /** True for the site migrated from the initial single-site installation, if any. */
    is_default: { type: Boolean, default: false },
  },
  { timestamps },
);

websiteSchema.index({ primary_domain: 1 });
websiteSchema.index({ admin_id: 1, status: 1, created_at: -1 });
websiteSchema.index({ admin_email: 1, status: 1, created_at: -1 });

export type WebsiteDoc = InferSchemaType<typeof websiteSchema>;

if (
  models.Website &&
  (Boolean(models.Website.schema.path("owner_id")) ||
    !models.Website.schema.path("admin_id") ||
    !models.Website.schema.path("admin_email") ||
    !models.Website.schema.path("category_id") ||
    !models.Website.schema.path("region_id") ||
    !models.Website.schema.path("postal_code"))
) {
  delete models.Website;
}

export const Website: Model<WebsiteDoc> =
  (models.Website as Model<WebsiteDoc>) || model<WebsiteDoc>("Website", websiteSchema);
