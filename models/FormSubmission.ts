import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** One submission of a Form Builder form. */
const formSubmissionSchema = new Schema(
  {
    form: { type: Schema.Types.ObjectId, ref: "Form", required: true, index: true },
    /** The form's name when it was submitted. */
    form_name: { type: String, default: "" },
    /** The visitor's email, when the form has an email field. */
    email: { type: String, default: "", lowercase: true, trim: true },
    /** Answers keyed by field name: text, a list for checkboxes, file paths for uploads. */
    values: { type: Schema.Types.Mixed, default: {} },
    ip: { type: String, default: "" },
  },
  { timestamps, minimize: false },
);

formSubmissionSchema.plugin(websiteScopePlugin);
formSubmissionSchema.index({ form: 1, created_at: -1 });

export type FormSubmissionDoc = InferSchemaType<typeof formSubmissionSchema>;

export const FormSubmission: Model<FormSubmissionDoc> =
  (models.FormSubmission as Model<FormSubmissionDoc>) || model<FormSubmissionDoc>("FormSubmission", formSubmissionSchema);
