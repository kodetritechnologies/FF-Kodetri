import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/** A group of extra fields shown on the edit screen of every page or every blog post. */
const customFieldSchema = new Schema(
  {
    name: { type: String, required: [true, "Group name is required"], trim: true, maxlength: [150, "Group name cannot exceed 150 characters"] },
    slug: { type: String, required: true, lowercase: true, trim: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
    module: { type: String, required: [true, "Module is required"], enum: ["pages", "blog"] },
    fields: { type: Schema.Types.Mixed, default: [] },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps, minimize: false },
);

customFieldSchema.plugin(websiteScopePlugin);
customFieldSchema.index({ website_id: 1, slug: 1 }, { unique: true });
customFieldSchema.index({ module: 1, deleted_at: 1 });

export type CustomFieldDoc = InferSchemaType<typeof customFieldSchema>;

watchSiteContent(customFieldSchema);

export const CustomField: Model<CustomFieldDoc> =
  (models.CustomField as Model<CustomFieldDoc>) || model<CustomFieldDoc>("CustomField", customFieldSchema);
