import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/** One line in a customer's wallet: money added (credit) or spent / taken away (debit). Never edited. */
const walletEntrySchema = new Schema(
  {
    customer: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    type: { type: String, enum: ["credit", "debit"], required: true },
    amount: { type: Number, required: true, min: 0 },
    /** The balance right after this line. */
    balance: { type: Number, required: true },
    note: { type: String, default: "" },
    /** Why: "admin" (added by hand), "order" (paid an order), "refund" (refund to wallet), "reversal". */
    source: { type: String, default: "admin" },
    order: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    order_number: { type: String, default: "" },
    currency: { type: String, default: "" },
    by: { type: String, default: "" },
  },
  { timestamps: { createdAt: "created_at", updatedAt: false }, versionKey: false },
);
walletEntrySchema.plugin(websiteScopePlugin);
walletEntrySchema.index({ customer: 1, created_at: -1 });
walletEntrySchema.index({ created_at: -1 });

export type WalletEntryDoc = InferSchemaType<typeof walletEntrySchema>;

export const WalletEntry: Model<WalletEntryDoc> = (models.WalletEntry as Model<WalletEntryDoc>) || model<WalletEntryDoc>("WalletEntry", walletEntrySchema);
