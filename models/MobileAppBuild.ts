import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

export const BUILD_STATUSES = ["pending", "processing", "completed", "failed", "cancelled"] as const;
export type BuildStatus = (typeof BUILD_STATUSES)[number];

/** One build of the Android app (debug APK or release AAB), made on this server. */
const mobileAppBuildSchema = new Schema(
  {
    type: { type: String, enum: ["debug", "release"], required: true },
    /** apk or aab. */
    format: { type: String, enum: ["apk", "aab"], required: true },
    platform: { type: String, default: "android" },
    app_name: { type: String, default: "" },
    package_name: { type: String, default: "" },
    version_name: { type: String, default: "1.0.0" },
    version_code: { type: Number, default: 1 },
    status: { type: String, enum: BUILD_STATUSES, default: "pending", index: true },
    /** Why a build failed, in one line. */
    error: { type: String, default: "" },
    /** The build output (the last part is kept). */
    log: { type: String, default: "" },
    /** File name under the builds folder. */
    artifact: { type: String, default: "" },
    size: { type: Number, default: 0 },
    started_at: { type: Date, default: null },
    /** Written every few seconds while building; a stale one means the build died with the server. */
    heartbeat_at: { type: Date, default: null },
    /** Set by "Cancel"; the running build stops at its next heartbeat. */
    cancel_requested: { type: Boolean, default: false },
    finished_at: { type: Date, default: null },
    created_by: { type: String, default: "" },
    created_by_name: { type: String, default: "" },
  },
  { timestamps },
);

mobileAppBuildSchema.plugin(websiteScopePlugin);
mobileAppBuildSchema.index({ created_at: -1 });

export type MobileAppBuildDoc = InferSchemaType<typeof mobileAppBuildSchema>;

export const MobileAppBuild: Model<MobileAppBuildDoc> = (models.MobileAppBuild as Model<MobileAppBuildDoc>) || model<MobileAppBuildDoc>("MobileAppBuild", mobileAppBuildSchema);
