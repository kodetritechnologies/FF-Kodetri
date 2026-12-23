import fs from "fs";
import path from "path";
import util from "util";

type Level = "debug" | "info" | "warn" | "error";
export type LogChannel = "server" | "queue" | "cron";

const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export const LOG_CHANNELS: Record<LogChannel, { subdir: string; prefix: string }> = {
  server: { subdir: "", prefix: "server" },
  queue: { subdir: "queue", prefix: "queue" },
  cron: { subdir: "cron", prefix: "cron" },
};

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Formats a Date as `DD-MM-YY` in local time (e.g. `22-12-26`). */
export function formatLogDay(date: Date): string {
  return `${pad2(date.getDate())}-${pad2(date.getMonth() + 1)}-${String(date.getFullYear()).slice(-2)}`;
}

export function resolveLogDir(): string {
  return path.resolve(/* turbopackIgnore: true */ process.env.LOG_DIR || "./logs");
}

export function activeLogFilePath(channel: LogChannel, dir = resolveLogDir()): string {
  const { subdir, prefix } = LOG_CHANNELS[channel];
  return subdir
    ? path.join(/* turbopackIgnore: true */ dir, subdir, `${prefix}.log`)
    : path.join(/* turbopackIgnore: true */ dir, `${prefix}.log`);
}

export function rotatedLogFilePath(channel: LogChannel, dayShort: string, dir = resolveLogDir()): string {
  const { subdir, prefix } = LOG_CHANNELS[channel];
  return subdir
    ? path.join(/* turbopackIgnore: true */ dir, subdir, `${prefix}-${dayShort}.log`)
    : path.join(/* turbopackIgnore: true */ dir, `${prefix}-${dayShort}.log`);
}

// Read straight from process.env so the logger also works before installation.
function minLevel(): Level {
  const level = process.env.LOG_LEVEL as Level | undefined;
  return level && level in order ? level : "info";
}

function serialise(meta: unknown): unknown {
  if (meta instanceof Error) {
    return { name: meta.name, message: meta.message, stack: meta.stack };
  }
  return meta;
}

const g = globalThis as typeof globalThis & {
  __logRing?: LogEntry[];
  __logChannelDay?: Partial<Record<LogChannel, string>>;
  __legacyLogsMigrated?: boolean;
  __logHooksInstalled?: boolean;
  __origConsole?: {
    log: (...args: unknown[]) => void;
    warn: (...args: unknown[]) => void;
    error: (...args: unknown[]) => void;
  };
};

function appendOrMoveFile(source: string, target: string): void {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (!fs.existsSync(target)) {
    fs.renameSync(source, target);
    return;
  }
  const content = fs.readFileSync(source);
  if (content.length > 0) fs.appendFileSync(target, content);
  fs.unlinkSync(source);
}

/** Migrates legacy `app-YYYY-MM-DD.log` files to `server.log` (today) / `server-DD-MM-YY.log` (past days). */
export function migrateLegacyAppLogs(now = new Date()): void {
  if (g.__legacyLogsMigrated) return;
  g.__legacyLogsMigrated = true;
  if (process.env.LOG_FILE_ENABLED !== "true") return;
  try {
    const dir = resolveLogDir();
    if (!fs.existsSync(dir)) return;
    const today = formatLogDay(now);
    const legacyRe = /^app-(\d{4})-(\d{2})-(\d{2})\.log$/;
    const entries = fs.readdirSync(dir).sort();
    for (const name of entries) {
      const match = legacyRe.exec(name);
      if (!match) continue;
      const [, yyyy, mm, dd] = match;
      const dayShort = `${dd}-${mm}-${yyyy.slice(-2)}`;
      const src = path.join(/* turbopackIgnore: true */ dir, name);
      const dest = dayShort === today ? activeLogFilePath("server", dir) : rotatedLogFilePath("server", dayShort, dir);
      appendOrMoveFile(src, dest);
    }
  } catch {
    // Migration must never crash the server.
  }
}

function ensureRotated(channel: LogChannel, now = new Date()): string {
  const dir = resolveLogDir();
  const active = activeLogFilePath(channel, dir);
  const today = formatLogDay(now);
  const dayCache = (g.__logChannelDay ??= {});
  if (dayCache[channel] === today) return active;

  fs.mkdirSync(path.dirname(active), { recursive: true });
  if (fs.existsSync(active)) {
    const stat = fs.statSync(active);
    const fileDay = formatLogDay(stat.mtime);
    if (fileDay !== today) {
      if (stat.size > 0) {
        appendOrMoveFile(active, rotatedLogFilePath(channel, fileDay, dir));
      } else {
        fs.unlinkSync(active);
      }
    }
  }
  dayCache[channel] = today;
  return active;
}

