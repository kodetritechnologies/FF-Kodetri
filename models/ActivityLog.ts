import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { createdOnly } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

const activityLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    actor_name: { type: String, default: "System" },
    /** Module the action belongs to, for example "Page" or "Order". */
    module: { type: String, required: true, index: true },
    /** What happened: created, updated, trashed, restored, deleted, login, ... */
    action: { type: String, required: true },
    target_id: { type: String, default: "" },
    summary: { type: String, default: "" },
    meta: { type: Schema.Types.Mixed, default: {} },
    ip: { type: String, default: "" },
    user_agent: { type: String, default: "" },
    /** The record as it was after this action (secrets left out), compared by "View Changes". */
    snapshot: { type: Schema.Types.Mixed, default: undefined },
  },
  { timestamps: createdOnly },
);

activityLogSchema.plugin(websiteScopePlugin);
activityLogSchema.index({ created_at: -1 });
activityLogSchema.index({ module: 1, target_id: 1, created_at: -1 });

export type ActivityLogDoc = InferSchemaType<typeof activityLogSchema>;

export const ActivityLog: Model<ActivityLogDoc> =
  (models.ActivityLog as Model<ActivityLogDoc>) ||
  model<ActivityLogDoc>("ActivityLog", activityLogSchema);
