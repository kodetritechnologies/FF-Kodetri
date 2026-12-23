import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

export const ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "refunded"] as const;
export const PAYMENT_STATUSES = ["unpaid", "pending", "paid", "partially_paid", "failed", "refunded", "partially_refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

const addressSnapshot = { _id: false, name: String, company: String, email: String, phone: String, line1: String, landmark: String, city: String, state: String, country: String, pincode: String, country_id: String, state_id: String };

/**
 * An order. Everything needed later (names, prices, tax, addresses) is copied in when it is
 * placed, so changing or deleting a product never changes a past order.
 */
const orderSchema = new Schema(
  {
    number: { type: String, required: true },
    customer: { type: Schema.Types.ObjectId, ref: "Customer", default: null, index: true },
    email: { type: String, default: "" },
    phone: { type: String, default: "" },
    items: {
      type: [
        {
          _id: false,
          product: { type: Schema.Types.ObjectId, ref: "Product", default: null },
          variant: { type: Schema.Types.ObjectId, ref: "ProductVariant", default: null },
          name: { type: String, required: true },
          variant_name: { type: String, default: "" },
          sku: { type: String, default: "" },
          image: { type: String, default: "" },
          quantity: { type: Number, required: true, min: 1 },
          mrp: { type: Number, default: 0 },
          unit_price: { type: Number, required: true },
          tax_rate: { type: Number, default: 0 },
          tax: { type: Number, default: 0 },
          total: { type: Number, required: true },
          digital: { type: Boolean, default: false },
          requires_shipping: { type: Boolean, default: true },
          /** Stock taken for this line, per warehouse (empty: unlimited product or a manual line). */
          allocations: { type: [{ _id: false, warehouse: { type: Schema.Types.ObjectId, ref: "Warehouse" }, quantity: Number }], default: [] },
        },
      ],
      default: [],
    },
    subtotal: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    /** Codes used, joined with ", " (typed and automatic coupons). */
    coupon: { type: String, default: "" },
    /** Each coupon with the discount it gave. */
    coupon_lines: { type: [{ _id: false, code: String, discount: Number }], default: [] },
    shipping: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    /** Optional donation the buyer added at checkout (Website Setting → Donations); part of the total. */
    donation: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    /** Amount still to pay (COD balance, or the whole total until paid). */
    due: { type: Number, default: 0 },
    currency: { code: { type: String, default: "" }, symbol: { type: String, default: "" } },
    billing: addressSnapshot,
    shipping_address: addressSnapshot,
    status: { type: String, enum: ORDER_STATUSES, default: "pending", index: true },
    payment_status: { type: String, enum: PAYMENT_STATUSES, default: "unpaid", index: true },
    payment_method: { type: String, default: "" },
    payments: {
      type: [
        {
          gateway: String,
          /** The gateway's order, session or payment id. */
          reference: String,
          amount: Number,
          status: { type: String, enum: ["initiated", "paid", "failed", "refunded"], default: "initiated" },
          note: String,
          at: { type: Date, default: () => new Date() },
        },
      ],
      default: [],
    },
    /** Stock was taken for this order (and is given back once if it is cancelled). */
    stock_taken: { type: Boolean, default: false },
    notes: { type: String, default: "" },
    admin_notes: { type: String, default: "" },
    tags: { type: [String], default: [] },
    tracking: { carrier: { type: String, default: "" }, number: { type: String, default: "" }, url: { type: String, default: "" } },
    history: { type: [{ _id: false, status: String, note: String, by: String, at: { type: Date, default: () => new Date() } }], default: [] },
    downloads: { type: [{ _id: false, product: Schema.Types.ObjectId, token_hash: String, count: { type: Number, default: 0 }, limit: { type: Number, default: null }, expires_at: { type: Date, default: null } }], default: [] },
    source: { type: String, enum: ["web", "admin", "api"], default: "web" },
    placed_ip: { type: String, default: "" },
    created_by: { type: String, default: "" },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

orderSchema.plugin(websiteScopePlugin);
orderSchema.index({ website_id: 1, number: 1 }, { unique: true });
orderSchema.index({ created_at: -1 });
// A customer's orders (account pages, API, coupon limits) and the admin list, newest first.
orderSchema.index({ customer: 1, deleted_at: 1, created_at: -1 });
orderSchema.index({ deleted_at: 1, created_at: -1 });
// The job that cancels unpaid orders left too long.
orderSchema.index({ status: 1, payment_status: 1, created_at: 1 });

export type OrderDoc = InferSchemaType<typeof orderSchema>;

export const Order: Model<OrderDoc> = (models.Order as Model<OrderDoc>) || model<OrderDoc>("Order", orderSchema);
