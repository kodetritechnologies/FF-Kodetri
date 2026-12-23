import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

export const TRANSFER_STATUSES = ["pending", "shipped", "received", "cancelled"] as const;

/** Stock sent from one warehouse to another. */
const transferSchema = new Schema(
  {
    number: { type: String, required: true },
    from: { type: Schema.Types.ObjectId, ref: "Warehouse", required: true },
    to: { type: Schema.Types.ObjectId, ref: "Warehouse", required: true },
    items: {
      type: [{ _id: false, product: { type: Schema.Types.ObjectId, ref: "Product" }, variant: { type: Schema.Types.ObjectId, ref: "ProductVariant" }, name: String, sku: String, quantity: { type: Number, min: 1 } }],
      default: [],
    },
    status: { type: String, enum: TRANSFER_STATUSES, default: "pending", index: true },
    note: { type: String, default: "" },
    by: { type: String, default: "" },
    history: { type: [{ _id: false, status: String, at: Date, by: String }], default: [] },
  },
  { timestamps },
);

transferSchema.plugin(websiteScopePlugin);
transferSchema.index({ website_id: 1, number: 1 }, { unique: true });

export type StockTransferDoc = InferSchemaType<typeof transferSchema>;

export const StockTransfer: Model<StockTransferDoc> = (models.StockTransfer as Model<StockTransferDoc>) || model<StockTransferDoc>("StockTransfer", transferSchema);
