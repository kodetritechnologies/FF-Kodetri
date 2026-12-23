import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { createdOnly } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

export const STOCK_ACTIONS = ["adjustment", "restock", "fulfillment", "return", "transfer_out", "transfer_in", "cancelled"] as const;

/** Every stock movement, with what it changed and why. */
const inventoryLogSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true, index: true },
    variant: { type: Schema.Types.ObjectId, ref: "ProductVariant", required: true },
    warehouse: { type: Schema.Types.ObjectId, ref: "Warehouse", required: true, index: true },
    change: { type: Number, required: true },
    resulting: { type: Number, required: true },
    action: { type: String, enum: STOCK_ACTIONS, required: true },
    note: { type: String, default: "" },
    by: { type: String, default: "" },
    /** The order or transfer number behind the movement. */
    reference: { type: String, default: "" },
  },
  { timestamps: createdOnly },
);

inventoryLogSchema.plugin(websiteScopePlugin);
inventoryLogSchema.index({ created_at: -1 });

export type InventoryLogDoc = InferSchemaType<typeof inventoryLogSchema>;

export const InventoryLog: Model<InventoryLogDoc> = (models.InventoryLog as Model<InventoryLogDoc>) || model<InventoryLogDoc>("InventoryLog", inventoryLogSchema);
