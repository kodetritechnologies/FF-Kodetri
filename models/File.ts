import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/**
 * An uploaded file. `path` is relative to the upload folder ("2026/10/13/photo-1a2b3c4d.webp");
 * `/media/<path>` serves it. Folders are not stored: they are the date parts of the paths.
 */
const fileSchema = new Schema(
  {
    original_name: { type: String, required: true, trim: true },
    path: { type: String, required: true },
    mime: { type: String, required: true },
    size: { type: Number, required: true },
    /** Broad type, used for icons and for image-only pickers. */
    kind: { type: String, enum: ["image", "video", "audio", "document"], default: "image", index: true },
    alt_text: { type: String, default: "", trim: true },
    uploaded_by: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    /** Where an imported file was downloaded from, so a second import uses it again. */
    source_url: { type: String, default: undefined },
  },
  { timestamps },
);

fileSchema.plugin(websiteScopePlugin);
fileSchema.index({ website_id: 1, path: 1 }, { unique: true });
fileSchema.index({ website_id: 1, source_url: 1 }, { partialFilterExpression: { source_url: { $type: "string" } } });

export type FileDoc = InferSchemaType<typeof fileSchema>;

watchSiteContent(fileSchema);

export const File: Model<FileDoc> = (models.File as Model<FileDoc>) || model<FileDoc>("File", fileSchema);
