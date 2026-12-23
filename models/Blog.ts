import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

const blogSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, lowercase: true, trim: true, maxlength: 100 },
    /** Rich text (sanitised HTML). */
    content: { type: String, default: "" },
    categories: [{ type: Schema.Types.ObjectId, ref: "Category" }],
    tags: [{ type: Schema.Types.ObjectId, ref: "Tag" }],
    featured_image: { type: Schema.Types.ObjectId, ref: "File", default: null },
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
    featured: { type: Boolean, default: false },
    /** The post is public once this date has passed. Empty means not published. */
    published_at: { type: Date, default: null },
    /** Values of the Custom Field groups for this module, keyed by field name. */
    custom_fields: { type: Schema.Types.Mixed, default: {} },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

blogSchema.plugin(websiteScopePlugin);
blogSchema.index({ website_id: 1, slug: 1 }, { unique: true });
blogSchema.index({ created_at: -1 });
blogSchema.index({ published_at: -1 });

export type BlogDoc = InferSchemaType<typeof blogSchema>;

watchSiteContent(blogSchema);

export const Blog: Model<BlogDoc> = (models.Blog as Model<BlogDoc>) || model<BlogDoc>("Blog", blogSchema);
