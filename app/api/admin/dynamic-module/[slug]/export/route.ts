import { logExport } from "@/lib/data-sync/log";
import { getCurrentAdmin } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { getSiteUrl } from "@/lib/site";
import { fieldTitle } from "@/lib/modules/fields";
import { getModuleBySlug } from "@/lib/modules/load";
import { loadLookups, showValue } from "@/lib/modules/values";
import { can } from "@/lib/permissions";
import { ModuleRecord } from "@/models/ModuleRecord";

const cell = (value: string) => {
  // A leading = + - @ would run as a formula in Excel.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

const strip = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** "Export": every record of the module (not the trash) as a CSV spreadsheet. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const def = await getModuleBySlug((await params).slug);
  if (!def || !def.exportToExcel) return new Response("Module not found", { status: 404 });
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, def.permission, "view")) return new Response("Not allowed", { status: 403 });

  await connectDb();
  const rows = await ModuleRecord.find({ module: def.id, deleted_at: null }).sort({ created_at: -1 }).limit(50_000).lean();
  const lookups = await loadLookups(def, rows);
  const base = await getSiteUrl();
  const fields = def.fields.filter((field) => !(field.type === "input" && field.input_type === "password"));
  const header = ["Slug", ...fields.map(fieldTitle), ...(def.statusColumn ? ["Status"] : []), "Created At", "Updated At"];
  const lines = [header.map(cell).join(",")];
  for (const row of rows) {
    const data = (row.data ?? {}) as Record<string, unknown>;
    const values = fields.map((field) => {
      const shown = showValue(field, data[field.name], lookups);
      if (shown.kind === "empty") return "";
      if (shown.kind === "files") return shown.files.map((file) => `${base}${file.url}`).join(" ");
      return shown.html ? strip(shown.text) : shown.text;
    });
    lines.push(
      [row.slug, ...values, ...(def.statusColumn ? [row.status === "inactive" ? "Inactive" : "Active"] : []), new Date(row.created_at).toISOString(), new Date(row.updated_at).toISOString()]
        .map((value) => cell(String(value ?? "")))
        .join(","),
    );
  }
  const name = def.slug.replace(/[^\w-]+/g, "_") || "module";
  await logExport({ what: `${def.name} (module)`, source: "CSV", fileName: `${name}_export.csv`, actor: { id: admin.id, name: admin.name }, count: rows.length, userAgent: _request.headers.get("user-agent") ?? "" });
  return new Response(`﻿${lines.join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}_export.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
