import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

/**
 * Unscoped platform-wide settings configured in Super Admin (e.g. "credentials:smtp",
 * "payments"). Separate from `Setting` so platform credentials never mix with tenant websites.
 */
const platformSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps, minimize: false },
);

export type PlatformSettingDoc = InferSchemaType<typeof platformSettingSchema>;

export const PlatformSetting: Model<PlatformSettingDoc> =
  (models.PlatformSetting as Model<PlatformSettingDoc>) ||
  model<PlatformSettingDoc>("PlatformSetting", platformSettingSchema);
