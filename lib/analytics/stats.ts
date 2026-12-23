import "server-only";
import { connectDb } from "@/lib/db";
import { FormSubmission } from "@/models/FormSubmission";
import { Inquiry } from "@/models/Inquiry";
import { PageView } from "@/models/PageView";
import { SupportTicket } from "@/models/SupportTicket";

export const PRESETS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "month", label: "This Month" },
  { value: "last-month", label: "Last Month" },
] as const;

/** "YYYY-MM-DD" of a moment in a time zone. */
export function dayIn(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/** The moment a local day starts in a time zone (handles any UTC offset). */
export function startOfDay(day: string, timeZone: string): Date {
  const guess = new Date(`${day}T00:00:00Z`);
  const local = new Date(guess.toLocaleString("en-US", { timeZone }));
  const utc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() - (local.getTime() - utc.getTime()));
}

const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** The range a preset or a from/to pair stands for, as local days (to is included). */
export function resolveRange(params: { preset?: string; from?: string; to?: string }, timeZone: string, now: Date) {
  const today = dayIn(now, timeZone);
  const valid = (value?: string) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "");
  let from = valid(params.from);
  let to = valid(params.to);
  let preset = from && to ? "custom" : params.preset || "7d";
  switch (preset) {
    case "today":
      from = to = today;
      break;
    case "yesterday":
      from = to = addDays(today, -1);
      break;
    case "30d":
      from = addDays(today, -29);
      to = today;
      break;
    case "month":
      from = `${today.slice(0, 8)}01`;
      to = today;
      break;
    case "last-month": {
      const first = new Date(`${today.slice(0, 8)}01T12:00:00Z`);
      first.setUTCMonth(first.getUTCMonth() - 1);
      from = first.toISOString().slice(0, 10);
      const last = new Date(`${today.slice(0, 8)}01T12:00:00Z`);
      last.setUTCDate(0);
      to = last.toISOString().slice(0, 10);
      break;
    }
    case "custom":
      if (from > to) [from, to] = [to, from];
      // At most a year at a time.
      if (Date.parse(to) - Date.parse(from) > 366 * 86400000) from = addDays(to, -365);
      break;
    default:
      preset = "7d";
      from = addDays(today, -6);
      to = today;
  }
  return { preset, from, to, start: startOfDay(from, timeZone), end: startOfDay(addDays(to, 1), timeZone) };
}

export interface TrafficReport {
  visitors: number;
  pageViews: number;
  sessions: number;
  avgDuration: number;
  bounceRate: number;
  daily: Array<{ day: string; views: number; visitors: number }>;
  /** [weekday 0 = Monday][hour] → views */
  heatmap: number[][];
  countries: Array<{ code: string; count: number }>;
  devices: Array<{ name: string; count: number }>;
  retention: { fresh: number; returning: number };
  browsers: Array<{ name: string; count: number }>;
  pages: Array<{ path: string; title: string; count: number }>;
  sources: Array<{ name: string; count: number }>;
  recent: Array<{ id: string; path: string; title: string; country: string; device: string; browser: string; browserVersion: string; os: string; source: string; at: string; duration: number }>;
}

type Count = { _id: string; count: number };

