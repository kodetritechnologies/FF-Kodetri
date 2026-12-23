import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/**
 * One page view on the website. No IP address is kept: the visitor is a random id made by the
 * browser, the country comes from the network headers (or the browser's language region).
 * Views are deleted after 400 days.
 */
const pageViewSchema = new Schema(
  {
    visitor: { type: String, required: true, maxlength: 40 },
    /** The signed-in store customer, for Customers → Viewed Pages. */
    customer: { type: Schema.Types.ObjectId, ref: "Customer", default: null },
    session: { type: String, required: true, maxlength: 40 },
    /** First view of the session: where the visit started and where it came from. */
    entry: { type: Boolean, default: false },
    path: { type: String, required: true, maxlength: 500 },
    title: { type: String, default: "", maxlength: 300 },
    referrer: { type: String, default: "", maxlength: 200 },
    source: { type: String, default: "direct", maxlength: 60 },
    utm_medium: { type: String, default: "", maxlength: 60 },
    utm_campaign: { type: String, default: "", maxlength: 100 },
    country: { type: String, default: "", maxlength: 2 },
    device: { type: String, enum: ["desktop", "mobile", "tablet"], default: "desktop" },
    browser: { type: String, default: "Other" },
    browser_version: { type: String, default: "" },
    os: { type: String, default: "Other" },
    /** Seconds on the page, from the heartbeat (at most 30 minutes). */
    duration: { type: Number, default: 0 },
    last_seen: { type: Date, default: () => new Date() },
    /** The visitor left the page (tab closed or another page opened). */
    left: { type: Boolean, default: false },
    created_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);

pageViewSchema.plugin(websiteScopePlugin);
pageViewSchema.index({ created_at: 1 }, { expireAfterSeconds: 400 * 24 * 60 * 60 });
pageViewSchema.index({ last_seen: -1 });
pageViewSchema.index({ visitor: 1, created_at: -1 });
pageViewSchema.index({ customer: 1, created_at: -1 }, { partialFilterExpression: { customer: { $type: "objectId" } } });
pageViewSchema.index({ visitor: 1, path: 1, created_at: -1 });
pageViewSchema.index({ session: 1 });

export type PageViewDoc = InferSchemaType<typeof pageViewSchema>;

export const PageView: Model<PageViewDoc> =
  (models.PageView as Model<PageViewDoc>) || model<PageViewDoc>("PageView", pageViewSchema);
