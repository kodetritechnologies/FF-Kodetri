import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";

/** Platform operator who signs in at /admin/login on the platform host to manage all Owners and Websites. */
const superAdminSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash: { type: String, default: "", select: false },
    status: { type: String, enum: ["active", "inactive"], default: "active", index: true },
    is_primary: { type: Boolean, default: false },
    last_login_at: { type: Date, default: null },
    login_attempts: { type: Number, default: 0 },
    locked_until: { type: Date, default: null },
  },
  { timestamps },
);

export type SuperAdminDoc = InferSchemaType<typeof superAdminSchema>;

export const SuperAdmin: Model<SuperAdminDoc> =
  (models.SuperAdmin as Model<SuperAdminDoc>) || model<SuperAdminDoc>("SuperAdmin", superAdminSchema);
