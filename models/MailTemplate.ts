import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

export const MAIL_TEMPLATE_STATUSES = ["active", "inactive"] as const;

/** An email template. Active templates of a system type (password reset, invitation) replace the built-in email. */
const mailTemplateSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    /** lower_snake_case, e.g. "password_reset". */
    type: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 60,
      default: "custom",
    },
    subject: { type: String, default: "", trim: true, maxlength: 300 },
    /** Rich text (sanitised HTML) with {{variables}}. */
    content: { type: String, default: "" },
    status: { type: String, enum: MAIL_TEMPLATE_STATUSES, default: "active", required: true },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

mailTemplateSchema.plugin(websiteScopePlugin);
mailTemplateSchema.index({ type: 1, status: 1, deleted_at: 1 });

export type MailTemplateDoc = InferSchemaType<typeof mailTemplateSchema>;

export const MailTemplate: Model<MailTemplateDoc> =
  (models.MailTemplate as Model<MailTemplateDoc>) ||
  model<MailTemplateDoc>("MailTemplate", mailTemplateSchema);
