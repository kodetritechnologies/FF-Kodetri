import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** One saved address of a customer. */
const addressSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, default: "", trim: true, maxlength: 30 },
  line1: { type: String, required: true, trim: true, maxlength: 300 },
  landmark: { type: String, default: "", trim: true, maxlength: 200 },
  city: { type: String, required: true, trim: true, maxlength: 120 },
  state: { type: String, default: "", trim: true, maxlength: 120 },
  country: { type: String, required: true, trim: true, maxlength: 120 },
  pincode: { type: String, required: true, trim: true, maxlength: 20 },
  /** Region ids (Master → Region), used for the store's tax rules. */
  country_id: { type: String, default: "" },
  state_id: { type: String, default: "" },
  type: { type: String, enum: ["shipping", "billing", "both"], default: "both" },
  is_default: { type: Boolean, default: false },
});

/** A store customer (separate from admins: own sign-in, own pages under /account). */
const customerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, default: null, lowercase: true, trim: true },
    phone: { type: String, default: "", trim: true },
    /** Business name, for invoices (optional). */
    company: { type: String, default: "", trim: true, maxlength: 150 },
    password_hash: { type: String, default: "" },
    status: { type: String, enum: ["active", "inactive", "blocked"], default: "active", index: true },
    gender: { type: String, enum: ["", "male", "female", "other", "prefer_not_to_say"], default: "" },
    date_of_birth: { type: String, default: "" },
    avatar: { type: String, default: "" },
    email_verified_at: { type: Date, default: null },
    last_login_at: { type: Date, default: null },
    /** Wrong passwords or codes in a row; the account waits a while after too many. */
    failed_logins: { type: Number, default: 0 },
    locked_until: { type: Date, default: null },
    login_code_hash: { type: String, default: "" },
    login_code_expires: { type: Date, default: null },
    login_code_attempts: { type: Number, default: 0 },
    reset_token_hash: { type: String, default: "" },
    reset_expires: { type: Date, default: null },
    addresses: { type: [addressSchema], default: [] },
    wallet_balance: { type: Number, default: 0 },
    marketing_opt_in: { type: Boolean, default: false },
    /** Answers to the extra sign-up fields (Settings → Customer Register Form), by field key. */
    extra: { type: Schema.Types.Mixed, default: {} },
    created_by: { type: String, default: "" },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

customerSchema.plugin(websiteScopePlugin);
customerSchema.index({ website_id: 1, email: 1 }, { unique: true, partialFilterExpression: { email: { $type: "string" } } });
customerSchema.index({ website_id: 1, phone: 1 });
customerSchema.index({ reset_token_hash: 1 }, { partialFilterExpression: { reset_token_hash: { $gt: "" } } });

export type CustomerDoc = InferSchemaType<typeof customerSchema>;
export type CustomerAddress = InferSchemaType<typeof addressSchema>;

export const Customer: Model<CustomerDoc> = (models.Customer as Model<CustomerDoc>) || model<CustomerDoc>("Customer", customerSchema);
