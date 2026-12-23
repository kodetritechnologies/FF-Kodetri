import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** Units of measure for products and custom fields: kilogram, piece, litre, ... */
const unitSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    /** Short form shown with values, e.g. "kg". */
    symbol: { type: String, default: "", trim: true },
    /** Older rows kept the symbol here. */
    short_name: { type: String, default: "", trim: true },
    /** What the unit measures, e.g. "weight" or "length". */
    type: { type: String, default: "", trim: true, lowercase: true },
    /** How many base units of its type this unit is (1 for the base unit). */
    conversion_factor: { type: Number, default: 1, min: 0 },
    /** The base unit of its type. One per type. */
    is_default: { type: Boolean, default: false },
    is_active: { type: Boolean, default: true },
  },
  { timestamps },
);

unitSchema.plugin(websiteScopePlugin);

export type UnitDoc = InferSchemaType<typeof unitSchema>;

export const Unit: Model<UnitDoc> =
  (models.Unit as Model<UnitDoc>) || model<UnitDoc>("Unit", unitSchema);
