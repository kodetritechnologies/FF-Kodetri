import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

export const COUPON_TYPES = ["percentage", "fixed", "free_shipping", "buy_x_get_y"] as const;

/** A discount code customers type at checkout. */
const couponSchema = new Schema(
  {
    code: { type: String, required: true, uppercase: true, trim: true, maxlength: 50 },
    description: { type: String, default: "" },
    type: { type: String, enum: COUPON_TYPES, default: "percentage" },
    /** Percent (1–100) or an amount, by type. Buy X Get Y uses buy_qty / get_qty / get_percent. */
    value: { type: Number, default: 0, min: 0 },
    /** Most a percentage coupon takes off (empty: no limit). */
    max_discount: { type: Number, default: null },
    min_subtotal: { type: Number, default: 0 },
    starts_at: { type: Date, default: null },
    ends_at: { type: Date, default: null },
    /** 0: unlimited. */
    usage_limit: { type: Number, default: 0 },
    per_customer_limit: { type: Number, default: 0 },
    used_count: { type: Number, default: 0 },
    first_order_only: { type: Boolean, default: false },
    /** Only these products / categories count towards the discount (empty: everything). */
    products: [{ type: Schema.Types.ObjectId, ref: "Product" }],
    categories: [{ type: Schema.Types.ObjectId, ref: "Category" }],
    customers: [{ type: Schema.Types.ObjectId, ref: "Customer" }],
    /** Buy X Get Y: for every buy_qty items, get_qty more (the cheapest) at get_percent off (100 = free). */
    buy_qty: { type: Number, default: 1, min: 1 },
    get_qty: { type: Number, default: 1, min: 1 },
    get_percent: { type: Number, default: 100, min: 1, max: 100 },
    /** Applied by itself in the cart, without typing the code. */
    auto_apply: { type: Boolean, default: false },
    /** May be used together with other stackable coupons. */
    stackable: { type: Boolean, default: false },
    /** Higher goes first when several automatic coupons fit. */
    priority: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
    created_by: { type: String, default: "" },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

couponSchema.plugin(websiteScopePlugin);
couponSchema.index({ website_id: 1, code: 1 }, { unique: true });
couponSchema.index({ auto_apply: 1, active: 1, priority: -1 });

export type CouponDoc = InferSchemaType<typeof couponSchema>;

export const Coupon: Model<CouponDoc> = (models.Coupon as Model<CouponDoc>) || model<CouponDoc>("Coupon", couponSchema);
