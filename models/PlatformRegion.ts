import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

/** Platform-wide hierarchical region (Country -> State -> City -> custom types) managed in Super Admin. */
const platformRegionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    type: { type: String, required: true, lowercase: true, trim: true, maxlength: 50, index: true },
    parent: { type: Schema.Types.ObjectId, ref: "PlatformRegion", default: null, index: true },
    currency: { type: Schema.Types.ObjectId, ref: "PlatformCurrency", default: null },
    is_featured: { type: Boolean, default: false },
    is_active: { type: Boolean, default: true, index: true },
  },
  { timestamps },
);

platformRegionSchema.index({ parent: 1, name: 1 });
platformRegionSchema.index({ type: 1, name: 1 });

export type PlatformRegionDoc = InferSchemaType<typeof platformRegionSchema>;

if (models.PlatformRegion && !models.PlatformRegion.schema.path("is_active")) {
  delete models.PlatformRegion;
}

export const PlatformRegion: Model<PlatformRegionDoc> =
  (models.PlatformRegion as Model<PlatformRegionDoc>) ||
  model<PlatformRegionDoc>("PlatformRegion", platformRegionSchema);
