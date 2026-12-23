import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/** An address on the website that answered "Page not found", and how often. */
const notFoundHitSchema = new Schema(
  {
    path: { type: String, required: true, maxlength: 500 },
    hits: { type: Number, default: 0 },
    bot_hits: { type: Number, default: 0 },
    referrer: { type: String, default: "", maxlength: 500 },
    first_seen: { type: Date, default: () => new Date() },
    last_seen: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);

notFoundHitSchema.plugin(websiteScopePlugin);
notFoundHitSchema.index({ website_id: 1, path: 1 }, { unique: true });
// Addresses nobody asked for in 90 days are dropped.
notFoundHitSchema.index({ last_seen: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export type NotFoundHitDoc = InferSchemaType<typeof notFoundHitSchema>;

export const NotFoundHit: Model<NotFoundHitDoc> = (models.NotFoundHit as Model<NotFoundHitDoc>) || model<NotFoundHitDoc>("NotFoundHit", notFoundHitSchema);
