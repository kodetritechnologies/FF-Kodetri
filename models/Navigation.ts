import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";
import { watchSiteContent } from "@/lib/site/site-cache";

/** One menu item. `children` holds items of the same shape, up to five levels deep. */
export interface MenuItem {
  id: string;
  text: string;
  slug: string;
  type: "page" | "category" | "custom";
  key: string;
  link: string;
  icon: string;
  children: MenuItem[];
}

const navigationSchema = new Schema(
  {
    /** Id of the menu location this menu fills (see lib/cms/menu-locations). */
    name: { type: String, required: true, trim: true, maxlength: 150 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    /** The location's type, e.g. "header" or "footer". */
    view: { type: String, required: true, trim: true },
    type: { type: String, default: "navigation" },
    /** The menu tree. Validated in the save action, stored as-is. */
    value: { type: [Schema.Types.Mixed], default: [] },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps },
);

navigationSchema.plugin(websiteScopePlugin);
navigationSchema.index({ website_id: 1, slug: 1 }, { unique: true });

export type NavigationDoc = InferSchemaType<typeof navigationSchema>;

watchSiteContent(navigationSchema);

export const Navigation: Model<NavigationDoc> =
  (models.Navigation as Model<NavigationDoc>) || model<NavigationDoc>("Navigation", navigationSchema);
