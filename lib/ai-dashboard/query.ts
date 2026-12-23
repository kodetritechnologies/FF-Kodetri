import "server-only";
import { dayIn, resolveRange, startOfDay } from "@/lib/analytics/stats";
import { connectDb } from "@/lib/db";
import { DATASETS, datasetByKey, type Dataset, type DatasetField } from "./datasets";

/**
 * A dashboard question in a form the server can check and run: which dataset, what to count,
 * how to group, which filters and dates. The AI writes this; nothing it writes runs as a query.
 */
export const METRICS = ["count", "count_distinct", "sum", "avg", "min", "max"] as const;
export const UNITS = ["hour", "day", "week", "month", "weekday"] as const;
export const OPS = ["eq", "ne", "in", "contains", "gt", "gte", "lt", "lte", "empty", "not_empty"] as const;
export const PRESETS = ["today", "yesterday", "7d", "30d", "90d", "month", "last-month", "year", "all", "custom"] as const;
export const CHARTS = ["number", "table", "bar", "line", "doughnut"] as const;
export const SORTS = ["value_desc", "value_asc", "label_asc"] as const;

export type Chart = (typeof CHARTS)[number];

export interface QuerySpec {
  title: string;
  dataset: string;
  kind: "aggregate" | "rows";
  metric: { op: (typeof METRICS)[number]; field?: string };
  group: { by: "none" | "field" | "date"; field?: string; unit?: (typeof UNITS)[number] };
  filters: Array<{ field: string; op: (typeof OPS)[number]; value?: string | number | boolean | Array<string | number | boolean> }>;
  range: { preset: (typeof PRESETS)[number]; from?: string; to?: string };
  sort: (typeof SORTS)[number];
  limit: number;
  columns: string[];
  chart: Chart;
}

export type QueryResult =
  | { type: "number"; value: number; label: string }
  | { type: "series"; labels: string[]; values: number[]; label: string }
  | { type: "rows"; columns: Array<{ name: string; label: string }>; rows: Array<Record<string, string>> };

export class SpecError extends Error {}

const pick = <T extends readonly string[]>(list: T, value: unknown, fallback: T[number]): T[number] => (list.includes(String(value)) ? (String(value) as T[number]) : fallback);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function fieldOf(dataset: Dataset, name: unknown, { allowListOnly = false } = {}): DatasetField | null {
  const field = dataset.fields.find((item) => item.name === name) ?? null;
  return field && (allowListOnly || !field.listOnly) ? field : null;
}

function coerce(field: DatasetField, value: unknown): string | number | boolean | Date | null {
  if (value === null || value === undefined) return null;
  if (field.type === "number") return Number.isFinite(Number(value)) ? Number(value) : null;
  if (field.type === "boolean") return value === true || value === "true" || value === 1 || value === "1" || value === "yes";
  if (field.type === "date") return Number.isNaN(Date.parse(String(value))) ? null : new Date(String(value));
  return String(value).slice(0, 200);
}

