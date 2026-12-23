import { logExport } from "@/lib/data-sync/log";
import { getCurrentAdmin } from "@/lib/auth/current";
import { resolveRange } from "@/lib/analytics/stats";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { PageView } from "@/models/PageView";

const cell = (value: string) => {
  // A leading = + - @ would run as a formula in Excel.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Every page view of the chosen range as CSV (up to 100,000 rows). */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "Analytics", "view")) return new Response("Not allowed", { status: 403 });
  const url = new URL(request.url);
  const site = await getSite();
  const timezone = site?.timezone ?? "UTC";
  const range = resolveRange({ from: url.searchParams.get("from") ?? "", to: url.searchParams.get("to") ?? "", preset: url.searchParams.get("preset") ?? "" }, timezone, new Date());
  await connectDb();
  const rows = await PageView.find({ created_at: { $gte: range.start, $lt: range.end } }).sort({ created_at: -1 }).limit(100_000).lean();
  const lines = [["Time", "Page", "Title", "Source", "Referrer", "Country", "Device", "Browser", "OS", "Seconds on page", "Visitor", "Visit"].join(",")];
  const format = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  for (const row of rows)
    lines.push(
      [format.format(row.created_at).replace(",", ""), row.path, row.title, row.source, row.referrer, row.country, row.device, `${row.browser} ${row.browser_version}`.trim(), row.os, String(row.duration), row.visitor, row.session]
        .map((value) => cell(String(value ?? "")))
        .join(","),
    );
  await logExport({ what: "Website traffic", source: "CSV", fileName: `traffic_${range.from}_${range.to}.csv`, actor: { id: admin.id, name: admin.name }, count: rows.length, userAgent: request.headers.get("user-agent") ?? "" });
  return new Response(`﻿${lines.join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="traffic_${range.from}_${range.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
