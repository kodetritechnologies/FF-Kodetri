import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/**
 * One background job: queued work that runs outside the request (sending a notification, a
 * campaign, a scheduled task) and is tried again with a growing wait when it fails.
 */
const jobSchema = new Schema(
  {
    name: { type: String, required: true, index: true },
    /** What the admin sees in Background Jobs, e.g. "Email to asha@example.com". */
    label: { type: String, default: "" },
    data: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ["queued", "running", "done", "failed"], default: "queued" },
    attempts: { type: Number, default: 0 },
    max_attempts: { type: Number, default: 3 },
    run_at: { type: Date, default: () => new Date() },
    /** While running: when another worker may take it over (a crash). */
    locked_until: { type: Date, default: null },
    last_error: { type: String, default: "" },
    result: { type: String, default: "" },
    created_at: { type: Date, default: () => new Date() },
    started_at: { type: Date, default: null },
    finished_at: { type: Date, default: null },
  },
  { versionKey: false },
);

jobSchema.plugin(websiteScopePlugin, { optional: true });
jobSchema.index({ status: 1, run_at: 1 });
jobSchema.index({ created_at: -1 });
// Old jobs are removed after 30 days.
jobSchema.index({ created_at: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export type JobDoc = InferSchemaType<typeof jobSchema>;

export const Job: Model<JobDoc> = (models.Job as Model<JobDoc>) || model<JobDoc>("Job", jobSchema);
