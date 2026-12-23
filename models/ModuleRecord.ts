import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/**
 * One record of a Module Builder module. The field values are in `data`, keyed by field name,
 * so changing a module's fields never needs a migration: values of removed fields stay put
 * and come back if the field is added again.
 */
const moduleRecordSchema = new Schema(
  {
    module: { type: Schema.Types.ObjectId, ref: "ModuleDef", required: true },
    slug: { type: String, default: "", lowercase: true, trim: true },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
    data: { type: Schema.Types.Mixed, default: {} },
    deleted_at: { type: Date, default: null },
  },
  { timestamps, minimize: false },
);

moduleRecordSchema.plugin(websiteScopePlugin);
moduleRecordSchema.index({ website_id: 1, module: 1, deleted_at: 1, created_at: -1 });
moduleRecordSchema.index(
  { website_id: 1, module: 1, slug: 1 },
  { unique: true, partialFilterExpression: { slug: { $gt: "" } } },
);

export type ModuleRecordDoc = InferSchemaType<typeof moduleRecordSchema>;

watchSiteContent(moduleRecordSchema);

export const ModuleRecord: Model<ModuleRecordDoc> =
  (models.ModuleRecord as Model<ModuleRecordDoc>) ||
  model<ModuleRecordDoc>("ModuleRecord", moduleRecordSchema);
