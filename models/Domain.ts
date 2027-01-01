import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

export const DOMAIN_VERIFICATION_STATUSES = ["pending", "verified", "failed"] as const;
export const DOMAIN_SSL_STATUSES = ["pending", "active", "failed"] as const;

/** Custom domain attached to a Website. Only verified domains route public and /admin traffic. */
const domainSchema = new Schema(
  {
    website_id: { type: Schema.Types.ObjectId, ref: "Website", required: true, index: true },
    domain: { type: String, required: true, unique: true, lowercase: true, trim: true },
    verification_token: { type: String, required: true },
    verification_status: { type: String, enum: DOMAIN_VERIFICATION_STATUSES, default: "pending", index: true },
    verified_at: { type: Date, default: null },
    ssl_status: { type: String, enum: DOMAIN_SSL_STATUSES, default: "pending" },
    last_checked_at: { type: Date, default: null },
    last_error: { type: String, default: "" },
    vercel_verified: { type: Boolean, default: false },
    vercel_misconfigured: { type: Boolean, default: false },
    recommended_ipv4: { type: String, default: "" },
    recommended_cname: { type: String, default: "" },
    vercel_challenge: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps },
);

domainSchema.index({ website_id: 1, verification_status: 1 });

export type DomainDoc = InferSchemaType<typeof domainSchema>;

if (models.Domain && models.Domain.schema.path("owner_id")) {
  delete models.Domain;
}

export const Domain: Model<DomainDoc> =
  (models.Domain as Model<DomainDoc>) || model<DomainDoc>("Domain", domainSchema);
