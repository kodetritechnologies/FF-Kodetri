import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

const THIRTY_DAYS = 30 * 24 * 60 * 60;

/**
 * One run of Products → Import Products: the file's options and progress. The rows themselves
 * are kept in ProductImportChunk documents and worked through by the "products.import" job.
 */
const productImportSchema = new Schema(
  {
    file_name: { type: String, default: "", maxlength: 200 },
    /** "CSV", "Excel (.xlsx)" or "Shopify CSV". */
    source: { type: String, default: "CSV" },
    /** "standalone" (the Export columns) or "shopify" (a Shopify product export). */
    format: { type: String, enum: ["standalone", "shopify"], default: "standalone" },
    /** Shopify files: download the images, create missing categories and brands. */
    download_images: { type: Boolean, default: true },
    create_missing: { type: Boolean, default: true },
    mode: { type: String, enum: ["create_update", "update_only", "create_only"], default: "create_update" },
    match_by: { type: String, enum: ["auto", "id", "sku", "slug"], default: "auto" },
    /** Column keys the file has (a missing column leaves that field unchanged on update). */
    columns: { type: [String], default: [] },
    /** "Stock: <warehouse>" columns that matched a warehouse. */
    warehouses: { type: [{ _id: false, key: String, id: String, name: String }], default: [] },
    status: { type: String, enum: ["queued", "running", "done", "failed"], default: "queued" },
    /** Products (groups of rows) in the file, and spreadsheet rows. */
    total: { type: Number, default: 0 },
    rows: { type: Number, default: 0 },
    chunks: { type: Number, default: 0 },
    processed: { type: Number, default: 0 },
    created: { type: Number, default: 0 },
    updated: { type: Number, default: 0 },
    skipped: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    /** Problems and notes per row, for the error report. */
    problems: { type: [{ _id: false, line: Number, name: String, action: String, level: String, message: String }], default: [] },
    error: { type: String, default: "" },
    /** Times the background job failed on this import (it gives up after a few). */
    retries: { type: Number, default: 0 },
    log_id: { type: String, default: "" },
    actor: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    actor_name: { type: String, default: "" },
    created_at: { type: Date, default: () => new Date() },
    finished_at: { type: Date, default: null },
  },
  { versionKey: false },
);
productImportSchema.plugin(websiteScopePlugin);
productImportSchema.index({ created_at: 1 }, { expireAfterSeconds: THIRTY_DAYS });

/** Up to 100 products (with their rows) of one import, and how far the job got in them. */
const productImportChunkSchema = new Schema(
  {
    import_id: { type: Schema.Types.ObjectId, ref: "ProductImport", required: true },
    index: { type: Number, required: true },
    groups: { type: Schema.Types.Mixed, default: [] },
    position: { type: Number, default: 0 },
    done: { type: Boolean, default: false },
    created_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);
productImportChunkSchema.plugin(websiteScopePlugin);
productImportChunkSchema.index({ website_id: 1, import_id: 1, index: 1 }, { unique: true });
productImportChunkSchema.index({ created_at: 1 }, { expireAfterSeconds: THIRTY_DAYS });

export type ProductImportDoc = InferSchemaType<typeof productImportSchema>;
export type ProductImportChunkDoc = InferSchemaType<typeof productImportChunkSchema>;

export const ProductImport: Model<ProductImportDoc> = (models.ProductImport as Model<ProductImportDoc>) || model<ProductImportDoc>("ProductImport", productImportSchema);
export const ProductImportChunk: Model<ProductImportChunkDoc> =
  (models.ProductImportChunk as Model<ProductImportChunkDoc>) || model<ProductImportChunkDoc>("ProductImportChunk", productImportChunkSchema);
