import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { createdOnly } from "./plugins/timestamps";

export const PLATFORM_SESSION_KINDS = ["super_admin"] as const;
export type PlatformSessionKind = (typeof PLATFORM_SESSION_KINDS)[number];

/** Sign-in session for Super Admin (/super-admin on platform). */
const platformSessionSchema = new Schema(
  {
    kind: { type: String, enum: PLATFORM_SESSION_KINDS, required: true, index: true },
    user_id: { type: Schema.Types.ObjectId, required: true, index: true },
    token_hash: { type: String, required: true, unique: true },
    ip: { type: String, default: "" },
    user_agent: { type: String, default: "" },
    last_used_at: { type: Date, default: () => new Date() },
    expires_at: { type: Date, required: true },
  },
  { timestamps: createdOnly },
);

platformSessionSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
platformSessionSchema.index({ kind: 1, user_id: 1 });

export type PlatformSessionDoc = InferSchemaType<typeof platformSessionSchema>;

if (
  models.PlatformSession &&
  (models.PlatformSession.schema.path("kind") as unknown as { enumValues?: string[] })?.enumValues?.includes("owner")
) {
  delete models.PlatformSession;
}

export const PlatformSession: Model<PlatformSessionDoc> =
  (models.PlatformSession as Model<PlatformSessionDoc>) ||
  model<PlatformSessionDoc>("PlatformSession", platformSessionSchema);
