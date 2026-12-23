import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

export const INQUIRY_STATUSES = ["new", "viewed", "resolved"] as const;

/** A message sent through the website's contact form. */
const inquirySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    /** Free text: acts as the subject or kind of inquiry. */
    inquiry_type: { type: String, required: true, trim: true, maxlength: 100 },
    inquiry: { type: String, default: "", trim: true },
    email: { type: String, default: "", trim: true, lowercase: true },
    phone: { type: String, default: "", trim: true },
    status: { type: String, enum: INQUIRY_STATUSES, default: "new", required: true },
    deleted_at: { type: Date, default: null },
  },
  { timestamps },
);

inquirySchema.plugin(websiteScopePlugin);
inquirySchema.index({ status: 1, deleted_at: 1 });
inquirySchema.index({ created_at: -1 });

export type InquiryDoc = InferSchemaType<typeof inquirySchema>;

export const Inquiry: Model<InquiryDoc> =
  (models.Inquiry as Model<InquiryDoc>) || model<InquiryDoc>("Inquiry", inquirySchema);
