import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

export const MAIL_LOG_STATUSES = ["Sent", "Failed", "Skipped"] as const;

/**
 * One email the system tried to send. The message body is not kept: it can hold private links
 * such as password-reset addresses. Entries are removed automatically after 180 days.
 */
const mailLogSchema = new Schema(
  {
    to: { type: String, required: true, trim: true, lowercase: true },
    /** What sent it, e.g. "Password reset" or "Notification: New Form Submission". */
    source: { type: String, default: "System", trim: true },
    subject: { type: String, default: "", trim: true },
    /** Mail Template used, or "Built-in". */
    template: { type: String, default: "Built-in", trim: true },
    status: { type: String, enum: MAIL_LOG_STATUSES, required: true },
    from_name: { type: String, default: "", trim: true },
    from_address: { type: String, default: "", trim: true },
    smtp_host: { type: String, default: "", trim: true },
    error: { type: String, default: "" },
  },
  { timestamps },
);

mailLogSchema.plugin(websiteScopePlugin, { optional: true });
mailLogSchema.index({ created_at: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });
mailLogSchema.index({ status: 1, created_at: -1 });

export type MailLogDoc = InferSchemaType<typeof mailLogSchema>;

export const MailLog: Model<MailLogDoc> =
  (models.MailLog as Model<MailLogDoc>) || model<MailLogDoc>("MailLog", mailLogSchema);
