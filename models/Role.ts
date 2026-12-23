import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { softDeletePlugin } from "./plugins/soft-delete";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

const permissionSchema = new Schema(
  {
    view: { type: Boolean, default: false },
    create: { type: Boolean, default: false },
    update: { type: Boolean, default: false },
    delete: { type: Boolean, default: false },
    trash: { type: Boolean, default: false },
  },
  { _id: false },
);

const roleSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true },
    description: { type: String, default: "", trim: true },
    /** Grants everything, including modules added later. Only the built-in role has it. */
    full_access: { type: Boolean, default: false },
    /** Built-in roles cannot be edited or deleted from the admin panel. */
    is_system: { type: Boolean, default: false },
    /** Per-module permissions, keyed by module name. Ignored when full_access is true. */
    permissions: { type: Map, of: permissionSchema, default: {} },
  },
  { timestamps },
);

roleSchema.plugin(softDeletePlugin);
roleSchema.plugin(websiteScopePlugin);
roleSchema.index({ website_id: 1, slug: 1 }, { unique: true });

export type RoleDoc = InferSchemaType<typeof roleSchema>;

export const Role: Model<RoleDoc> =
  (models.Role as Model<RoleDoc>) || model<RoleDoc>("Role", roleSchema);
