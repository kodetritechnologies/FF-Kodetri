import "server-only";
import fs from "fs";
import path from "path";
import { Types } from "mongoose";
import { isBot, readAgent, trafficSource } from "@/lib/analytics/ua";
import { connectDb } from "@/lib/db";
import { countryFromIp } from "@/lib/geoip";
import { saveSetting } from "@/lib/settings";
import {
  requireWebsiteContext,
  resolveWebsiteByHost,
  resolveWebsitesAdminState,
  runWithoutWebsiteScope,
  runWithWebsite,
  toWebsiteContext,
} from "@/lib/tenant/context";
import { RequestLog } from "@/models/RequestLog";
import { Setting } from "@/models/Setting";
import { Website } from "@/models/Website";
import {
  REQUEST_LOG_DEFAULTS,
  REQUEST_LOG_SPOOL_DIR,
  requestLogConfigFileFor,
  writeRequestLogConfig,
  type RequestLogConfig,
  type SpoolEntry,
} from "./spool";

const KEY = "request-log";
export const RETENTION_CHOICES = [7, 14, 30, 60, 90, 180, 365] as const;

export async function getRequestLogSettings(): Promise<RequestLogConfig> {
  await connectDb();
  const doc = await Setting.findOne({ key: KEY }).lean();
  const value = (doc?.value ?? {}) as Partial<RequestLogConfig>;
  return { ...REQUEST_LOG_DEFAULTS, ...value };
}

export async function saveRequestLogSettings(config: RequestLogConfig): Promise<void> {
  const ctx = await requireWebsiteContext();
  await saveSetting(KEY, config);
  writeRequestLogConfig(config, ctx.websiteId);
}