/** Checks a spec from the AI (or a saved widget) against the datasets the admin may read. */
export function cleanSpec(raw: unknown, allowed: string[]): QuerySpec {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const dataset = datasetByKey(String(input.dataset ?? ""));
  if (!dataset) throw new SpecError("This question could not be matched to your data. Ask about page views, visitors, inquiries, form submissions, support tickets, blog posts, pages, emails, sign-ins or campaigns.");
  if (!allowed.includes(dataset.key)) throw new SpecError(`You do not have permission to see ${dataset.label.toLowerCase()}.`);

  const kind = input.kind === "rows" ? "rows" : "aggregate";
  const metricIn = (input.metric && typeof input.metric === "object" ? input.metric : {}) as Record<string, unknown>;
  let op = pick(METRICS, metricIn.op, "count");
  let metricField: string | undefined;
  if (op === "count_distinct") {
    const distinct = dataset.distinct?.find((item) => item.name === metricIn.field);
    if (distinct) metricField = distinct.name;
    else op = "count";
  } else if (op !== "count") {
    const field = fieldOf(dataset, metricIn.field);
    if (field?.type === "number") metricField = field.name;
    else op = "count";
  }

  const groupIn = (input.group && typeof input.group === "object" ? input.group : {}) as Record<string, unknown>;
  let group: QuerySpec["group"] = { by: "none" };
  if (groupIn.by === "date") group = { by: "date", unit: pick(UNITS, groupIn.unit, "day") };
  else if (groupIn.by === "field") {
    const field = fieldOf(dataset, groupIn.field);
    if (field && field.type !== "date") group = { by: "field", field: field.name };
  }

  const filters: QuerySpec["filters"] = [];
  for (const item of Array.isArray(input.filters) ? input.filters.slice(0, 8) : []) {
    const filter = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const field = fieldOf(dataset, filter.field);
    if (!field) continue;
    const fop = pick(OPS, filter.op, "eq");
    if ((fop === "contains" && field.type !== "string") || (["gt", "gte", "lt", "lte"].includes(fop) && field.type === "boolean")) continue;
    const value = filter.value as QuerySpec["filters"][number]["value"];
    if (!["empty", "not_empty"].includes(fop) && (value === undefined || value === null || value === "")) {
      if (!(fop === "eq" && field.type === "string" && field.values?.includes(""))) continue;
    }
    filters.push({ field: field.name, op: fop, ...(value !== undefined ? { value: Array.isArray(value) ? value.slice(0, 20) : value } : {}) });
  }

  const rangeIn = (input.range && typeof input.range === "object" ? input.range : {}) as Record<string, unknown>;
  let range: QuerySpec["range"] = { preset: pick(PRESETS, rangeIn.preset, "30d") };
  if (range.preset === "custom") {
    const from = String(rangeIn.from ?? "");
    const to = String(rangeIn.to ?? "");
    range = DAY.test(from) && DAY.test(to) ? { preset: "custom", from: from <= to ? from : to, to: from <= to ? to : from } : { preset: "30d" };
  }

  const columns = kind === "rows" ? (Array.isArray(input.columns) ? input.columns : []).map((name) => fieldOf(dataset, name, { allowListOnly: true })?.name).filter((name): name is string => !!name).slice(0, 6) : [];
  let chart = pick(CHARTS, input.chart, kind === "rows" ? "table" : group.by === "none" ? "number" : group.by === "date" ? "line" : "bar");
  // Charts that cannot show the result are replaced by one that can.
  if (kind === "rows") chart = "table";
  else if (group.by === "none") chart = "number";
  else if (chart === "number") chart = group.by === "date" ? "line" : "bar";
  else if (chart === "line" && group.by !== "date") chart = "bar";

  return {
    title: String(input.title ?? "").replace(/\s+/g, " ").trim().slice(0, 80) || dataset.label,
    dataset: dataset.key,
    kind,
    metric: { op, ...(metricField ? { field: metricField } : {}) },
    group,
    filters,
    range,
    sort: pick(SORTS, input.sort, group.by === "date" ? "label_asc" : "value_desc"),
    limit: Math.min(50, Math.max(1, Math.round(Number(input.limit)) || (kind === "rows" ? 10 : 10))),
    columns: kind === "rows" && columns.length === 0 ? dataset.fields.slice(0, 3).map((field) => field.name) : columns,
    chart,
  };
}

const RANGE_WORDS: Record<string, string> = {
  today: "today",
  yesterday: "yesterday",
  "7d": "the last 7 days",
  "30d": "the last 30 days",
  "90d": "the last 90 days",
  month: "this month",
  "last-month": "last month",
  year: "this year",
  all: "all time",
};
const OP_WORDS: Record<string, string> = { eq: "is", ne: "is not", in: "is one of", contains: "contains", gt: ">", gte: "≥", lt: "<", lte: "≤", empty: "is empty", not_empty: "is not empty" };

