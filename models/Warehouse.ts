import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

export const WAREHOUSE_STATUSES = ["active", "inactive", "maintenance", "full"] as const;

/** A place where stock is kept. One warehouse is the default for new stock and web orders. */
const warehouseSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    status: { type: String, enum: WAREHOUSE_STATUSES, default: "active" },
    description: { type: String, default: "" },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    emergency_contact: { type: String, default: "" },
    address: { type: String, default: "" },
    country: { type: Schema.Types.ObjectId, ref: "Region", default: null },
    state: { type: Schema.Types.ObjectId, ref: "Region", default: null },
    city: { type: Schema.Types.ObjectId, ref: "Region", default: null },
    pincode: { type: String, default: "" },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    is_default: { type: Boolean, default: false },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

warehouseSchema.plugin(websiteScopePlugin);

export type WarehouseDoc = InferSchemaType<typeof warehouseSchema>;

export const Warehouse: Model<WarehouseDoc> = (models.Warehouse as Model<WarehouseDoc>) || model<WarehouseDoc>("Warehouse", warehouseSchema);
