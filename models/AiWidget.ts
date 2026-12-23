import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/** A saved "Ask your dashboard" answer: the question, the checked query plan and its card size. */
const aiWidgetSchema = new Schema(
  {
    admin: { type: Schema.Types.ObjectId, ref: "Admin", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    prompt: { type: String, default: "", maxlength: 1000 },
    spec: { type: Schema.Types.Mixed, required: true },
    /** Bootstrap columns out of 12: 4 = a third, 6 = half, 12 = full width. */
    width: { type: Number, enum: [4, 6, 12], default: 6 },
    position: { type: Number, default: 0 },
    created_at: { type: Date, default: () => new Date() },
    updated_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);

aiWidgetSchema.plugin(websiteScopePlugin);
aiWidgetSchema.index({ admin: 1, position: 1 });

export type AiWidgetDoc = InferSchemaType<typeof aiWidgetSchema>;

export const AiWidget: Model<AiWidgetDoc> = (models.AiWidget as Model<AiWidgetDoc>) || model<AiWidgetDoc>("AiWidget", aiWidgetSchema);
