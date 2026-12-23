import "server-only";
import fs from "fs";
import path from "path";
import {
  LOG_CHANNELS,
  activeLogFilePath,
  formatLogDay,
  recentLogs,
  resolveLogDir,
  rotatedLogFilePath,
  type LogChannel,
  type LogEntry,
} from "@/lib/logger";

/** Big files are read from the end: the latest entries are the ones that matter. */
const TAIL_BYTES = 5 * 1024 * 1024;

export const logDir = () => resolveLogDir();

function normalizeDayInput(day: string): string | null {
  if (/^\d{2}-\d{2}-\d{2}$/.test(day)) return day;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (iso) return `${iso[3]}-${iso[2]}-${iso[1].slice(-2)}`;
  return null;
}

/** Days that have a log file for the given channel, newest first (`"today"` for the active undated file). */
export function logFiles(channel: LogChannel = "server"): Array<{ day: string; size: number }> {
  try {
    const dir = logDir();
    const { subdir, prefix } = LOG_CHANNELS[channel];
    const folder = subdir ? path.join(/* turbopackIgnore: true */ dir, subdir) : dir;
    const activeName = `${prefix}.log`;
    const rotatedRe = new RegExp(`^${prefix}-(\\d{2}-\\d{2}-\\d{2})\\.log$`);
    const out: Array<{ day: string; size: number; sortKey: string }> = [];

    for (const name of fs.readdirSync(folder)) {
      if (name === activeName) {
        const size = fs.statSync(path.join(/* turbopackIgnore: true */ folder, name)).size;
        out.push({ day: "today", size, sortKey: "99-99-99" });
        continue;
      }
      const match = rotatedRe.exec(name);
      if (!match) continue;
      const dayShort = match[1];
      const [dd, mm, yy] = dayShort.split("-");
      const size = fs.statSync(path.join(/* turbopackIgnore: true */ folder, name)).size;
      out.push({ day: dayShort, size, sortKey: `${yy}-${mm}-${dd}` });
    }

    return out.sort((a, b) => b.sortKey.localeCompare(a.sortKey)).map(({ day, size }) => ({ day, size }));
  } catch {
    return [];
  }
}

export function logFilePath(day: string, channel: LogChannel = "server"): string | null {
  const dir = logDir();
  if (day === "today") {
    const active = activeLogFilePath(channel, dir);
    return fs.existsSync(active) ? active : null;
  }
  const dayShort = normalizeDayInput(day);
  if (!dayShort) return null;
  if (dayShort === formatLogDay(new Date())) {
    const active = activeLogFilePath(channel, dir);
    if (fs.existsSync(active)) return active;
  }
  const file = rotatedLogFilePath(channel, dayShort, dir);
  return fs.existsSync(file) ? file : null;
}

function readFileEntries(file: string): LogEntry[] {
  const size = fs.statSync(file).size;
  const start = Math.max(0, size - TAIL_BYTES);
  const handle = fs.openSync(file, "r");
  try {
    const buffer = Buffer.alloc(size - start);
    fs.readSync(handle, buffer, 0, buffer.length, start);
    const lines = buffer.toString("utf8").split("\n");
    if (start > 0) lines.shift(); // the first line is cut in half
    const entries: LogEntry[] = [];
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const entry = JSON.parse(line) as LogEntry;
        if (entry && entry.time && entry.level) entries.push(entry);
      } catch {}
    }
    return entries;
  } finally {
    fs.closeSync(handle);
  }
}

export interface LogQuery {
  /** "recent" (this server process, in memory), "today", or a `DD-MM-YY` day with a log file. */
  source: string;
  channel?: LogChannel;
  level: string;
  scope: string;
  q: string;
  limit: number;
}

const RANK: Record<string, number> = { debug: 10, info: 20, warn: 30, error: 40 };

/** Entries matching the filters, newest first, plus the services seen in the source. */
export function readLogs(query: LogQuery): { entries: LogEntry[]; scopes: string[]; total: number } {
  const file = query.source === "recent" ? null : logFilePath(query.source, query.channel ?? "server");
  const all = file ? readFileEntries(file) : recentLogs();
  const scopes = [...new Set(all.map((entry) => entry.scope))].sort();
  const min = RANK[query.level] ?? 0;
  const needle = query.q.toLowerCase();
  const matches = all.filter(
    (entry) =>
      (RANK[entry.level] ?? 0) >= min &&
      (!query.scope || entry.scope === query.scope) &&
      (!needle || `${entry.message} ${entry.meta ? JSON.stringify(entry.meta) : ""}`.toLowerCase().includes(needle)),
  );
  return { entries: matches.reverse().slice(0, query.limit), scopes, total: matches.length };
}
