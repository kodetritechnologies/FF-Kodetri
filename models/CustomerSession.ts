import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { createdOnly } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** One signed-in browser of a customer; only the token's hash is stored. */
const customerSessionSchema = new Schema(
  {
    customer: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    token_hash: { type: String, required: true },
    ip: { type: String, default: "" },
    user_agent: { type: String, default: "" },
    expires_at: { type: Date, required: true },
  },
  { timestamps: createdOnly },
);

customerSessionSchema.plugin(websiteScopePlugin);
customerSessionSchema.index({ website_id: 1, token_hash: 1 }, { unique: true });
customerSessionSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export type CustomerSessionDoc = InferSchemaType<typeof customerSessionSchema>;

export const CustomerSession: Model<CustomerSessionDoc> =
  (models.CustomerSession as Model<CustomerSessionDoc>) || model<CustomerSessionDoc>("CustomerSession", customerSessionSchema);