/** The spec in plain words, shown under every answer so the admin can check it. */
export function describeSpec(spec: QuerySpec): string {
  const dataset = datasetByKey(spec.dataset)!;
  const label = (name?: string) => dataset.fields.find((field) => field.name === name)?.label ?? dataset.distinct?.find((item) => item.name === name)?.label ?? name ?? "";
  const parts: string[] = [];
  if (spec.kind === "rows") parts.push(`Latest ${spec.limit} ${dataset.label.toLowerCase()} (${spec.columns.map(label).join(", ")})`);
  else {
    const metric =
      spec.metric.op === "count" ? `Number of ${dataset.label.toLowerCase()}` : spec.metric.op === "count_distinct" ? label(spec.metric.field) : `${{ sum: "Total", avg: "Average", min: "Lowest", max: "Highest" }[spec.metric.op]} ${label(spec.metric.field).toLowerCase()}`;
    parts.push(metric);
    if (spec.group.by === "field") parts.push(`by ${label(spec.group.field).toLowerCase()}`);
    if (spec.group.by === "date") parts.push(spec.group.unit === "weekday" ? "by day of the week" : `per ${spec.group.unit}`);
  }
  for (const filter of spec.filters) parts.push(`where ${label(filter.field).toLowerCase()} ${OP_WORDS[filter.op]}${filter.value !== undefined && !["empty", "not_empty"].includes(filter.op) ? ` ${Array.isArray(filter.value) ? filter.value.join(", ") : String(filter.value)}` : ""}`);
  parts.push(spec.range.preset === "custom" ? `from ${spec.range.from} to ${spec.range.to}` : RANGE_WORDS[spec.range.preset]);
  if (spec.kind === "aggregate" && spec.group.by === "field") parts.push(`(top ${spec.limit})`);
  return parts.join(", ").replace(/, \(top/, " (top");
}

function dateWindow(spec: QuerySpec, timeZone: string, now: Date): { start: Date | null; end: Date | null; from: string; to: string } {
  const today = dayIn(now, timeZone);
  const shift = (day: string, days: number) => {
    const date = new Date(`${day}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };
  const preset = spec.range.preset;
  if (preset === "all") return { start: null, end: null, from: "", to: today };
  if (preset === "90d") return { start: startOfDay(shift(today, -89), timeZone), end: startOfDay(shift(today, 1), timeZone), from: shift(today, -89), to: today };
  if (preset === "year") return { start: startOfDay(`${today.slice(0, 4)}-01-01`, timeZone), end: startOfDay(shift(today, 1), timeZone), from: `${today.slice(0, 4)}-01-01`, to: today };
  const range = resolveRange(preset === "custom" ? { from: spec.range.from, to: spec.range.to } : { preset }, timeZone, now);
  return { start: range.start, end: range.end, from: range.from, to: range.to };
}

function matchStage(dataset: Dataset, spec: QuerySpec, window: { start: Date | null; end: Date | null }): Record<string, unknown> {
  const match: Record<string, unknown> = { ...dataset.base };
  if (window.start || window.end) match[dataset.dateField] = { ...(window.start ? { $gte: window.start } : {}), ...(window.end ? { $lt: window.end } : {}) };
  const and: Record<string, unknown>[] = [];
  for (const filter of spec.filters) {
    const field = dataset.fields.find((item) => item.name === filter.field)!;
    const name = field.name;
    if (filter.op === "empty") and.push({ $or: [{ [name]: null }, { [name]: "" }, { [name]: { $exists: false } }] });
    else if (filter.op === "not_empty") and.push({ [name]: { $nin: [null, ""] } });
    else if (filter.op === "in") {
      const values = (Array.isArray(filter.value) ? filter.value : [filter.value]).map((value) => coerce(field, value)).filter((value) => value !== null);
      and.push({ [name]: { $in: values } });
    } else if (filter.op === "contains") and.push({ [name]: { $regex: String(filter.value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } });
    else {
      const value = coerce(field, Array.isArray(filter.value) ? filter.value[0] : filter.value);
      if (value === null) continue;
      if (filter.op === "eq") {
        // "Country is India" works whether the AI wrote the code or the name, in any case.
        and.push(field.type === "string" ? { [name]: { $regex: `^${String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } } : { [name]: value });
      } else and.push({ [name]: { [`$${filter.op}`]: value } });
    }
  }
  if (and.length) match.$and = and;
  return match;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Runs a checked spec, read-only, with a time limit. */
