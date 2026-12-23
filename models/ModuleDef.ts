import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/**
 * A module made in the Module Builder: its form (columns → sections → rows → cells), the
 * flattened field list, the record list's columns and its options. Records live in ModuleRecord.
 */
const moduleDefSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      maxlength: 80,
    },
    /** Where it sits in the sidebar: cms, users, builders or configuration. */
    category: { type: String, required: true, default: "cms" },
    type: { type: String, enum: ["single_page", "multi_page"], default: "multi_page" },
    /** Bootstrap Icons name for the sidebar. */
    icon: { type: String, default: "", trim: true },
    /** Name of the text field whose value becomes each record's slug ("Dynamic Slug Key"). */
    slug_key: { type: String, default: "" },
    layout: { type: Schema.Types.Mixed, default: [] },
    fields: { type: Schema.Types.Mixed, default: [] },
    list_columns: { type: Schema.Types.Mixed, default: [] },
    status_column: { type: Boolean, default: false },
    manage_revision: { type: Boolean, default: false },
    soft_delete: { type: Boolean, default: true },
    sitemap: { type: Boolean, default: false },
    enable_api: { type: Boolean, default: false },
    export_to_excel: { type: Boolean, default: false },
    /** Records get their own page on the website: /<module slug>/<record slug>. */
    public_page: { type: Boolean, default: false },
    /** Key for the write API (create, update, delete). Only a hash is kept. */
    api_key_hash: { type: String, default: "" },
    api_key_hint: { type: String, default: "" },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps, minimize: false },
);

moduleDefSchema.plugin(websiteScopePlugin);
moduleDefSchema.index({ website_id: 1, slug: 1 }, { unique: true });

export type ModuleDefDoc = InferSchemaType<typeof moduleDefSchema>;

watchSiteContent(moduleDefSchema);

export const ModuleDef: Model<ModuleDefDoc> =
  (models.ModuleDef as Model<ModuleDefDoc>) || model<ModuleDefDoc>("ModuleDef", moduleDefSchema);
