import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** Workflow statuses, grouped by what they apply to (content, order, inquiry, ...). */
const statusSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true },
    group: { type: String, required: true, trim: true, lowercase: true },
    /** A Bootstrap colour name (primary, secondary, success, info, danger, warning). Older rows may hold a hex code. */
    color: { type: String, default: "secondary" },
    short_descr: { type: String, default: "", trim: true, maxlength: 200 },
    /** The status new records of this group start with. One per group. */
    is_default: { type: Boolean, default: false },
    sort_order: { type: Number, default: 0 },
    /** Built-in statuses are relied on by the app and cannot be deleted. */
    is_system: { type: Boolean, default: false },
  },
  { timestamps, collection: "statuses" },
);

statusSchema.plugin(websiteScopePlugin);
statusSchema.index({ website_id: 1, group: 1, slug: 1 }, { unique: true });

export type StatusDoc = InferSchemaType<typeof statusSchema>;

export const Status: Model<StatusDoc> =
  (models.Status as Model<StatusDoc>) || model<StatusDoc>("Status", statusSchema);
