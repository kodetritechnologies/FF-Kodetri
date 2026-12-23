/**
 * Small charts drawn as plain SVG and HTML: no chart library, nothing loaded from a CDN, and
 * they render on the server. Hover shows the numbers (title tooltips).
 */

export const CHART_COLORS = ["#321fdb", "#0ea5e9", "#2eb85c", "#f9b115", "#e55353", "#6f42c1", "#20c997", "#fd7e14"];

/** A top value that splits into 4 equal, round steps: 4, 8, 20, 40, 100, ... */
const nice = (value: number) => {
  const raw = Math.max(1, value / 4);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((item) => item * power >= raw) ?? 10) * power;
  return step * 4;
};

/** Lines over days or minutes, with a soft fill under the first one. */
export function LineChart({
  labels,
  series,
  height = 260,
  max: fixedMax,
}: {
  labels: string[];
  series: Array<{ name: string; color: string; values: number[]; dashed?: boolean }>;
  height?: number;
  /** A fixed top of the scale (100 for percentages); otherwise it follows the data. */
  max?: number;
}) {
  const width = 640;
  const pad = { top: 16, right: 12, bottom: 28, left: 36 };
  const max = fixedMax ?? nice(Math.max(1, ...series.flatMap((item) => item.values)));
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const x = (index: number) => pad.left + (labels.length <= 1 ? innerW / 2 : (index / (labels.length - 1)) * innerW);
  const y = (value: number) => pad.top + innerH - (value / max) * innerH;
  const every = Math.max(1, Math.ceil(labels.length / 8));
  return (
    <div>
      <div className="d-flex gap-3 justify-content-end small mb-1">
        {series.map((item) => (
          <span key={item.name} className="d-inline-flex align-items-center gap-1">
            <span style={{ width: 12, height: 3, background: item.color, display: "inline-block" }} /> {item.name}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-100" role="img" aria-label={series.map((item) => item.name).join(" and ")}>
        <defs>
          <linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={series[0]?.color} stopOpacity="0.25" />
            <stop offset="100%" stopColor={series[0]?.color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((step) => (
          <g key={step}>
            <line x1={pad.left} x2={width - pad.right} y1={y(max * step)} y2={y(max * step)} stroke="#e9edf3" />
            <text x={pad.left - 6} y={y(max * step) + 4} textAnchor="end" fontSize="10" fill="#8a93a2">
              {Math.round(max * step)}
            </text>
          </g>
        ))}
        {labels.map((label, index) =>
          index % every === 0 || index === labels.length - 1 ? (
            <text key={label + index} x={x(index)} y={height - 8} textAnchor="middle" fontSize="10" fill="#8a93a2">
              {label}
            </text>
          ) : null,
        )}
        {series.map((item, seriesIndex) => {
          const points = item.values.map((value, index) => `${x(index)},${y(value)}`).join(" ");
          return (
            <g key={item.name}>
              {seriesIndex === 0 && item.values.length > 1 ? (
                <polygon points={`${x(0)},${y(0)} ${points} ${x(item.values.length - 1)},${y(0)}`} fill="url(#chart-fill)" />
              ) : null}
              <polyline points={points} fill="none" stroke={item.color} strokeWidth="2.5" strokeDasharray={item.dashed ? "5 5" : undefined} strokeLinejoin="round" />
              {item.values.map((value, index) => (
                <circle key={index} cx={x(index)} cy={y(value)} r="3.5" fill="#fff" stroke={item.color} strokeWidth="2">
                  <title>{`${labels[index]}: ${value} ${item.name}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Vertical bars, one per label (days, weeks, months), with a value scale. */
export function ColumnChart({ labels, values, color = "#321fdb", height = 220, name = "" }: { labels: string[]; values: number[]; color?: string; height?: number; name?: string }) {
  const width = 640;
  const pad = { top: 12, right: 8, bottom: 28, left: 36 };
  const max = nice(Math.max(1, ...values));
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const slot = innerW / Math.max(1, values.length);
  const bar = Math.max(2, Math.min(40, slot * 0.7));
  const y = (value: number) => pad.top + innerH - (value / max) * innerH;
  const every = Math.max(1, Math.ceil(labels.length / 8));
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-100" role="img" aria-label={name || "Bar chart"} data-testid="column-chart">
      {[0, 0.25, 0.5, 0.75, 1].map((step) => (
        <g key={step}>
          <line x1={pad.left} x2={width - pad.right} y1={y(max * step)} y2={y(max * step)} stroke="#e9edf3" />
          <text x={pad.left - 6} y={y(max * step) + 4} textAnchor="end" fontSize="10" fill="#8a93a2">
            {Math.round(max * step)}
          </text>
        </g>
      ))}
      {values.map((value, index) => {
        const x = pad.left + slot * index + (slot - bar) / 2;
        return (
          <g key={index}>
            <rect x={x} y={y(value)} width={bar} height={Math.max(0, pad.top + innerH - y(value))} rx="2" fill={color}>
              <title>{`${labels[index]}: ${value}`}</title>
            </rect>
            {index % every === 0 || index === values.length - 1 ? (
              <text x={x + bar / 2} y={height - 8} textAnchor="middle" fontSize="10" fill="#8a93a2">
                {labels[index]}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

/** A ring chart with the biggest share in the middle. */
export function Doughnut({ segments, size = 160, label }: { segments: Array<{ label: string; value: number; color: string }>; size?: number; label?: string }) {
  const total = segments.reduce((sum, item) => sum + item.value, 0);
  const radius = 15.9155;
  let offset = 25;
  const top = [...segments].sort((a, b) => b.value - a.value)[0];
  return (
    <div className="text-center">
      <svg viewBox="0 0 42 42" width={size} height={size} role="img" aria-label={label ?? segments.map((item) => `${item.label} ${item.value}`).join(", ")}>
        <circle cx="21" cy="21" r={radius} fill="none" stroke="#eef1f6" strokeWidth="5" />
        {total > 0
          ? segments.map((item) => {
              const share = (item.value / total) * 100;
              const element = (
                <circle key={item.label} cx="21" cy="21" r={radius} fill="none" stroke={item.color} strokeWidth="5" strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={offset}>
                  <title>{`${item.label}: ${item.value} (${Math.round(share)}%)`}</title>
                </circle>
              );
              offset -= share;
              return element;
            })
          : null}
        <text x="21" y="21" textAnchor="middle" fontSize="6" fontWeight="700" fill="currentColor">
          {total ? `${Math.round(((top?.value ?? 0) / total) * 100)}%` : "0%"}
        </text>
        <text x="21" y="27" textAnchor="middle" fontSize="3.2" fill="#8a93a2">
          {total ? top?.label : "No data"}
        </text>
      </svg>
      <div className="d-flex flex-wrap justify-content-center gap-2 small mt-1">
        {segments.map((item) => (
          <span key={item.label} className="d-inline-flex align-items-center gap-1">
            <span className="rounded-circle d-inline-block" style={{ width: 8, height: 8, background: item.color }} />
            {item.label} <span className="text-body-secondary">{total ? Math.round((item.value / total) * 100) : 0}%</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Rows with a bar for each share. */
export function BarList({ items, empty = "No data available", color = "#321fdb" }: { items: Array<{ label: React.ReactNode; key: string; value: number; hint?: string }>; empty?: string; color?: string }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (items.length === 0) return <div className="text-body-secondary small py-3 text-center">{empty}</div>;
  return (
    <ul className="list-unstyled mb-0">
      {items.map((item) => (
        <li key={item.key} className="mb-2">
          <div className="d-flex justify-content-between small">
            <span className="text-truncate me-2">{item.label}</span>
            <span className="fw-semibold text-nowrap">
              {item.value} <span className="text-body-secondary fw-normal">({total ? Math.round((item.value / total) * 100) : 0}%)</span>
            </span>
          </div>
          <div className="progress" style={{ height: 5 }} role="presentation">
            <div className="progress-bar" style={{ width: `${(item.value / max) * 100}%`, background: color }} />
          </div>
          {item.hint ? <div className="text-body-secondary" style={{ fontSize: "0.72rem" }}>{item.hint}</div> : null}
        </li>
      ))}
    </ul>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HEAT = ["#f8fafc", "#dbeafe", "#93c5fd", "#3b82f6", "#1e40af"];

/** Day of the week against hour of the day. */
export function Heatmap({ data }: { data: number[][] }) {
  const max = Math.max(1, ...data.flat());
  const color = (value: number) => (value === 0 ? HEAT[0] : HEAT[Math.min(4, 1 + Math.floor((value / max) * 3.999))]);
  return (
    <div className="an-heat" role="table" aria-label="Page views by day and hour">
      <div className="an-heat-row" role="row">
        <span />
        {Array.from({ length: 24 }, (_, hour) => (
          <span key={hour} className="an-heat-hour" role="columnheader">
            {hour % 3 === 0 ? hour : ""}
          </span>
        ))}
      </div>
      {data.map((row, day) => (
        <div key={day} className="an-heat-row" role="row">
          <span className="an-heat-day" role="rowheader">
            {DAYS[day]}
          </span>
          {row.map((value, hour) => (
            <span key={hour} className="an-heat-cell" role="cell" style={{ background: color(value) }} title={`${DAYS[day]} ${String(hour).padStart(2, "0")}:00: ${value} views`} />
          ))}
        </div>
      ))}
      <div className="d-flex align-items-center gap-1 justify-content-end small text-body-secondary mt-2">
        Low {HEAT.map((item) => <span key={item} className="an-heat-key" style={{ background: item }} />)} High
      </div>
    </div>
  );
}

/** Small bars, one per minute. */
export function MiniBars({ values, color = "#321fdb", height = 60 }: { values: number[]; color?: string; height?: number }) {
  const max = Math.max(1, ...values);
  return (
    <div className="d-flex align-items-end gap-1" style={{ height }} role="img" aria-label="Page views per minute, last 30 minutes">
      {values.map((value, index) => (
        <span key={index} title={`${values.length - index} min ago: ${value} views`} style={{ flex: 1, height: `${Math.max(4, (value / max) * 100)}%`, background: value ? color : "#e9edf3", borderRadius: 2 }} />
      ))}
    </div>
  );
}

let regionNames: Intl.DisplayNames | null = null;
/** "IN" → "India" with its flag. */
export function countryLabel(code: string): { flag: string; name: string } {
  if (!/^[A-Z]{2}$/.test(code)) return { flag: "🌐", name: "Unknown" };
  regionNames ??= new Intl.DisplayNames(["en"], { type: "region" });
  const flag = String.fromCodePoint(...[...code].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65));
  return { flag, name: regionNames.of(code) ?? code };
}

export function formatDuration(seconds: number): string {
  if (!seconds) return "0s";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s}s`;
  return `${s}s`;
}

export const SOURCE_LABELS: Record<string, string> = {
  direct: "Direct",
  referral: "Referral",
  google_ads: "Google Ads",
  facebook_ads: "Facebook Ads",
  internal: "Internal",
};

export const sourceLabel = (name: string) =>
  SOURCE_LABELS[name] ?? name.replace(/^organic_(\w+)/, (_, engine: string) => `${engine[0].toUpperCase()}${engine.slice(1)} (search)`).replace(/^social_(\w+)/, (_, site: string) => `${site[0].toUpperCase()}${site.slice(1)} (social)`);
