import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

const currencySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    symbol: { type: String, required: true, trim: true },
    /** Optional icon class shown next to the currency, e.g. "bi-currency-rupee". */
    icon: { type: String, default: "", trim: true },
    is_default: { type: Boolean, default: false },
    is_active: { type: Boolean, default: true },
  },
  { timestamps },
);

currencySchema.plugin(websiteScopePlugin);
currencySchema.index({ website_id: 1, code: 1 }, { unique: true });

export type CurrencyDoc = InferSchemaType<typeof currencySchema>;

watchSiteContent(currencySchema);

export const Currency: Model<CurrencyDoc> =
  (models.Currency as Model<CurrencyDoc>) || model<CurrencyDoc>("Currency", currencySchema);
