import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/** Categories for blogs (and later products), nested through `parent`. */
const categorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    /** What the category is used for: "blog", "product", ... */
    type: { type: String, required: true, lowercase: true, trim: true, default: "blog", index: true },
    parent: { type: Schema.Types.ObjectId, ref: "Category", default: null, index: true },
    featured_image: { type: Schema.Types.ObjectId, ref: "File", default: null },
    is_featured: { type: Boolean, default: false },
  },
  { timestamps },
);

categorySchema.plugin(websiteScopePlugin);
categorySchema.index({ website_id: 1, slug: 1 }, { unique: true });

export type CategoryDoc = InferSchemaType<typeof categorySchema>;

watchSiteContent(categorySchema);

export const Category: Model<CategoryDoc> =
  (models.Category as Model<CategoryDoc>) || model<CategoryDoc>("Category", categorySchema);