/** Recreates per-website request log config files when missing. */
export async function ensureRequestLogFile(): Promise<void> {
  await connectDb();
  const websites = await Website.find({}).lean();
  const adminStates = await resolveWebsitesAdminState(websites);
  for (const site of websites) {
    const file = requestLogConfigFileFor(String(site._id));
    if (fs.existsSync(file)) continue;
    const ctx = toWebsiteContext(site, adminStates.get(String(site._id))?.adminActive ?? false);
    const doc = await runWithWebsite(ctx, () => Setting.findOne({ key: KEY }).lean().catch(() => null));
    if (doc) writeRequestLogConfig({ ...REQUEST_LOG_DEFAULTS, ...(doc.value as Partial<RequestLogConfig>) }, ctx.websiteId);
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function toRow(line: string, resolvedWebsiteId: string, ownHost: string) {
  let entry: SpoolEntry;
  try {
    entry = JSON.parse(line) as SpoolEntry;
  } catch {
    return null;
  }
  if (!entry || typeof entry.at !== "number" || typeof entry.path !== "string") return null;
  const ua = String(entry.ua ?? "");
  const agent = readAgent(ua);
  let referrerHost = "";
  try {
    referrerHost = entry.referrer ? new URL(entry.referrer).hostname : "";
  } catch {}
  const query = new URLSearchParams(entry.path.includes("?") ? entry.path.slice(entry.path.indexOf("?") + 1) : "");
  return {
    website_id: new Types.ObjectId(resolvedWebsiteId),
    ip: String(entry.ip ?? "").slice(0, 64),
    method: String(entry.method ?? "GET").slice(0, 10),
    url: entry.path.slice(0, 1000),
    kind: ["page", "api", "admin", "blocked"].includes(entry.kind) ? entry.kind : "page",
    status: typeof entry.status === "number" ? entry.status : null,
    source: trafficSource(query, referrerHost, ownHost),
    referrer: String(entry.referrer ?? "").slice(0, 500),
    user_agent: ua.slice(0, 400),
    browser: agent.browserVersion ? `${agent.browser} ${agent.browserVersion}` : agent.browser,
    os: agent.os,
    device: agent.device,
    is_bot: isBot(ua),
    country: /^[A-Z]{2}$/.test(String(entry.country ?? "")) && !["XX", "T1"].includes(entry.country) ? entry.country : countryFromIp(String(entry.ip ?? "")),
    signed_in: entry.signedIn === "admin" || entry.signedIn === "customer" ? entry.signedIn : "",
    created_at: new Date(entry.at),
  };
}

/** Moves the proxy's spool files into the database per website and prunes old entries. */
export async function ingestRequestLogs(): Promise<string> {
  await connectDb();
  let names: string[] = [];
  try {
    names = await fs.promises.readdir(REQUEST_LOG_SPOOL_DIR);
  } catch {
    names = [];
  }
  const work: string[] = names.filter((name) => /^work-.+\.ndjson$/.test(name)).map((name) => path.join(REQUEST_LOG_SPOOL_DIR, name));
  const stamp = Date.now();
  for (const name of names.filter((item) => /^spool-.+\.ndjson$/.test(item))) {
    const target = path.join(REQUEST_LOG_SPOOL_DIR, `work-${stamp}-${name.slice(6)}`);
    try {
      await fs.promises.rename(path.join(REQUEST_LOG_SPOOL_DIR, name), target);
      work.push(target);
    } catch {}
  }
  if (work.length) await pause(1500);

  const hostCache = new Map<string, { websiteId: string; primaryDomain: string } | null>();
  const siteDocs = await Website.find({}).select("_id primary_domain").lean();
  const domainById = new Map(siteDocs.map((s) => [String(s._id), s.primary_domain || ""]));

  let saved = 0;
  for (const file of work) {
    const text = await fs.promises.readFile(file, "utf8").catch(() => "");
    const rows: NonNullable<ReturnType<typeof toRow>>[] = [];
    for (const line of text.split("\n").filter(Boolean)) {
      let parsed: SpoolEntry | null = null;
      try {
        parsed = JSON.parse(line) as SpoolEntry;
      } catch {
        parsed = null;
      }
      if (!parsed) continue;
      let siteId = parsed.websiteId && /^[0-9a-f]{24}$/.test(parsed.websiteId) ? parsed.websiteId : "";
      let ownHost = siteId ? (domainById.get(siteId) ?? "") : "";
      if (!siteId && parsed.host) {
        let hit = hostCache.get(parsed.host);
        if (hit === undefined) {
          const resolved = await resolveWebsiteByHost(parsed.host);
          hit = resolved ? { websiteId: resolved.websiteId, primaryDomain: resolved.primaryDomain } : null;
          hostCache.set(parsed.host, hit);
        }
        if (hit) {
          siteId = hit.websiteId;
          ownHost = hit.primaryDomain;
        }
      }
      if (!siteId) continue;
      const row = toRow(line, siteId, ownHost || parsed.host || "");
      if (row) rows.push(row);
    }
    await runWithoutWebsiteScope(async () => {
      for (let i = 0; i < rows.length; i += 1000) {
        const result = await RequestLog.insertMany(rows.slice(i, i + 1000), { ordered: false, lean: true }).catch(() => []);
        saved += result.length;
      }
    });
    await fs.promises.unlink(file).catch(() => {});
  }

  let pruned = 0;
  const allSites = await Website.find({}).lean();
  const adminStates = await resolveWebsitesAdminState(allSites);
  for (const site of allSites) {
    const ctx = toWebsiteContext(site, adminStates.get(String(site._id))?.adminActive ?? false);
    pruned += await runWithWebsite(ctx, async () => {
      const settings = await getRequestLogSettings();
      const days = Math.min(365, Math.max(1, Math.round(settings.days || 30)));
      return (await RequestLog.deleteMany({ created_at: { $lt: new Date(Date.now() - days * 86400_000) } })).deletedCount;
    });
  }
  return `${saved} request(s) saved${pruned ? `, ${pruned} older entries removed` : ""}`;
}
