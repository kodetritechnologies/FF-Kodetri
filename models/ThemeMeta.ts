import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

export const THEME_APPROVAL_STATUSES = ["pending", "approved", "rejected"] as const;
export type ThemeApprovalStatus = (typeof THEME_APPROVAL_STATUSES)[number];

/** Maps each catalog `theme_id` to its platform ThemeCategory IDs and Super Admin approval state. */
const themeMetaSchema = new Schema(
  {
    theme_id: { type: String, required: true, unique: true, trim: true, maxlength: 64 },
    category_ids: [{ type: Schema.Types.ObjectId, ref: "ThemeCategory" }],
    approval_status: {
      type: String,
      enum: THEME_APPROVAL_STATUSES,
      default: "approved",
      index: true,
    },
    uploaded_by_website_id: { type: Schema.Types.ObjectId, ref: "Website", default: null },
    uploaded_by_admin_email: { type: String, default: "", trim: true },
    approved_by: { type: String, default: "", trim: true },
    approved_at: { type: Date, default: null },
    rejection_reason: { type: String, default: "", trim: true, maxlength: 300 },
  },
  { timestamps },
);

themeMetaSchema.index({ category_ids: 1 });

export type ThemeMetaDoc = InferSchemaType<typeof themeMetaSchema>;

if (models.ThemeMeta && !models.ThemeMeta.schema.path("approval_status")) {
  delete models.ThemeMeta;
}

export const ThemeMeta: Model<ThemeMetaDoc> =
  (models.ThemeMeta as Model<ThemeMetaDoc>) || model<ThemeMetaDoc>("ThemeMeta", themeMetaSchema);
