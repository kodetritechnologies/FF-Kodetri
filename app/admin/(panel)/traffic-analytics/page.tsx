import type { Metadata } from "next";
import { BarList, CHART_COLORS, Doughnut, Heatmap, LineChart, countryLabel, formatDuration, sourceLabel } from "@/components/admin/charts";
import { requirePermission } from "@/lib/auth/current";
import { PRESETS, resolveRange, trafficReport } from "@/lib/analytics/stats";
import { formatDateTime, timeAgo } from "@/lib/format";
import { getSite } from "@/lib/site";

export const metadata: Metadata = { title: "Traffic Analytics" };
export const dynamic = "force-dynamic";

/** The time of this request, read outside the component so rendering stays pure. */
const requestTime = () => Date.now();
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const DEVICE_ICON: Record<string, string> = { desktop: "display", mobile: "phone", tablet: "tablet" };
const DEVICE_COLOR: Record<string, string> = { desktop: "#321fdb", mobile: "#2eb85c", tablet: "#3399ff" };
const short = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function Card({ title, icon, children, extra }: { title: string; icon: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="card h-100">
      <div className="card-header bg-white d-flex align-items-center gap-2 fw-semibold">
        <i className={`bi bi-${icon} text-primary`} aria-hidden="true" /> {title}
        {extra ? <span className="ms-auto small fw-normal text-body-secondary">{extra}</span> : null}
      </div>
      <div className="card-body">{children}</div>
    </div>
  );
}

