import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/**
 * A message in the header bell. One entry for all admins; each admin reads it on their own
 * (read_by). `module` decides who sees it: admins who may view that module.
 */
const adminNotificationSchema = new Schema(
  {
    event: { type: String, default: "general" },
    title: { type: String, required: true, maxlength: 200 },
    text: { type: String, default: "", maxlength: 500 },
    /** Where clicking it leads, inside the admin panel. */
    link: { type: String, default: "" },
    icon: { type: String, default: "bell" },
    module: { type: String, default: "Dashboard" },
    read_by: [{ type: Schema.Types.ObjectId, ref: "Admin" }],
    created_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);

adminNotificationSchema.plugin(websiteScopePlugin);
adminNotificationSchema.index({ created_at: -1 });
adminNotificationSchema.index({ created_at: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

export type AdminNotificationDoc = InferSchemaType<typeof adminNotificationSchema>;

export const AdminNotification: Model<AdminNotificationDoc> =
  (models.AdminNotification as Model<AdminNotificationDoc>) || model<AdminNotificationDoc>("AdminNotification", adminNotificationSchema);
