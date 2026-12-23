import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { createdOnly } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

const loginLogSchema = new Schema(
  {
    admin: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    /** Store customers sign in too; their attempts are kept apart from the admins'. */
    customer: { type: Schema.Types.ObjectId, ref: "Customer", default: null, index: true },
    kind: { type: String, enum: ["admin", "customer"], default: "admin" },
    email: { type: String, default: "", lowercase: true, trim: true },
    success: { type: Boolean, required: true },
    /** Why a failed attempt failed: bad_credentials, locked, inactive. Empty on success. */
    reason: { type: String, default: "" },
    ip: { type: String, default: "" },
    user_agent: { type: String, default: "" },
  },
  { timestamps: createdOnly },
);

loginLogSchema.plugin(websiteScopePlugin);
loginLogSchema.index({ created_at: -1 });
// Sign-in history is kept for 180 days.
loginLogSchema.index({ created_at: 1 }, { expireAfterSeconds: 180 * 24 * 3600, name: "created_at_ttl" });

export type LoginLogDoc = InferSchemaType<typeof loginLogSchema>;

export const LoginLog: Model<LoginLogDoc> =
  (models.LoginLog as Model<LoginLogDoc>) || model<LoginLogDoc>("LoginLog", loginLogSchema);
