import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { createdOnly } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/** One saved change to a page or blog: which fields changed, from what, to what. */
const revisionSchema = new Schema(
  {
    /** "Page" or "Blog". */
    model_name: { type: String, required: true },
    document: { type: Schema.Types.ObjectId, required: true },
    actor: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    actor_name: { type: String, default: "System" },
    /** { field: { old, new } } */
    changes: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: createdOnly },
);

revisionSchema.plugin(websiteScopePlugin);
revisionSchema.index({ model_name: 1, document: 1, created_at: 1 });

export type RevisionDoc = InferSchemaType<typeof revisionSchema>;

export const Revision: Model<RevisionDoc> =
  (models.Revision as Model<RevisionDoc>) || model<RevisionDoc>("Revision", revisionSchema);
