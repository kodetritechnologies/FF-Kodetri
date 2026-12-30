import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { MAIL_LOG_STATUSES } from "./MailLog";
import { timestamps } from "./plugins/timestamps";

/**
 * Platform-level email delivery log for emails sent through Super Admin SMTP
 * (Admin OTPs, Super Admin OTPs, password resets, test emails). Auto-expires after 180 days.
 */
const platformMailLogSchema = new Schema(
  {
    to: { type: String, required: true, trim: true, lowercase: true },
    source: { type: String, default: "Platform", trim: true },
    subject: { type: String, default: "", trim: true },
    template: { type: String, default: "Built-in", trim: true },
    status: { type: String, enum: MAIL_LOG_STATUSES, required: true },
    from_name: { type: String, default: "", trim: true },
    from_address: { type: String, default: "", trim: true },
    smtp_host: { type: String, default: "", trim: true },
    error: { type: String, default: "" },
  },
  { timestamps },
);

platformMailLogSchema.index({ created_at: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });
platformMailLogSchema.index({ status: 1, created_at: -1 });

export type PlatformMailLogDoc = InferSchemaType<typeof platformMailLogSchema>;

export const PlatformMailLog: Model<PlatformMailLogDoc> =
  (models.PlatformMailLog as Model<PlatformMailLogDoc>) ||
  model<PlatformMailLogDoc>("PlatformMailLog", platformMailLogSchema);
