import fs from "fs";
import path from "path";
import { dataDir, siteDataDir } from "@/lib/data-dir";

/**
 * Logs → Traffic Logs, the proxy's half. Every request is noted in memory and written to a
 * spool file about once a second; the "system.request-log" task moves the spool into the
 * database every minute. No server-only imports: the proxy loads this module.
 */
export interface RequestLogConfig {
  enabled: boolean;
  admin: boolean;
  api: boolean;
  bots: boolean;
  days: number;
}

export const REQUEST_LOG_DEFAULTS: RequestLogConfig = { enabled: true, admin: false, api: true, bots: true, days: 30 };

const DATA = dataDir();
export const REQUEST_LOG_CONFIG_FILE = path.join(DATA, "request-log.json");
export const REQUEST_LOG_SPOOL_DIR = path.join(DATA, "request-log");

export function requestLogConfigFileFor(websiteId?: string | null): string {
  return websiteId ? siteDataDir(websiteId, "request-log.json") : REQUEST_LOG_CONFIG_FILE;
}

/** One request as the proxy saw it. */
export interface SpoolEntry {
  at: number;
  websiteId?: string;
  host?: string;
  ip: string;
  method: string;
  path: string;
  kind: "page" | "api" | "admin" | "blocked";
  status: number | null;
  ua: string;
  referrer: string;
  country: string;
  signedIn: string;
}

const CONFIG_CHECK_TTL_MS = 2_000;
const cachedByFile = new Map<string, { stamp: number; checkedAt: number; config: RequestLogConfig }>();

/** The Traffic Logs settings for one website (or defaults until saved). */
export function requestLogConfig(websiteId?: string | null): RequestLogConfig {
  const file = requestLogConfigFileFor(websiteId);
  const now = Date.now();
  const hit = cachedByFile.get(file);
  if (hit && now - hit.checkedAt < CONFIG_CHECK_TTL_MS) return hit.config;
  let stamp = -1;
  try {
    stamp = fs.statSync(file).mtimeMs;
  } catch {
    cachedByFile.set(file, { stamp: -1, checkedAt: now, config: REQUEST_LOG_DEFAULTS });
    return REQUEST_LOG_DEFAULTS;
  }
  if (hit && hit.stamp === stamp) {
    hit.checkedAt = now;
    return hit.config;
  }
  let config = REQUEST_LOG_DEFAULTS;
  try {
    config = { ...REQUEST_LOG_DEFAULTS, ...JSON.parse(fs.readFileSync(file, "utf8")) };
  } catch {}
  cachedByFile.set(file, { stamp, checkedAt: now, config });
  return config;
}

export function writeRequestLogConfig(config: RequestLogConfig, websiteId?: string | null): void {
  const file = requestLogConfigFileFor(websiteId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(config));
  fs.renameSync(temp, file);
  cachedByFile.delete(file);
}

const SKIP = /^\/(media|site|vendor|themes|uploads|fonts)\/|^\/(favicon\.ico|apple-touch-icon[^/]*)$|^\/api\/(health|track|site\/icon)(\/|$)|^\/api\/admin\/notifications(\/|$)|^\/\.well-known\/|\.(css|js|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|mp4|webm)$/i;
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|monitor|uptime|curl|wget|python|httpx|axios|node-fetch|undici|go-http|java\/|okhttp|libwww|scrapy|puppeteer|playwright|selenium/i;

export function requestKind(pathname: string): SpoolEntry["kind"] {
  if (pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/")) return "admin";
  if (pathname.startsWith("/api/")) return "api";
  return "page";
}

const MAX_BUFFER = 5000;
const MAX_SPOOL_BYTES = 200 * 1024 * 1024;
let buffer: string[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  timer = null;
  if (!buffer.length) return;
  const lines = buffer.join("\n") + "\n";
  buffer = [];
  const file = path.join(REQUEST_LOG_SPOOL_DIR, `spool-${process.pid}.ndjson`);
  fs.promises
    .mkdir(REQUEST_LOG_SPOOL_DIR, { recursive: true })
    .then(() => fs.promises.stat(file).catch(() => null))
    .then((stat) => (stat && stat.size > MAX_SPOOL_BYTES ? undefined : fs.promises.appendFile(file, lines)))
    .catch(() => {});
}

export function noteRequest(entry: Omit<SpoolEntry, "at">): void {
  if (SKIP.test(entry.path.split("?")[0])) return;
  const config = requestLogConfig(entry.websiteId);
  if (!config.enabled) return;
  if (entry.kind === "admin" && !config.admin) return;
  if (entry.kind === "api" && !config.api) return;
  if (!config.bots && (!entry.ua || BOT.test(entry.ua))) return;
  if (buffer.length >= MAX_BUFFER) return;
  buffer.push(
    JSON.stringify({
      ...entry,
      at: Date.now(),
      path: entry.path.slice(0, 1000),
      ua: entry.ua.slice(0, 400),
      referrer: entry.referrer.slice(0, 500),
    }),
  );
  timer ??= setTimeout(flush, 1000);
}
