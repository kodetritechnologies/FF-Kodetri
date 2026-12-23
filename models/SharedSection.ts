import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/**
 * A section designed once and used on several pages (visual editor → "Save as shared section").
 * Pages keep a copy marked with this id; the website always shows the content saved here.
 */
const sharedSectionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    section: { type: Schema.Types.Mixed, required: true },
    updated_by: { type: String, default: "" },
  },
  { timestamps, minimize: false },
);

sharedSectionSchema.plugin(websiteScopePlugin);

export type SharedSectionDoc = InferSchemaType<typeof sharedSectionSchema>;

watchSiteContent(sharedSectionSchema);

export const SharedSection: Model<SharedSectionDoc> =
  (models.SharedSection as Model<SharedSectionDoc>) || model<SharedSectionDoc>("SharedSection", sharedSectionSchema);
