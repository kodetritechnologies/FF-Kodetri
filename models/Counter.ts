import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/** Running numbers (order numbers per day, month or year), raised atomically. */
const counterSchema = new Schema({ key: { type: String, required: true }, value: { type: Number, default: 0 } }, { versionKey: false });

counterSchema.plugin(websiteScopePlugin);
counterSchema.index({ website_id: 1, key: 1 }, { unique: true });

export type CounterDoc = InferSchemaType<typeof counterSchema>;

export const Counter: Model<CounterDoc> = (models.Counter as Model<CounterDoc>) || model<CounterDoc>("Counter", counterSchema);
