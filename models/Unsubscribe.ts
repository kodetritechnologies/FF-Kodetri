import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/** An email address or phone number that asked not to get marketing messages any more. */
const unsubscribeSchema = new Schema(
  {
    address: { type: String, required: true, lowercase: true, trim: true },
    created_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);

unsubscribeSchema.plugin(websiteScopePlugin);
unsubscribeSchema.index({ website_id: 1, address: 1 }, { unique: true });

export type UnsubscribeDoc = InferSchemaType<typeof unsubscribeSchema>;

export const Unsubscribe: Model<UnsubscribeDoc> =
  (models.Unsubscribe as Model<UnsubscribeDoc>) || model<UnsubscribeDoc>("Unsubscribe", unsubscribeSchema);
