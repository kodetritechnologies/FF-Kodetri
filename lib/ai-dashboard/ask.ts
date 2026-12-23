import "server-only";
import { aiComplete, readJson } from "@/lib/ai";
import { dayIn } from "@/lib/analytics/stats";
import { DATASETS } from "./datasets";
import { CHARTS, cleanSpec, METRICS, OPS, PRESETS, UNITS, type Chart, type QuerySpec } from "./query";

/** What the AI is told: the datasets this admin may read, their fields, and the answer format. */
function systemPrompt(allowed: string[], today: string, timeZone: string): string {
  const datasets = DATASETS.filter((dataset) => allowed.includes(dataset.key)).map((dataset) => ({
    key: dataset.key,
    about: dataset.description,
    fields: dataset.fields.map((field) => ({ name: field.name, label: field.label, type: field.type, ...(field.values ? { values: field.values } : {}), ...(field.listOnly ? { only_in_columns: true } : {}) })),
    ...(dataset.distinct ? { count_distinct: dataset.distinct } : {}),
  }));
  return [
    "You turn a website admin's question about their own data into a JSON query plan. You never write database queries.",
    `Today is ${today} (time zone ${timeZone}).`,
    `Datasets: ${JSON.stringify(datasets)}`,
    "Answer with JSON only, in this shape:",
    JSON.stringify({
      title: "short title, 3-7 words",
      dataset: "one dataset key",
      kind: "aggregate | rows (rows = a list of the latest records)",
      metric: { op: METRICS.join(" | "), field: "number field for sum/avg/min/max, or a count_distinct name" },
      group: { by: "none | field | date", field: "field name when by=field", unit: `${UNITS.join(" | ")} when by=date` },
      filters: [{ field: "field name", op: OPS.join(" | "), value: "string, number, boolean or a list for in" }],
      range: { preset: PRESETS.join(" | "), from: "YYYY-MM-DD when custom", to: "YYYY-MM-DD when custom" },
      sort: "value_desc | value_asc | label_asc",
      limit: "1-50",
      columns: ["field names, only for kind=rows"],
      chart: CHARTS.join(" | "),
    }),
    "Rules: 'visitors' means count_distinct of visitor on page_views; 'visits' means count_distinct of session. Trends over time use group by date and chart line. A single total uses group none and chart number. Rankings (top pages, countries, sources) use group by field, sort value_desc, chart bar. Shares use chart doughnut. Fields marked only_in_columns may not be used in filters or groups. Countries are 2-letter codes (India = IN). If no range is said, use 30d.",
  ].join("\n");
}

/** Asks the AI for a plan, then checks it; the chart the admin picked wins when it fits. */
export async function askDashboard(input: { prompt: string; chart: Chart | "auto"; allowed: string[]; adminId: string; timeZone: string; now: Date }): Promise<QuerySpec> {
  const answer = await aiComplete({
    system: systemPrompt(input.allowed, dayIn(input.now, input.timeZone), input.timeZone),
    prompt: input.prompt,
    maxTokens: 800,
    adminId: input.adminId,
  });
  const raw = readJson<Record<string, unknown>>(answer);
  if (input.chart !== "auto") raw.chart = input.chart;
  return cleanSpec(raw, input.allowed);
}
