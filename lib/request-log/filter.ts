import "server-only";
import { startOfDay } from "@/lib/analytics/stats";
import { searchFilter } from "@/lib/paginate";

type Params = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => String((Array.isArray(value) ? value[0] : value) ?? "").trim();
const day = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "");

export const TRAFFIC_KINDS = [
  { value: "page", label: "Website pages" },
  { value: "api", label: "API" },
  { value: "admin", label: "Admin panel" },
  { value: "blocked", label: "Blocked by the firewall" },
] as const;

export interface TrafficFilters {
  q: string;
  ip: string;
  source: string;
  kind: string;
  /** "humans", "bots" or "". */
  visitors: string;
  method: string;
  from: string;
  to: string;
}

/** The Traffic Logs filters from the address bar. */
export function readTrafficFilters(params: Params): TrafficFilters {
  const visitors = first(params.visitors);
  const kind = first(params.kind);
  const method = first(params.method).toUpperCase();
  return {
    q: first(params.q).slice(0, 100),
    ip: first(params.ip).slice(0, 64),
    source: first(params.source).replace(/[^\w.-]/g, "").slice(0, 40),
    kind: TRAFFIC_KINDS.some((item) => item.value === kind) ? kind : "",
    visitors: visitors === "humans" || visitors === "bots" ? visitors : "",
    method: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(method) ? method : "",
    from: day(first(params.from)),
    to: day(first(params.to)),
  };
}

/** The same filters as a database query; days are the site's local days, "to" included. */
export function trafficQuery(filters: TrafficFilters, timeZone: string): Record<string, unknown> {
  const query: Record<string, unknown> = { ...searchFilter(filters.q, ["url", "ip", "user_agent", "referrer"]) };
  if (filters.ip) query.ip = filters.ip;
  if (filters.source) query.source = filters.source;
  if (filters.kind) query.kind = filters.kind;
  if (filters.visitors) query.is_bot = filters.visitors === "bots";
  if (filters.method) query.method = filters.method;
  if (filters.from || filters.to) {
    const range: Record<string, Date> = {};
    if (filters.from) range.$gte = startOfDay(filters.from, timeZone);
    if (filters.to) {
      const next = new Date(`${filters.to}T12:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      range.$lt = startOfDay(next.toISOString().slice(0, 10), timeZone);
    }
    query.created_at = range;
  }
  return query;
}

/** The filters that are set, for links that keep them. */
export function keptFilters(filters: TrafficFilters): Record<string, string> {
  return Object.fromEntries(Object.entries(filters).filter(([key, value]) => value && key !== "q")) as Record<string, string>;
}
