import { Schema, deleteModel, model, models, type InferSchemaType, type Model } from "mongoose";
import { createdOnly } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** One signed-in browser. The cookie holds a random token; only its hash is stored here. */
const sessionSchema = new Schema(
  {
    admin: { type: Schema.Types.ObjectId, ref: "Admin", required: true, index: true },
    token_hash: { type: String, required: true },
    ip: { type: String, default: "" },
    user_agent: { type: String, default: "" },
    is_impersonated: { type: Boolean, default: false },
    impersonated_by: { type: String, default: "" },
    last_used_at: { type: Date, default: () => new Date() },
    expires_at: { type: Date, required: true },
  },
  { timestamps: createdOnly },
);

sessionSchema.plugin(websiteScopePlugin);
sessionSchema.index({ website_id: 1, token_hash: 1 }, { unique: true });
// MongoDB removes expired sessions on its own.
sessionSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export type SessionDoc = InferSchemaType<typeof sessionSchema>;

if (models.Session && !models.Session.schema.path("is_impersonated")) {
  deleteModel("Session");
}

export const Session: Model<SessionDoc> =
  (models.Session as Model<SessionDoc>) || model<SessionDoc>("Session", sessionSchema);
