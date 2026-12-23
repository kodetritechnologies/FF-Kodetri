import { Schema as MongooseSchema, type Schema, type Types } from "mongoose";

/**
 * Trash support. Adds `deleted_at`, hides trashed documents from normal queries,
 * and adds trash() / restore() on documents.
 *
 * To include trashed documents in a query, pass the option `{ withTrashed: true }`
 * or filter on `deleted_at` explicitly.
 */
export function softDeletePlugin(schema: Schema): void {
  schema.add({
    deleted_at: { type: Date, default: null, index: true },
    deleted_by: { type: MongooseSchema.Types.ObjectId, default: null },
  });

  const hideTrashed = function (this: {
    getFilter(): Record<string, unknown>;
    getOptions(): Record<string, unknown>;
    where(filter: Record<string, unknown>): unknown;
  }) {
    if (this.getOptions().withTrashed) return;
    if ("deleted_at" in this.getFilter()) return;
    this.where({ deleted_at: null });
  };

  schema.pre("find", hideTrashed);
  schema.pre("findOne", hideTrashed);
  schema.pre("countDocuments", hideTrashed);
  schema.pre("findOneAndUpdate", hideTrashed);
  schema.pre("updateOne", hideTrashed);
  schema.pre("updateMany", hideTrashed);

  schema.methods.trash = function (by?: Types.ObjectId | null) {
    this.deleted_at = new Date();
    this.deleted_by = by ?? null;
    return this.save();
  };

  schema.methods.restore = function () {
    this.deleted_at = null;
    this.deleted_by = null;
    return this.save();
  };
}
