import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { MAIL_TEMPLATE_STATUSES } from "./MailTemplate";
import { timestamps } from "./plugins/timestamps";

/** Platform-level email templates managed in Super Admin (Admin OTPs, invites, resets). */
const platformMailTemplateSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    type: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 60,
      default: "custom",
    },
    subject: { type: String, default: "", trim: true, maxlength: 300 },
    content: { type: String, default: "" },
    status: { type: String, enum: MAIL_TEMPLATE_STATUSES, default: "active", required: true },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

platformMailTemplateSchema.index({ type: 1, status: 1, deleted_at: 1 });

export type PlatformMailTemplateDoc = InferSchemaType<typeof platformMailTemplateSchema>;

export const PlatformMailTemplate: Model<PlatformMailTemplateDoc> =
  (models.PlatformMailTemplate as Model<PlatformMailTemplateDoc>) ||
  model<PlatformMailTemplateDoc>("PlatformMailTemplate", platformMailTemplateSchema);
