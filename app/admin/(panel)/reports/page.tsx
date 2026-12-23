import type { Metadata } from "next";
import { ColumnChart } from "@/components/admin/charts";
import { requirePermission } from "@/lib/auth/current";
import { PRESETS, resolveRange } from "@/lib/analytics/stats";
import { getSite } from "@/lib/site";
import { requestNow } from "@/lib/site/now";
import { buildReport, REPORTS, type ReportKey } from "@/lib/store/reports";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const short = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("Report", "view");
  const params = await searchParams;
  const key = (REPORTS.some((item) => item.key === first(params.report)) ? first(params.report) : "sales") as ReportKey;
  const site = await getSite();
  const timezone = site?.timezone ?? "UTC";
  const symbol = site?.currency?.symbol ?? "";
  const range = resolveRange({ preset: first(params.preset) || "30d", from: first(params.from), to: first(params.to) }, timezone, requestNow());
  const low = Number.parseInt(first(params.low), 10);
  const report = await buildReport(key, range, timezone, { low: Number.isFinite(low) ? low : 5 });
  const money = (value: number) => `${symbol}${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const show = (value: string | number, kind?: string) => (kind === "money" ? money(Number(value)) : kind === "number" ? Number(value).toLocaleString("en-IN") : value || "—");
  const exportQuery = new URLSearchParams({ report: key, from: range.from, to: range.to, ...(key === "inventory" ? { low: String(Number.isFinite(low) ? low : 5) } : {}) });
  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">Reports</h1>
          <div className="text-body-secondary small">Sales, products, customers and stock of your store.</div>
        </div>
        <form className="d-flex flex-wrap align-items-center gap-2" action="/admin/reports">
          <input type="hidden" name="report" value={key} />
          {report.undated ? (
            <>
              <label htmlFor="rp-low" className="small text-body-secondary">
                Low stock at or below
              </label>
              <input id="rp-low" type="number" min={0} name="low" defaultValue={Number.isFinite(low) ? low : 5} className="form-control form-control-sm" style={{ width: 90 }} />
            </>
          ) : (
            <>
              <div className="btn-group btn-group-sm flex-wrap" role="group" aria-label="Date range">
                {PRESETS.map((preset) => (
                  <a key={preset.value} href={`/admin/reports?report=${key}&preset=${preset.value}`} className={`btn ${range.preset === preset.value ? "btn-primary" : "btn-outline-primary"}`}>
                    {preset.label}
                  </a>
                ))}
              </div>
              <input type="date" name="from" defaultValue={range.from} className="form-control form-control-sm w-auto" aria-label="From" />
              <input type="date" name="to" defaultValue={range.to} className="form-control form-control-sm w-auto" aria-label="To" />
            </>
          )}
          <button type="submit" className="btn btn-sm btn-primary">
            Apply
          </button>
          <a href={`/api/admin/reports/export?${exportQuery}`} className="btn btn-sm btn-outline-success">
            <i className="bi bi-download me-1" aria-hidden="true" /> Export CSV
          </a>
        </form>
      </div>
      <ul className="nav nav-tabs mb-3">
        {REPORTS.map((item) => (
          <li key={item.key} className="nav-item">
            <a href={`/admin/reports?report=${item.key}${item.key === "inventory" ? "" : `&from=${range.from}&to=${range.to}`}`} className={`nav-link ${item.key === key ? "active" : ""}`} aria-current={item.key === key ? "page" : undefined}>
              <i className={`bi bi-${item.icon} me-1`} aria-hidden="true" />
              {item.label}
            </a>
          </li>
        ))}
      </ul>
      <div className="small text-body-secondary mb-3">
        {report.undated ? "Stock right now" : range.from === range.to ? short(range.from) : `${short(range.from)} – ${short(range.to)} ${range.to.slice(0, 4)}`}
        {report.note ? ` · ${report.note}` : ""}
      </div>
      <div className="row g-3 mb-3">
        {report.cards.map((card) => (
          <div key={card.label} className="col-sm-6 col-xl-3">
            <div className="card h-100">
              <div className="card-body">
                <div className="small text-body-secondary fw-semibold">{card.label}</div>
                <div className="fs-4 fw-bold" data-testid={`report-${card.label}`}>
                  {show(card.value, card.kind)}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      {report.chart && report.chart.labels.length > 1 ? (
        <div className="card mb-3">
          <div className="card-header card-header-dark">{report.chart.series[0].name}</div>
          <div className="card-body">
            <ColumnChart labels={report.chart.labels.map(short)} values={report.chart.series[0].values} name={report.chart.series[0].name} />
          </div>
        </div>
      ) : null}
      <div className="card">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0" data-testid="report-table">
            <thead>
              <tr>
                {report.columns.map((column) => (
                  <th key={column.key} className={column.kind && column.kind !== "text" ? "text-end" : ""}>
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row, index) => (
                <tr key={index}>
                  {report.columns.map((column) => (
                    <td key={column.key} className={column.kind && column.kind !== "text" ? "text-end" : ""}>
                      {show(row[column.key], column.kind)}
                    </td>
                  ))}
                </tr>
              ))}
              {report.rows.length === 0 ? (
                <tr>
                  <td colSpan={report.columns.length} className="text-center text-body-secondary py-4">
                    Nothing to show for this {report.undated ? "stock level" : "period"}.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
