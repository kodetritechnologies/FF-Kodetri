import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/** One FAQ group: a titled list of questions and answers, shown in the order stored. */
const faqSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, lowercase: true, trim: true, maxlength: 100 },
    question_answers: {
      type: [
        new Schema(
          {
            ques: { type: String, required: true, trim: true },
            /** Rich text (sanitised HTML). */
            ans: { type: String, required: true, trim: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

faqSchema.plugin(websiteScopePlugin);
faqSchema.index({ website_id: 1, slug: 1 }, { unique: true });

export type FaqDoc = InferSchemaType<typeof faqSchema>;

watchSiteContent(faqSchema);

export const Faq: Model<FaqDoc> = (models.Faq as Model<FaqDoc>) || model<FaqDoc>("Faq", faqSchema);
