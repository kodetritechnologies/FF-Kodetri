import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

/** Platform-wide currency managed in Super Admin for website registration and regions. */
const platformCurrencySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 5 },
    symbol: { type: String, required: true, trim: true, maxlength: 10 },
    icon: { type: String, default: "", trim: true, maxlength: 50 },
    is_default: { type: Boolean, default: false, index: true },
    is_active: { type: Boolean, default: true, index: true },
  },
  { timestamps },
);

platformCurrencySchema.index({ is_default: -1, name: 1 });

export type PlatformCurrencyDoc = InferSchemaType<typeof platformCurrencySchema>;

if (models.PlatformCurrency && !models.PlatformCurrency.schema.path("is_active")) {
  delete models.PlatformCurrency;
}

export const PlatformCurrency: Model<PlatformCurrencyDoc> =
  (models.PlatformCurrency as Model<PlatformCurrencyDoc>) ||
  model<PlatformCurrencyDoc>("PlatformCurrency", platformCurrencySchema);