function channelsForScope(scope: string): LogChannel[] {
  if (scope === "queue" || scope === "jobs" || scope.startsWith("queue.") || scope.startsWith("jobs.")) {
    return ["server", "queue"];
  }
  if (scope === "cron" || scope === "scheduler" || scope.startsWith("cron.")) {
    return ["server", "cron"];
  }
  return ["server"];
}

function writeToChannels(channels: LogChannel[], line: string, now = new Date()): void {
  if (process.env.LOG_FILE_ENABLED !== "true") return;
  try {
    migrateLegacyAppLogs(now);
    for (const channel of channels) {
      const file = ensureRotated(channel, now);
      fs.appendFileSync(file, line + "\n");
    }
  } catch {
    // Logging must never break the request.
  }
}

export interface LogEntry {
  time: string;
  level: Level;
  scope: string;
  message: string;
  meta?: unknown;
}

/** The latest entries, kept in memory for Admin → System Logs (also when file logging is off). */
const RING_SIZE = 1000;
const ring = (g.__logRing ??= []);

export function recentLogs(): LogEntry[] {
  return ring.slice();
}

export function clearRecentLogs(): void {
  ring.length = 0;
}

function recordEntry(level: Level, scope: string, message: string, meta?: unknown, now = new Date()): string {
  const entry = {
    time: now.toISOString(),
    level,
    scope,
    message,
    ...(meta === undefined ? {} : { meta: serialise(meta) }),
  };
  ring.push(entry as LogEntry);
  if (ring.length > RING_SIZE) ring.splice(0, ring.length - RING_SIZE);
  const line = JSON.stringify(entry);
  writeToChannels(channelsForScope(scope), line, now);
  return line;
}

function log(level: Level, scope: string, message: string, meta?: unknown): void {
  if (order[level] < order[minLevel()]) return;
  const line = recordEntry(level, scope, message, meta);
  const out = g.__origConsole;
  if (level === "error") (out?.error ?? console.error)(line);
  else if (level === "warn") (out?.warn ?? console.warn)(line);
  else (out?.log ?? console.log)(line);
}

/** Prepares log directories, rotates any previous-day files, and captures console/process errors into `server.log`. */
export function initFileLogging(): void {
  if (typeof process === "undefined" || !process.versions?.node) return;
  if (process.env.LOG_FILE_ENABLED === "true") {
    try {
      const now = new Date();
      migrateLegacyAppLogs(now);
      for (const channel of Object.keys(LOG_CHANNELS) as LogChannel[]) {
        ensureRotated(channel, now);
      }
    } catch {
      // Never block server startup on log initialization.
    }
  }

  if (g.__logHooksInstalled) return;
  g.__logHooksInstalled = true;

  const orig = (g.__origConsole ??= {
    log: console.log.bind(console),
    warn: console.warn.bind(console),
    error: console.error.bind(console),
  });

  let inHook = false;
  const wrapConsole =
    (level: "warn" | "error", original: (...args: unknown[]) => void) =>
    (...args: unknown[]) => {
      original(...args);
      if (inHook || order[level] < order[minLevel()]) return;
      inHook = true;
      try {
        const firstErr = args.find((arg): arg is Error => arg instanceof Error);
        const message = util.format(...args);
        recordEntry(level, "console", message, firstErr);
      } finally {
        inHook = false;
      }
    };

  console.warn = wrapConsole("warn", orig.warn);
  console.error = wrapConsole("error", orig.error);

  process.on("uncaughtExceptionMonitor", (error, origin) => {
    const line = recordEntry("error", "process", `Uncaught exception (${origin}): ${error.message}`, error);
    orig.error(line);
  });

  process.on("unhandledRejection", (reason) => {
    const error = reason instanceof Error ? reason : new Error(String(reason));
    const line = recordEntry("error", "process", `Unhandled promise rejection: ${error.message}`, error);
    orig.error(line);
  });
}

export function createLogger(scope: string) {
  return {
    debug: (message: string, meta?: unknown) => log("debug", scope, message, meta),
    info: (message: string, meta?: unknown) => log("info", scope, message, meta),
    warn: (message: string, meta?: unknown) => log("warn", scope, message, meta),
    error: (message: string, meta?: unknown) => log("error", scope, message, meta),
  };
}

/** Logs server startup lifecycle events with Node process info (kept out of `instrumentation.ts` Edge static analysis). */
export function logServerStartup(
  phase: "starting" | "ready",
  extra: Record<string, unknown> = {},
): void {
  const logger = createLogger("server");
  const base = {
    env: process.env.NODE_ENV || "development",
    url: process.env.APP_URL || "http://localhost:3000",
    pid: process.pid,
    node: process.version,
    ...extra,
  };
  logger.info(phase === "starting" ? "Server starting" : "Server ready", base);
}
