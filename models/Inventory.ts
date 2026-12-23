import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** How many of one variant one warehouse holds. */
const inventorySchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true, index: true },
    variant: { type: Schema.Types.ObjectId, ref: "ProductVariant", required: true },
    warehouse: { type: Schema.Types.ObjectId, ref: "Warehouse", required: true, index: true },
    quantity: { type: Number, default: 0, min: 0 },
  },
  { timestamps },
);

inventorySchema.plugin(websiteScopePlugin);
inventorySchema.index({ website_id: 1, variant: 1, warehouse: 1 }, { unique: true });

export type InventoryDoc = InferSchemaType<typeof inventorySchema>;

export const Inventory: Model<InventoryDoc> = (models.Inventory as Model<InventoryDoc>) || model<InventoryDoc>("Inventory", inventorySchema);
