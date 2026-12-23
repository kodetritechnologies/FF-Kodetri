import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

/** Platform-wide language managed in Super Admin for website registration. */
const platformLanguageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    code: { type: String, required: true, unique: true, trim: true, maxlength: 10 },
    direction: { type: String, enum: ["ltr", "rtl"], default: "ltr" },
    is_default: { type: Boolean, default: false, index: true },
    is_active: { type: Boolean, default: true, index: true },
  },
  { timestamps },
);

platformLanguageSchema.index({ is_default: -1, name: 1 });

export type PlatformLanguageDoc = InferSchemaType<typeof platformLanguageSchema>;

if (models.PlatformLanguage && !models.PlatformLanguage.schema.path("is_default")) {
  delete models.PlatformLanguage;
}

export const PlatformLanguage: Model<PlatformLanguageDoc> =
  (models.PlatformLanguage as Model<PlatformLanguageDoc>) ||
  model<PlatformLanguageDoc>("PlatformLanguage", platformLanguageSchema);
