import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { createdOnly } from "./plugins/timestamps";

/** Single-use 60s token to open a Website's /admin panel from Super Admin or Website Registration. */
const ssoTokenSchema = new Schema(
  {
    token_hash: { type: String, required: true, unique: true },
    website_id: { type: Schema.Types.ObjectId, ref: "Website", required: true, index: true },
    admin_id: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    actor_type: { type: String, enum: ["admin", "super_admin"], default: "super_admin" },
    impersonated_by: { type: String, default: "" },
    expires_at: { type: Date, required: true },
  },
  { timestamps: createdOnly },
);

ssoTokenSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export type SsoTokenDoc = InferSchemaType<typeof ssoTokenSchema>;

if (
  models.SsoToken &&
  (Boolean(models.SsoToken.schema.path("owner_id")) ||
    (models.SsoToken.schema.path("actor_type") as unknown as { enumValues?: string[] })?.enumValues?.includes("owner"))
) {
  delete models.SsoToken;
}

export const SsoToken: Model<SsoTokenDoc> =
  (models.SsoToken as Model<SsoTokenDoc>) || model<SsoTokenDoc>("SsoToken", ssoTokenSchema);