export default async function TrafficAnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("Analytics", "view");
  const params = await searchParams;
  const site = await getSite();
  const timezone = site?.timezone ?? "UTC";
  const now = requestTime();
  const range = resolveRange({ preset: first(params.preset), from: first(params.from), to: first(params.to) }, timezone, new Date(now));
  const report = await trafficReport(range.start, range.end, range.from, range.to, timezone);
  const label = range.from === range.to ? short(range.from) : `${short(range.from)} – ${short(range.to)} ${range.to.slice(0, 4)}`;
  const query = `from=${range.from}&to=${range.to}`;

  const stats = [
    { label: "Total Visitors", value: report.visitors.toLocaleString("en"), icon: "people", color: "#321fdb" },
    { label: "Page Views", value: report.pageViews.toLocaleString("en"), icon: "layers", color: "#0ea5e9" },
    { label: "Avg. Duration", value: formatDuration(report.avgDuration), icon: "clock", color: "#f59e0b" },
    { label: "Bounce Rate", value: `${report.bounceRate}%`, icon: "graph-down", color: "#ef4444" },
  ];

  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">Traffic Analytics</h1>
          <div className="text-body-secondary small">Overview of your audience and performance metrics. Visits from browsers signed in to this admin panel, search engines and &quot;Do Not Track&quot; browsers are not counted.</div>
        </div>
        <form className="d-flex flex-wrap align-items-center gap-2" action="/admin/traffic-analytics">
          <div className="btn-group btn-group-sm flex-wrap" role="group" aria-label="Date range">
            {PRESETS.map((preset) => (
              <a key={preset.value} href={`/admin/traffic-analytics?preset=${preset.value}`} className={`btn ${range.preset === preset.value ? "btn-primary" : "btn-outline-primary"}`}>
                {preset.label}
              </a>
            ))}
          </div>
          <input type="date" name="from" defaultValue={range.from} className="form-control form-control-sm w-auto" aria-label="From" />
          <input type="date" name="to" defaultValue={range.to} className="form-control form-control-sm w-auto" aria-label="To" />
          <button type="submit" className="btn btn-sm btn-primary">
            <i className="bi bi-calendar3 me-1" aria-hidden="true" /> Apply
          </button>
          <a href={`/api/admin/analytics/export?${query}`} className="btn btn-sm btn-outline-success">
            <i className="bi bi-download me-1" aria-hidden="true" /> Export
          </a>
        </form>
      </div>
      <div className="small text-body-secondary mb-3">
        <i className="bi bi-calendar3 me-1" aria-hidden="true" /> {label} · {report.sessions.toLocaleString("en")} visits · times in {timezone}
      </div>

      <div className="row g-3 mb-3">
        {stats.map((stat) => (
          <div key={stat.label} className="col-sm-6 col-xl-3">
            <div className="card h-100">
              <div className="card-body d-flex align-items-center gap-3">
                <div className="an-stat-icon" style={{ background: `${stat.color}1a`, color: stat.color }}>
                  <i className={`bi bi-${stat.icon}`} aria-hidden="true" />
                </div>
                <div>
                  <div className="text-body-secondary small fw-semibold">{stat.label}</div>
                  <div className="fs-3 fw-bold lh-1">{stat.value}</div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-6">
          <Card title="Traffic Overview" icon="graph-up">
            <LineChart
              labels={report.daily.map((day) => short(day.day))}
              series={[
                { name: "Page Views", color: "#321fdb", values: report.daily.map((day) => day.views) },
                { name: "Unique Visitors", color: "#0ea5e9", values: report.daily.map((day) => day.visitors), dashed: true },
              ]}
            />
          </Card>
        </div>
        <div className="col-lg-6">
          <Card title="Peak Activity Heatmap" icon="fire" extra="Day vs Hour">
            <Heatmap data={report.heatmap} />
          </Card>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-7">
          <Card title="User Geo-Location" icon="globe2" extra="Top 10 countries by visitors">
            <BarList
              items={report.countries.map((row) => {
                const country = countryLabel(row.code);
                return { key: row.code || "unknown", value: row.count, label: <><span className="me-2">{country.flag}</span>{country.name}</> };
              })}
              empty="No visitors in this period."
            />
          </Card>
        </div>
        <div className="col-lg-5">
          <Card title="Audience & Tech" icon="devices">
            <div className="row g-3">
              <div className="col-6">
                <div className="small fw-semibold text-center mb-1">Device</div>
                <Doughnut size={130} segments={["desktop", "mobile", "tablet"].map((name) => ({ label: name[0].toUpperCase() + name.slice(1), value: report.devices.find((row) => row.name === name)?.count ?? 0, color: DEVICE_COLOR[name] }))} />
              </div>
              <div className="col-6">
                <div className="small fw-semibold text-center mb-1">Retention</div>
                <Doughnut
                  size={130}
                  segments={[
                    { label: "New", value: report.retention.fresh, color: "#f9b115" },
                    { label: "Returning", value: report.retention.returning, color: "#3399ff" },
                  ]}
                />
              </div>
            </div>
            <div className="small fw-semibold mt-3 mb-2">Top Browsers</div>
            <BarList items={report.browsers.map((row) => ({ key: row.name, value: row.count, label: row.name }))} empty="No browser data available" color={CHART_COLORS[1]} />
          </Card>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-6">
          <Card title="Top Viewed Pages" icon="file-earmark-text">
            {report.pages.length === 0 ? (
              <div className="text-body-secondary small text-center py-3">No data available</div>
            ) : (
              <table className="table table-sm align-middle mb-0">
                <thead>
                  <tr>
                    <th>Page Path</th>
                    <th className="text-end">Views</th>
                  </tr>
                </thead>
                <tbody>
                  {report.pages.map((row) => (
                    <tr key={row.path}>
                      <td className="text-break">
                        <a href={row.path} target="_blank" rel="noreferrer" className="font-monospace small">
                          {row.path}
                        </a>
                        {row.title ? <div className="small text-body-secondary text-truncate" style={{ maxWidth: 420 }}>{row.title}</div> : null}
                      </td>
                      <td className="text-end fw-semibold">{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
        <div className="col-lg-6">
          <Card title="Top Traffic Sources" icon="signpost-split" extra="Where visits started">
            <BarList items={report.sources.map((row) => ({ key: row.name, value: row.count, label: sourceLabel(row.name) }))} color={CHART_COLORS[2]} />
          </Card>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header bg-white d-flex align-items-center gap-2 fw-semibold">
          <i className="bi bi-list-ul text-primary" aria-hidden="true" /> Recent Visitors Log
          <a href={`/api/admin/analytics/export?${query}`} className="btn btn-sm btn-outline-primary ms-auto">
            View All Logs (CSV)
          </a>
        </div>
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th>Location</th>
                <th>Device</th>
                <th>Browser</th>
                <th>Page Visited</th>
                <th>Source</th>
                <th>Time on page</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {report.recent.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-body-secondary py-4">
                    No recent visitors found.
                  </td>
                </tr>
              ) : (
                report.recent.map((row) => {
                  const country = countryLabel(row.country);
                  return (
                    <tr key={row.id}>
                      <td>
                        <span className="me-1">{country.flag}</span>
                        {country.name}
                      </td>
                      <td>
                        <i className={`bi bi-${DEVICE_ICON[row.device] ?? "display"} me-1`} aria-hidden="true" />
                        <span className="text-capitalize">{row.device}</span>
                        <div className="small text-body-secondary">{row.os}</div>
                      </td>
                      <td>
                        {row.browser} <span className="text-body-secondary small">{row.browserVersion}</span>
                      </td>
                      <td className="text-break small">
                        <span className="font-monospace">{row.path}</span>
                        {row.title ? <div className="text-body-secondary">{row.title}</div> : null}
                      </td>
                      <td className="small">{sourceLabel(row.source)}</td>
                      <td className="small">{formatDuration(row.duration)}</td>
                      <td className="small text-nowrap" title={formatDateTime(row.at, timezone)}>
                        {timeAgo(row.at, now)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
