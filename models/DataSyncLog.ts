import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/** One import or export: what, from where, how many records, how it went. */
const dataSyncLogSchema = new Schema(
  {
    action: { type: String, enum: ["Import", "Export"], required: true },
    /** What was moved: "Pages, Blogs", "Projects (module)", "Form submissions", ... */
    model_name: { type: String, required: true, maxlength: 200 },
    /** "WordPress XML", "Backup (.zip)", "CSV", ... */
    source: { type: String, default: "", maxlength: 60 },
    file_name: { type: String, default: "", maxlength: 200 },
    status: { type: String, enum: ["pending", "completed", "failed", "partial_success"], default: "pending" },
    total_records: { type: Number, default: 0 },
    successful_records: { type: Number, default: 0 },
    failed_records: { type: Number, default: 0 },
    /** Skipped because they already exist (same slug). */
    skipped_records: { type: Number, default: 0 },
    error_logs: { type: [String], default: [] },
    actor: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    actor_name: { type: String, default: "" },
    user_agent: { type: String, default: "", maxlength: 300 },
    created_at: { type: Date, default: () => new Date(), index: true },
    finished_at: { type: Date, default: null },
  },
  { versionKey: false },
);

dataSyncLogSchema.plugin(websiteScopePlugin);

export type DataSyncLogDoc = InferSchemaType<typeof dataSyncLogSchema>;

export const DataSyncLog: Model<DataSyncLogDoc> =
  (models.DataSyncLog as Model<DataSyncLogDoc>) || model<DataSyncLogDoc>("DataSyncLog", dataSyncLogSchema);
