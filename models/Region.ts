import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/** Countries, states and cities in one tree: a state points to its country, a city to its state. */
const regionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    /** ISO code for countries (IN, US), any short code for states; optional for cities. */
    code: { type: String, default: "", trim: true, uppercase: true },
    /** Country, state, province, city, district, or any other kind. */
    type: { type: String, required: true, lowercase: true, trim: true, index: true },
    parent: { type: Schema.Types.ObjectId, ref: "Region", default: null, index: true },
    is_active: { type: Boolean, default: true },
    /** Required for countries. */
    currency: { type: Schema.Types.ObjectId, ref: "Currency", default: null },
    is_featured: { type: Boolean, default: false },
    featured_image: { type: Schema.Types.ObjectId, ref: "File", default: null },
  },
  { timestamps },
);

regionSchema.plugin(websiteScopePlugin);
regionSchema.index({ parent: 1, name: 1 });

export type RegionDoc = InferSchemaType<typeof regionSchema>;

watchSiteContent(regionSchema);

export const Region: Model<RegionDoc> =
  (models.Region as Model<RegionDoc>) || model<RegionDoc>("Region", regionSchema);