export async function runSpec(spec: QuerySpec, timeZone: string, now: Date): Promise<QueryResult> {
  const dataset = datasetByKey(spec.dataset);
  if (!dataset) throw new SpecError("Unknown dataset.");
  await connectDb();
  const window = dateWindow(spec, timeZone, now);
  const match = matchStage(dataset, spec, window);
  const fieldLabel = (name: string) => dataset.fields.find((field) => field.name === name)?.label ?? name;
  const format = (value: unknown, type?: string) => {
    if (value === null || value === undefined || value === "") return "—";
    if (value instanceof Date) return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone }).format(value);
    if (type === "boolean") return value ? "Yes" : "No";
    return String(value).slice(0, 200);
  };

  if (spec.kind === "rows") {
    const fields = [...spec.columns.filter((name) => name !== dataset.dateField), dataset.dateField];
    const rows = await dataset.model.find(match).select(fields.join(" ")).sort({ [dataset.dateField]: -1 }).limit(spec.limit).maxTimeMS(8000).lean();
    return {
      type: "rows",
      columns: fields.map((name) => ({ name, label: name === dataset.dateField ? "Date" : fieldLabel(name) })),
      rows: (rows as Array<Record<string, unknown>>).map((row) => Object.fromEntries(fields.map((name) => [name, format(row[name], dataset.fields.find((field) => field.name === name)?.type)]))),
    };
  }

  const value =
    spec.metric.op === "count" ? { $sum: 1 } : spec.metric.op === "count_distinct" ? { $addToSet: `$${spec.metric.field}` } : { [`$${spec.metric.op}`]: `$${spec.metric.field}` };
  const metricLabel = describeSpec({ ...spec, group: { by: "none" }, filters: [], range: { preset: "all" } }).replace(/, all time$/, "");
  let key: unknown = null;
  if (spec.group.by === "field") key = `$${spec.group.field}`;
  if (spec.group.by === "date") {
    const date = `$${dataset.dateField}`;
    key = spec.group.unit === "weekday" ? { $isoDayOfWeek: { date, timezone: timeZone } } : { $dateToString: { date: { $dateTrunc: { date, unit: spec.group.unit, timezone: timeZone, ...(spec.group.unit === "week" ? { startOfWeek: "monday" } : {}) } }, format: spec.group.unit === "hour" ? "%Y-%m-%dT%H" : "%Y-%m-%d", timezone: timeZone } };
  }
  const pipeline: Record<string, unknown>[] = [{ $match: match }, { $group: { _id: key, value } }];
  if (spec.metric.op === "count_distinct") pipeline.push({ $project: { value: { $size: "$value" } } });
  const rows = await dataset.model.aggregate<{ _id: unknown; value: number | null }>(pipeline as never).option({ maxTimeMS: 8000 });
  const round = (number: number | null) => (number === null || !Number.isFinite(number) ? 0 : Math.round(number * 10) / 10);

  if (spec.group.by === "none") return { type: "number", value: round(rows[0]?.value ?? 0), label: metricLabel };

  let points = rows.map((row) => ({ key: row._id, value: round(row.value) }));
  let labels: string[];
  if (spec.group.by === "date") {
    if (spec.group.unit === "weekday") {
      const byDay = new Map(points.map((point) => [Number(point.key), point.value]));
      points = WEEKDAYS.map((_, index) => ({ key: index + 1, value: byDay.get(index + 1) ?? 0 }));
      labels = WEEKDAYS;
    } else {
      // Days, weeks and months with nothing still show, as zero, so the line is honest.
      if (spec.group.unit !== "hour" && window.from) {
        const known = new Map(points.map((point) => [String(point.key), point.value]));
        const keys: string[] = [];
        const cursor = new Date(`${window.from}T12:00:00Z`);
        const last = new Date(`${window.to}T12:00:00Z`);
        if (spec.group.unit === "week") cursor.setUTCDate(cursor.getUTCDate() - ((cursor.getUTCDay() + 6) % 7));
        if (spec.group.unit === "month") cursor.setUTCDate(1);
        while (cursor <= last && keys.length < 400) {
          keys.push(cursor.toISOString().slice(0, 10));
          if (spec.group.unit === "day") cursor.setUTCDate(cursor.getUTCDate() + 1);
          else if (spec.group.unit === "week") cursor.setUTCDate(cursor.getUTCDate() + 7);
          else cursor.setUTCMonth(cursor.getUTCMonth() + 1);
        }
        points = keys.map((day) => ({ key: day, value: known.get(day) ?? 0 }));
      } else points.sort((a, b) => String(a.key).localeCompare(String(b.key)));
      const month = (day: string, withYear: boolean) => new Date(`${day.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: withYear ? undefined : "numeric", month: "short", year: withYear ? "numeric" : undefined, timeZone: "UTC" });
      labels = points.map((point) => {
        const text = String(point.key);
        if (spec.group.unit === "hour") return `${month(text, false)} ${text.slice(11, 13)}:00`;
        if (spec.group.unit === "month") return month(text, true);
        if (spec.group.unit === "week") return `Week of ${month(text, false)}`;
        return month(text, false);
      });
    }
    return { type: "series", labels, values: points.map((point) => point.value), label: metricLabel };
  }

  const field = dataset.fields.find((item) => item.name === spec.group.field)!;
  const countries = field.name === "country" ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
  const named = points.map((point) => ({
    label:
      point.key === null || point.key === undefined || point.key === ""
        ? "(none)"
        : field.type === "boolean"
          ? point.key
            ? "Yes"
            : "No"
          : countries && /^[A-Z]{2}$/.test(String(point.key))
            ? (countries.of(String(point.key)) ?? String(point.key))
            : String(point.key).slice(0, 80),
    value: point.value,
  }));
  named.sort((a, b) => (spec.sort === "label_asc" ? a.label.localeCompare(b.label) : spec.sort === "value_asc" ? a.value - b.value : b.value - a.value));
  const top = named.slice(0, spec.limit);
  return { type: "series", labels: top.map((point) => point.label), values: top.map((point) => point.value), label: metricLabel };
}

/** Datasets an admin may ask about. */
export function allowedDatasets(canView: (module: Dataset["permission"]) => boolean): string[] {
  return DATASETS.filter((dataset) => canView(dataset.permission)).map((dataset) => dataset.key);
}
