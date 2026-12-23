import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

const pageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    /** URL path. May contain "/" for nested paths, e.g. "services/web-design". */
    slug: { type: String, required: true, lowercase: true, trim: true, maxlength: 100 },
    /** Rich text (sanitised HTML). */
    content: { type: String, default: "" },
    /** True when the page is designed in the visual editor; `layout` is then shown instead of `content`. */
    builder: { type: Boolean, default: false },
    /** Visual editor layout: sections → columns → blocks (see lib/builder/types). */
    layout: { type: [Schema.Types.Mixed], default: [] },
    /** Changes saved as a draft in the visual editor; the website keeps showing `layout` until Publish. */
    draft_layout: { type: [Schema.Types.Mixed], default: null },
    draft_saved_at: { type: Date, default: null },
    draft_saved_by: { type: String, default: "" },
    meta_title: { type: String, default: "", trim: true, maxlength: 200 },
    meta_keywords: { type: String, default: "", trim: true, maxlength: 200 },
    meta_description: { type: String, default: "", trim: true, maxlength: 300 },
    robots_meta: { type: String, default: "index, follow" },
    /** The phrase this page should be found for; the SEO analysis checks it. */
    focus_keyword: { type: String, default: "", trim: true, maxlength: 100 },
    /** Another address search engines should treat as the original; empty = this page. */
    canonical_url: { type: String, default: "", trim: true, maxlength: 500 },
    /** Extra structured data (JSON-LD), added to the page as it is. */
    schema_markup: { type: String, default: "" },
    /** The page is public when this is empty or in the past. */
    published_at: { type: Date, default: null },
    featured_image: { type: Schema.Types.ObjectId, ref: "File", default: null },
    status: { type: Schema.Types.ObjectId, ref: "Status", required: true },
    is_homepage: { type: Boolean, default: false },
    template: { type: String, default: "default" },
    /** Values of the Custom Field groups for this module, keyed by field name. */
    custom_fields: { type: Schema.Types.Mixed, default: {} },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

pageSchema.plugin(websiteScopePlugin);
pageSchema.index({ website_id: 1, slug: 1 }, { unique: true });
pageSchema.index({ created_at: -1 });

export type PageDoc = InferSchemaType<typeof pageSchema>;

watchSiteContent(pageSchema);

export const Page: Model<PageDoc> = (models.Page as Model<PageDoc>) || model<PageDoc>("Page", pageSchema);
