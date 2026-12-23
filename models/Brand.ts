import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/** A product brand (Master → Brands). */
const brandSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    featured_image: { type: Schema.Types.ObjectId, ref: "File", default: null },
  },
  { timestamps },
);

brandSchema.plugin(websiteScopePlugin);
brandSchema.index({ website_id: 1, slug: 1 }, { unique: true });

export type BrandDoc = InferSchemaType<typeof brandSchema>;

watchSiteContent(brandSchema);

export const Brand: Model<BrandDoc> = (models.Brand as Model<BrandDoc>) || model<BrandDoc>("Brand", brandSchema);
