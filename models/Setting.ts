import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/**
 * Key/value settings. The document with key "site" holds the identity of one
 * website; other keys hold feature settings for that website.
 */
const settingSchema = new Schema(
  {
    key: { type: String, required: true, trim: true },
    value: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps, minimize: false },
);

settingSchema.plugin(websiteScopePlugin);
settingSchema.index({ website_id: 1, key: 1 }, { unique: true });

export type SettingDoc = InferSchemaType<typeof settingSchema>;

watchSiteContent(settingSchema);

export const Setting: Model<SettingDoc> =
  (models.Setting as Model<SettingDoc>) || model<SettingDoc>("Setting", settingSchema);

export interface SiteSettings {
  name: string;
  url: string;
  type: "informative" | "ecommerce";
  timezone: string;
  defaultLanguage: string;
  languages: string[];
  currency: { code: string; symbol: string; name: string };
}

export interface PaymentGatewaySettings {
  enabled: boolean;
  /** Public identifier (publishable key, key id, client id, merchant id). */
  publicKey: string;
  /** Secret, encrypted with lib/security/crypto. */
  secretEncrypted: string;
}

export type PaymentSettings = Record<
  "stripe" | "razorpay" | "paypal" | "phonepe",
  PaymentGatewaySettings
>;
