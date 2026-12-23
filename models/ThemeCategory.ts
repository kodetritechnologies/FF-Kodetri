import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

/** Platform-wide multi-use Category (theme, industry, website, module, or custom types) managed in Super Admin. */
const themeCategorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 150,
      match: /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/,
    },
    /** Purpose/module this category belongs to: "theme", "website", "industry", "module", ... */
    type: { type: String, required: true, lowercase: true, trim: true, default: "theme", index: true },
    parent: { type: Schema.Types.ObjectId, ref: "ThemeCategory", default: null, index: true },
    description: { type: String, default: "", trim: true, maxlength: 300 },
    sort_order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true, index: true },
  },
  { timestamps },
);

themeCategorySchema.index({ type: 1, sort_order: 1, name: 1 });

export type ThemeCategoryDoc = InferSchemaType<typeof themeCategorySchema>;

if (models.ThemeCategory && !models.ThemeCategory.schema.path("type")) {
  delete models.ThemeCategory;
}

export const ThemeCategory: Model<ThemeCategoryDoc> =
  (models.ThemeCategory as Model<ThemeCategoryDoc>) ||
  model<ThemeCategoryDoc>("ThemeCategory", themeCategorySchema);
