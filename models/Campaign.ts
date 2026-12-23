import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** A marketing campaign: what to send on which channels, to whom and when. */
const campaignSchema = new Schema(
  {
    name: { type: String, required: [true, "Campaign Name is required"], trim: true, maxlength: 150 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    channels: { type: [String], default: [] },
    trigger_forms: [{ type: Schema.Types.ObjectId, ref: "Form" }],
    trigger_inquiry: { type: Boolean, default: false },
    campaign_type: { type: String, enum: ["immediate", "scheduled", "interval", "event"], default: "immediate" },
    target_date: { type: String, default: "" },
    target_time: { type: String, default: "" },
    frequency: { type: String, enum: ["daily", "weekly", "monthly"], default: "daily" },
    repeat_days: { type: [Number], default: [1, 2, 3, 4, 5] },
    day_of_month: { type: Number, default: 1 },
    start_date: { type: String, default: "" },
    end_date: { type: String, default: "" },
    start_time: { type: String, default: "" },
    audience_forms: [{ type: Schema.Types.ObjectId, ref: "Form" }],
    audience_inquiries: { type: Boolean, default: false },
    audience_list: { type: String, default: "" },
    email: { subject: { type: String, default: "" }, body: { type: String, default: "" } },
    sms: { message: { type: String, default: "" } },
    whatsapp: {
      message: { type: String, default: "" },
      /** A photo or file from the media library sent with the message. */
      attachment: { type: Schema.Types.ObjectId, ref: "File", default: null },
    },
    /** When the scheduler sends it next; empty when nothing is planned. */
    next_run_at: { type: Date, default: null, index: true },
    last_run_at: { type: Date, default: null },
    /** Set while a run is in progress, so two servers never send the same run. */
    running_since: { type: Date, default: null },
    paused: { type: Boolean, default: false },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

campaignSchema.plugin(websiteScopePlugin);
campaignSchema.index({ website_id: 1, slug: 1 }, { unique: true });

export type CampaignDoc = InferSchemaType<typeof campaignSchema>;

export const Campaign: Model<CampaignDoc> = (models.Campaign as Model<CampaignDoc>) || model<CampaignDoc>("Campaign", campaignSchema);
