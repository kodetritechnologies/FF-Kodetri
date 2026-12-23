import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

const channelTotals = { sent: { type: Number, default: 0 }, failed: { type: Number, default: 0 }, skipped: { type: Number, default: 0 } };

/** One send of a campaign: when, why, and how it went per channel. */
const campaignRunSchema = new Schema(
  {
    campaign: { type: Schema.Types.ObjectId, ref: "Campaign", required: true, index: true },
    reason: { type: String, enum: ["manual", "schedule", "trigger"], required: true },
    status: { type: String, enum: ["running", "completed", "failed"], default: "running" },
    recipients: { type: Number, default: 0 },
    email: channelTotals,
    sms: channelTotals,
    whatsapp: channelTotals,
    errors: { type: [String], default: [] },
    actor_name: { type: String, default: "" },
    started_at: { type: Date, default: () => new Date() },
    finished_at: { type: Date, default: null },
  },
  { versionKey: false, suppressReservedKeysWarning: true },
);

campaignRunSchema.plugin(websiteScopePlugin);
campaignRunSchema.index({ started_at: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

export type CampaignRunDoc = InferSchemaType<typeof campaignRunSchema>;

export const CampaignRun: Model<CampaignRunDoc> =
  (models.CampaignRun as Model<CampaignRunDoc>) || model<CampaignRunDoc>("CampaignRun", campaignRunSchema);
