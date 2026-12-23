import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

const slideSchema = new Schema(
  {
    heading: { type: String, default: "", trim: true },
    description: { type: String, default: "", trim: true },
    link: { type: String, default: "", trim: true },
    order: { type: Number, default: 0 },
    image: { type: Schema.Types.ObjectId, ref: "File", required: true },
    /** Copied from the File record so a slider can be rendered without a second lookup. */
    file_path: { type: String, required: true },
    size: { type: Number, default: 0 },
    alt_text: { type: String, default: "", trim: true },
  },
  { _id: false },
);

const sliderSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, lowercase: true, trim: true, maxlength: 100 },
    /** Which devices show this slider. */
    view: { type: String, enum: ["desktop", "mobile", "both"], default: "both", required: true },
    content: { type: [slideSchema], default: [] },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

sliderSchema.plugin(websiteScopePlugin);
sliderSchema.index({ website_id: 1, slug: 1 }, { unique: true });

export type SliderDoc = InferSchemaType<typeof sliderSchema>;

watchSiteContent(sliderSchema);

export const Slider: Model<SliderDoc> =
  (models.Slider as Model<SliderDoc>) || model<SliderDoc>("Slider", sliderSchema);