/** Everything the Traffic Analytics screen shows, for one range, in one aggregation. */
export async function trafficReport(start: Date, end: Date, from: string, to: string, timeZone: string): Promise<TrafficReport> {
  await connectDb();
  const tz = (() => {
    try {
      new Intl.DateTimeFormat("en", { timeZone });
      return timeZone;
    } catch {
      return "UTC";
    }
  })();
  const [facets] = await PageView.aggregate<{
    totals: Array<{ views: number }>;
    visitorCount: Array<{ count: number }>;
    sessions: Array<{ sessions: number; bounces: number; timed: number; seconds: number }>;
    daily: Array<{ _id: string; views: number; visitors: number }>;
    heat: Array<{ _id: { d: number; h: number }; count: number }>;
    countries: Count[];
    devices: Count[];
    retention: Array<{ visitors: number; returning: number }>;
    browsers: Count[];
    pages: Array<{ _id: string; title: string; count: number }>;
    sources: Count[];
    recent: Array<Record<string, unknown>>;
  }>([
    { $match: { created_at: { $gte: start, $lt: end } } },
    {
      $facet: {
        totals: [{ $count: "views" }],
        visitorCount: [{ $group: { _id: "$visitor" } }, { $count: "count" }],
        sessions: [
          { $group: { _id: "$session", views: { $sum: 1 }, seconds: { $sum: "$duration" } } },
          {
            $group: {
              _id: null,
              sessions: { $sum: 1 },
              bounces: { $sum: { $cond: [{ $eq: ["$views", 1] }, 1, 0] } },
              timed: { $sum: { $cond: [{ $gt: ["$seconds", 0] }, 1, 0] } },
              seconds: { $sum: { $cond: [{ $gt: ["$seconds", 0] }, { $min: ["$seconds", 1800] }, 0] } },
            },
          },
        ],
        daily: [
          { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$created_at", timezone: tz } }, visitor: "$visitor" }, views: { $sum: 1 } } },
          { $group: { _id: "$_id.day", views: { $sum: "$views" }, visitors: { $sum: 1 } } },
        ],
        heat: [
          { $group: { _id: { d: { $isoDayOfWeek: { date: "$created_at", timezone: tz } }, h: { $hour: { date: "$created_at", timezone: tz } } }, count: { $sum: 1 } } },
        ],
        countries: [{ $group: { _id: { k: "$country", v: "$visitor" } } }, { $group: { _id: "$_id.k", count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 10 }],
        devices: [{ $group: { _id: { k: "$device", v: "$visitor" } } }, { $group: { _id: "$_id.k", count: { $sum: 1 } } }, { $sort: { count: -1 } }],
        retention: [
          { $group: { _id: { visitor: "$visitor", session: "$session" } } },
          { $group: { _id: "$_id.visitor", sessions: { $sum: 1 } } },
          { $group: { _id: null, visitors: { $sum: 1 }, returning: { $sum: { $cond: [{ $gt: ["$sessions", 1] }, 1, 0] } } } },
        ],
        browsers: [{ $group: { _id: { k: "$browser", v: "$visitor" } } }, { $group: { _id: "$_id.k", count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 5 }],
        pages: [{ $group: { _id: "$path", title: { $last: "$title" }, count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 10 }],
        sources: [{ $match: { entry: true } }, { $group: { _id: "$source", count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 5 }],
        recent: [{ $sort: { created_at: -1 } }, { $limit: 10 }],
      },
    },
  ]).allowDiskUse(true);

  const sessions = facets.sessions[0] ?? { sessions: 0, bounces: 0, timed: 0, seconds: 0 };
  const daily = new Map(facets.daily.map((row) => [row._id, row]));
  const days: TrafficReport["daily"] = [];
  for (let day = from; day <= to; ) {
    const row = daily.get(day);
    days.push({ day, views: row?.views ?? 0, visitors: row?.visitors ?? 0 });
    const next = new Date(`${day}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    day = next.toISOString().slice(0, 10);
  }
  const heatmap = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  for (const cell of facets.heat) heatmap[cell._id.d - 1][cell._id.h] = cell.count;
  const retention = facets.retention[0] ?? { visitors: 0, returning: 0 };

  return {
    visitors: facets.visitorCount[0]?.count ?? 0,
    pageViews: facets.totals[0]?.views ?? 0,
    sessions: sessions.sessions,
    avgDuration: sessions.timed ? Math.round(sessions.seconds / sessions.timed) : 0,
    bounceRate: sessions.sessions ? Math.round((sessions.bounces / sessions.sessions) * 100) : 0,
    daily: days,
    heatmap,
    countries: facets.countries.map((row) => ({ code: row._id || "", count: row.count })),
    devices: facets.devices.map((row) => ({ name: row._id, count: row.count })),
    retention: { fresh: retention.visitors - retention.returning, returning: retention.returning },
    browsers: facets.browsers.map((row) => ({ name: row._id, count: row.count })),
    pages: facets.pages.map((row) => ({ path: row._id, title: row.title, count: row.count })),
    sources: facets.sources.map((row) => ({ name: row._id, count: row.count })),
    recent: facets.recent.map((row) => ({
      id: String(row._id),
      path: String(row.path),
      title: String(row.title ?? ""),
      country: String(row.country ?? ""),
      device: String(row.device),
      browser: String(row.browser),
      browserVersion: String(row.browser_version ?? ""),
      os: String(row.os),
      source: String(row.source),
      at: new Date(row.created_at as Date).toISOString(),
      duration: Number(row.duration ?? 0),
    })),
  };
}

/** A view counts as live while its page sent a heartbeat in the last 70 seconds. */
const LIVE_MS = 70 * 1000;

export interface LiveReport {
  active: number;
  countries: Array<{ code: string; count: number }>;
  devices: Array<{ name: string; count: number }>;
  browsers: Array<{ name: string; count: number }>;
  os: Array<{ name: string; count: number; versions: Array<{ name: string; count: number }> }>;
  pages: Array<{ path: string; title: string; count: number }>;
  sources: Array<{ name: string; count: number }>;
  visitors: Array<{ path: string; title: string; country: string; device: string; browser: string; os: string; since: string }>;
  viewsLast30: number[];
  at: string;
}

/** Who is on the website right now: each visitor counted once, on the page they are on. */
export async function liveReport(): Promise<LiveReport> {
  await connectDb();
  const now = Date.now();
  const rows = await PageView.aggregate<{ _id: string; path: string; title: string; country: string; device: string; browser: string; browser_version: string; os: string; source: string; created_at: Date }>([
    { $match: { last_seen: { $gte: new Date(now - LIVE_MS) }, left: false } },
    { $sort: { created_at: -1 } },
    { $group: { _id: "$visitor", path: { $first: "$path" }, title: { $first: "$title" }, country: { $first: "$country" }, device: { $first: "$device" }, browser: { $first: "$browser" }, browser_version: { $first: "$browser_version" }, os: { $first: "$os" }, source: { $first: "$source" }, created_at: { $first: "$created_at" } } },
    { $limit: 5000 },
  ]);
  const count = (key: (row: (typeof rows)[number]) => string) => {
    const map = new Map<string, number>();
    for (const row of rows) map.set(key(row), (map.get(key(row)) ?? 0) + 1);
    return [...map].map(([name, value]) => ({ name, count: value })).sort((a, b) => b.count - a.count);
  };
  const pages = new Map<string, { path: string; title: string; count: number }>();
  for (const row of rows) {
    const page = pages.get(row.path) ?? { path: row.path, title: row.title, count: 0 };
    page.count++;
    pages.set(row.path, page);
  }
  const osFamilies = count((row) => row.os.split(" ")[0]).map((family) => ({
    ...family,
    versions: count((row) => (row.os.split(" ")[0] === family.name ? `${row.browser} ${row.browser_version}`.trim() : "")).filter((item) => item.name).slice(0, 4),
  }));
  // Page views per minute over the last 30 minutes, oldest first.
  const recent = await PageView.aggregate<{ _id: number; count: number }>([
    { $match: { created_at: { $gte: new Date(now - 30 * 60000) } } },
    { $group: { _id: { $floor: { $divide: [{ $subtract: [now, { $toLong: "$created_at" }] }, 60000] } }, count: { $sum: 1 } } },
  ]);
  const perMinute = new Array<number>(30).fill(0);
  for (const row of recent) if (row._id >= 0 && row._id < 30) perMinute[29 - row._id] = row.count;

  return {
    active: rows.length,
    countries: count((row) => row.country).map((row) => ({ code: row.name, count: row.count })),
    devices: count((row) => row.device),
    browsers: count((row) => row.browser).slice(0, 8),
    os: osFamilies.slice(0, 6),
    pages: [...pages.values()].sort((a, b) => b.count - a.count).slice(0, 10),
    sources: count((row) => row.source).slice(0, 6),
    visitors: rows.slice(0, 2000).map((row) => ({ path: row.path, title: row.title, country: row.country, device: row.device, browser: `${row.browser} ${row.browser_version}`.trim(), os: row.os, since: new Date(row.created_at).toISOString() })),
    viewsLast30: perMinute,
    at: new Date(now).toISOString(),
  };
}

/** Visitors on the website now and today, for the dashboard. */
export async function analyticsSummary(timeZone: string): Promise<{ live: number; today: number; views: number; events: number }> {
  await connectDb();
  const now = new Date();
  const start = startOfDay(dayIn(now, timeZone), timeZone);
  const [live, today, views, inquiries, forms, tickets] = await Promise.all([
    PageView.distinct("visitor", { last_seen: { $gte: new Date(now.getTime() - LIVE_MS) }, left: false }),
    PageView.distinct("visitor", { created_at: { $gte: start } }),
    PageView.countDocuments({ created_at: { $gte: start } }),
    Inquiry.countDocuments({ created_at: { $gte: start } }).catch(() => 0),
    FormSubmission.countDocuments({ created_at: { $gte: start } }).catch(() => 0),
    SupportTicket.countDocuments({ created_at: { $gte: start } }).catch(() => 0),
  ]);
  const events = inquiries + forms + tickets;
  return { live: live.length, today: today.length, views, events };
}
