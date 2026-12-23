import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

/** Platform-wide IANA timezone managed in Super Admin for website registration. */
const platformTimezoneSchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
    label: { type: String, required: true, trim: true, maxlength: 140 },
    is_default: { type: Boolean, default: false, index: true },
    is_active: { type: Boolean, default: true, index: true },
  },
  { timestamps },
);

platformTimezoneSchema.index({ is_default: -1, name: 1 });

export type PlatformTimezoneDoc = InferSchemaType<typeof platformTimezoneSchema>;

if (models.PlatformTimezone && !models.PlatformTimezone.schema.path("is_default")) {
  delete models.PlatformTimezone;
}

export const PlatformTimezone: Model<PlatformTimezoneDoc> =
  (models.PlatformTimezone as Model<PlatformTimezoneDoc>) ||
  model<PlatformTimezoneDoc>("PlatformTimezone", platformTimezoneSchema);
