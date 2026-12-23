import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { websiteScopePlugin } from "./plugins/website-scope";

/**
 * Logs → Traffic Logs: one request to the website. Written in batches by the
 * "system.request-log" task from the proxy's spool files; old entries are removed by the
 * same task after the number of days set on the screen.
 */
const requestLogSchema = new Schema(
  {
    ip: { type: String, default: "" },
    method: { type: String, default: "GET" },
    /** Path and query string. */
    url: { type: String, default: "" },
    /** page, api, admin, or blocked (answered by the proxy: Blocked IPs, probes). */
    kind: { type: String, default: "page" },
    /** Set when the proxy answered itself (403 blocked, 404 probe, 301/302 redirect). */
    status: { type: Number, default: null },
    source: { type: String, default: "direct" },
    referrer: { type: String, default: "" },
    user_agent: { type: String, default: "" },
    browser: { type: String, default: "" },
    os: { type: String, default: "" },
    device: { type: String, default: "" },
    is_bot: { type: Boolean, default: false },
    country: { type: String, default: "" },
    signed_in: { type: String, default: "" },
    created_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false },
);

requestLogSchema.plugin(websiteScopePlugin);
requestLogSchema.index({ created_at: -1 });
requestLogSchema.index({ ip: 1, created_at: -1 });
requestLogSchema.index({ source: 1, created_at: -1 });

export type RequestLogDoc = InferSchemaType<typeof requestLogSchema>;

export const RequestLog: Model<RequestLogDoc> =
  (models.RequestLog as Model<RequestLogDoc>) || model<RequestLogDoc>("RequestLog", requestLogSchema);
