import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

const tagSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    type: { type: String, required: true, lowercase: true, trim: true, default: "blog", index: true },
  },
  { timestamps },
);

tagSchema.plugin(websiteScopePlugin);
tagSchema.index({ website_id: 1, slug: 1 }, { unique: true });

export type TagDoc = InferSchemaType<typeof tagSchema>;

watchSiteContent(tagSchema);

export const Tag: Model<TagDoc> = (models.Tag as Model<TagDoc>) || model<TagDoc>("Tag", tagSchema);
