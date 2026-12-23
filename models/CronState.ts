import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/** The last and next run of one scheduled task (see lib/jobs/cron). */
const cronStateSchema = new Schema(
  {
    key: { type: String, required: true },
    next_run_at: { type: Date, default: null },
    running_since: { type: Date, default: null },
    last_run_at: { type: Date, default: null },
    last_status: { type: String, enum: ["", "ok", "failed"], default: "" },
    last_message: { type: String, default: "" },
    last_duration_ms: { type: Number, default: 0 },
    runs: { type: Number, default: 0 },
  },
  { versionKey: false },
);

cronStateSchema.plugin(websiteScopePlugin, { optional: true });
cronStateSchema.index({ website_id: 1, key: 1 }, { unique: true });

export type CronStateDoc = InferSchemaType<typeof cronStateSchema>;

export const CronState: Model<CronStateDoc> = (models.CronState as Model<CronStateDoc>) || model<CronStateDoc>("CronState", cronStateSchema);
