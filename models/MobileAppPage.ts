import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { timestamps } from "./plugins/timestamps";
import { websiteScopePlugin } from "./plugins/website-scope";

/**
 * One screen of the mobile app, built in the admin panel's Mobile App editor.
 * `content` holds the screen's colours and its sections, in order:
 * { theme_color: { light: {...}, dark: {...} }, sections: [{ id, type, visible, content_json }] }.
 */
const mobileAppPageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    /** The app's route name: "home", "shop", "product-details", or a custom page's slug. */
    slug: { type: String, required: true, lowercase: true, trim: true, maxlength: 100 },
    /** False for "Other (custom page)" screens that the theme does not list. */
    builtin: { type: Boolean, default: true },
    content: { type: Schema.Types.Mixed, default: () => ({ sections: [] }) },
    updated_by: { type: String, default: "" },
    deleted_at: { type: Date, default: null, index: true },
  },
  { timestamps, minimize: false },
);

mobileAppPageSchema.plugin(websiteScopePlugin);
// One live screen per slug; a trashed one can share its slug until it is deleted for good.
mobileAppPageSchema.index({ website_id: 1, slug: 1 }, { unique: true, partialFilterExpression: { deleted_at: null } });

export type MobileAppPageDoc = InferSchemaType<typeof mobileAppPageSchema>;

export const MobileAppPage: Model<MobileAppPageDoc> = (models.MobileAppPage as Model<MobileAppPageDoc>) || model<MobileAppPageDoc>("MobileAppPage", mobileAppPageSchema);
