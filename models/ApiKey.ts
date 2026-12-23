import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/**
 * A key that lets an app or another website read the site's content through /api/v1.
 * Only a hash of the key is stored; the key itself is shown once, when it is created.
 */
const apiKeySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },
    key_hash: { type: String, required: true },
    /** First and last characters, so the admin can tell keys apart. */
    visible_key: { type: String, required: true },
    expires_at: { type: Date, default: null },
    last_used_at: { type: Date, default: null },
    uses: { type: Number, default: 0 },
    created_by: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    created_by_name: { type: String, default: "" },
    created_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);

apiKeySchema.plugin(websiteScopePlugin);
apiKeySchema.index({ website_id: 1, key_hash: 1 }, { unique: true });
apiKeySchema.index({ created_at: -1 });

export type ApiKeyDoc = InferSchemaType<typeof apiKeySchema>;

export const ApiKey: Model<ApiKeyDoc> = (models.ApiKey as Model<ApiKeyDoc>) || model<ApiKeyDoc>("ApiKey", apiKeySchema);
