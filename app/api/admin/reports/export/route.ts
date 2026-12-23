import { resolveRange } from "@/lib/analytics/stats";
import { getCurrentAdmin } from "@/lib/auth/current";
import { logExport } from "@/lib/data-sync/log";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { buildReport, REPORTS, reportCsv, type ReportKey } from "@/lib/store/reports";

/** One report as a CSV file (same numbers as on the screen). */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "Report", "view")) return new Response("Not allowed", { status: 403 });
  const url = new URL(request.url);
  const key = (REPORTS.some((item) => item.key === url.searchParams.get("report")) ? url.searchParams.get("report") : "sales") as ReportKey;
  const timezone = (await getSite())?.timezone ?? "UTC";
  const range = resolveRange({ from: url.searchParams.get("from") ?? "", to: url.searchParams.get("to") ?? "", preset: url.searchParams.get("preset") || "30d" }, timezone, new Date());
  const low = Number.parseInt(url.searchParams.get("low") ?? "", 10);
  const report = await buildReport(key, range, timezone, { low: Number.isFinite(low) ? low : 5 });
  const fileName = report.undated ? `${key}_report.csv` : `${key}_report_${range.from}_${range.to}.csv`;
  await logExport({ what: `${REPORTS.find((item) => item.key === key)!.label} report`, source: "CSV", fileName, actor: { id: admin.id, name: admin.name }, count: report.rows.length, userAgent: request.headers.get("user-agent") ?? "" });
  return new Response(`﻿${reportCsv(report)}`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${fileName}"`, "Cache-Control": "no-store" } });
}
