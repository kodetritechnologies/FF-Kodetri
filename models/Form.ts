import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** A form made in the Form Builder. `content` holds the rows, columns and fields. */
const formSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    /** Where submissions are emailed. */
    emails: { type: [String], default: [] },
    send_email_to_visitor: { type: Boolean, default: false },
    hide_label: { type: Boolean, default: false },
    /** id and class of the form on the website. */
    form_id: { type: String, default: "", trim: true },
    form_class: { type: String, default: "", trim: true },
    success_message: { type: String, default: "Form submitted successfully!", trim: true },
    content: { type: Schema.Types.Mixed, default: [] },
    adminEmail: {
      to: { type: String, default: "" },
      subject: { type: String, default: "" },
      body: { type: String, default: "" },
    },
    customerEmail: {
      subject: { type: String, default: "" },
      body: { type: String, default: "" },
    },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps, minimize: false },
);

formSchema.plugin(websiteScopePlugin);
formSchema.index({ website_id: 1, slug: 1 }, { unique: true });

export type FormDoc = InferSchemaType<typeof formSchema>;

export const Form: Model<FormDoc> = (models.Form as Model<FormDoc>) || model<FormDoc>("Form", formSchema);
