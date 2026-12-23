import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

const languageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    /** "en" or "en-US". */
    code: { type: String, required: true, trim: true },
    direction: { type: String, enum: ["ltr", "rtl"], default: "ltr" },
    is_default: { type: Boolean, default: false },
    is_active: { type: Boolean, default: true },
  },
  { timestamps },
);

languageSchema.plugin(websiteScopePlugin);
languageSchema.index({ website_id: 1, code: 1 }, { unique: true });

export type LanguageDoc = InferSchemaType<typeof languageSchema>;

export const Language: Model<LanguageDoc> =
  (models.Language as Model<LanguageDoc>) || model<LanguageDoc>("Language", languageSchema);
