import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { softDeletePlugin } from "./plugins/soft-delete";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** A person who can sign in to the admin panel: the main administrator or a team member. */
const adminSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    /** Empty until an invited team member sets a password. */
    password_hash: { type: String, default: "", select: false },
    first_name: { type: String, required: true, trim: true },
    last_name: { type: String, default: "", trim: true },
    phone: { type: String, default: "", trim: true },
    /** Postal address, on the profile only. */
    address: {
      type: { _id: false, street: String, city: String, state: String, country: String, zip: String },
      default: () => ({}),
    },
    /** Address of the profile photo (a 256 × 256 square), or empty. */
    avatar: { type: String, default: "" },
    role: { type: Schema.Types.ObjectId, ref: "Role", required: true },
    /** The account created by the install wizard. It cannot be deleted or demoted. */
    is_primary: { type: Boolean, default: false },
    status: { type: String, enum: ["active", "inactive", "invited"], default: "active" },
    email_verified_at: { type: Date, default: null },
    last_login_at: { type: Date, default: null },
    login_attempts: { type: Number, default: 0 },
    locked_until: { type: Date, default: null },
    two_factor_enabled: { type: Boolean, default: false },
    /** The authenticator app secret, encrypted. Set while 2FA is being turned on, kept while it is on. */
    two_factor_secret: { type: String, default: "", select: false },
    /** SHA-256 of each unused backup code. */
    two_factor_backup_hashes: { type: [String], default: [], select: false },
    two_factor_enabled_at: { type: Date, default: null },
    /** Browsers that skip the 2FA step for 30 days ("Remember this device"). */
    trusted_devices: {
      type: [{ token_hash: String, expires_at: Date, user_agent: String, _id: false }],
      default: [],
      select: false,
    },
    /** Wrong 2FA codes in a row; the account locks after too many. */
    two_factor_attempts: { type: Number, default: 0, select: false },
    /** Time step of the last accepted 2FA code, so the same code cannot be used twice. */
    two_factor_last_step: { type: Number, default: 0, select: false },
    /** Email login code: its SHA-256, when it stops working, wrong tries, when it was sent. */
    login_code_hash: { type: String, default: "", select: false },
    login_code_expires_at: { type: Date, default: null, select: false },
    login_code_attempts: { type: Number, default: 0, select: false },
    login_code_sent_at: { type: Date, default: null, select: false },
    /** SHA-256 of the one-time token sent by email. The token itself is never stored. */
    reset_token_hash: { type: String, default: "", select: false },
    reset_expires_at: { type: Date, default: null, select: false },
    invite_token_hash: { type: String, default: "", select: false },
    invite_expires_at: { type: Date, default: null, select: false },
  },
  { timestamps },
);

adminSchema.virtual("name").get(function () {
  return `${this.first_name} ${this.last_name}`.trim();
});

adminSchema.plugin(softDeletePlugin);
adminSchema.plugin(websiteScopePlugin);

export type AdminDoc = InferSchemaType<typeof adminSchema>;

adminSchema.index({ website_id: 1, email: 1 }, { unique: true });
adminSchema.index({ email: 1, status: 1 });
adminSchema.index({ reset_token_hash: 1 }, { partialFilterExpression: { reset_token_hash: { $gt: "" } } });
adminSchema.index({ invite_token_hash: 1 }, { partialFilterExpression: { invite_token_hash: { $gt: "" } } });

if (models.Admin && models.Admin.schema.path("owner_id")) {
  delete models.Admin;
}

export const Admin: Model<AdminDoc> =
  (models.Admin as Model<AdminDoc>) || model<AdminDoc>("Admin", adminSchema);
