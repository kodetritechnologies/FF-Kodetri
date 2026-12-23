import { logExport } from "@/lib/data-sync/log";
import { getCurrentAdmin } from "@/lib/auth/current";
import { fieldKey, fieldLabel, FILE_TYPES } from "@/lib/forms/fields";
import { loadFormForSubmissions } from "@/lib/forms/load";
import type { StoredFile } from "@/lib/forms/uploads";
import { can } from "@/lib/permissions";
import { FormSubmission } from "@/models/FormSubmission";

const cell = (value: string) => {
  // A leading = + - @ would run as a formula in Excel.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** CSV of a form's submissions: fields marked "Allowed to Export", then the date and time. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "FormSubmission", "view"))
    return new Response("Not allowed", { status: 403 });
  const loaded = await loadFormForSubmissions((await params).id);
  if (!loaded) return new Response("Form not found", { status: 404 });
  const { form, fields } = loaded;
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const filter: Record<string, unknown> = { form: form._id };
  if (from && to && /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to))
    filter.created_at = {
      $gte: new Date(`${from}T00:00:00Z`),
      $lte: new Date(`${to}T23:59:59.999Z`),
    };
  const rows = await FormSubmission.find(filter).sort({ created_at: -1 }).limit(50_000).lean();
  const exported = fields.filter((field) => field.allow_export !== false);
  const base = new URL(request.url).origin;
  const lines = [
    [...exported.map(fieldLabel), "Submitted Date", "Submitted Time"].map(cell).join(","),
  ];
  for (const row of rows) {
    const values = (row.values ?? {}) as Record<string, unknown>;
    const iso = new Date(row.created_at as Date).toISOString();
    lines.push(
      [
        ...exported.map((field) => {
          const value = values[fieldKey(field)];
          if (FILE_TYPES.includes(field.type))
            return ((Array.isArray(value) ? value : []) as StoredFile[])
              .map((file) => `${base}/api/admin/form-files/${file.path}`)
              .join(" ");
          return Array.isArray(value) ? value.join(", ") : String(value ?? "");
        }),
        iso.slice(0, 10),
        iso.slice(11, 19),
      ]
        .map((value) => cell(String(value)))
        .join(","),
    );
  }
  const name = form.name.replace(/[^\w]+/g, "_").replace(/^_|_$/g, "") || "form";
  await logExport({ what: `${form.name} (form submissions)`, source: "CSV", fileName: `${name}_export.csv`, actor: { id: admin.id, name: admin.name }, count: rows.length, userAgent: request.headers.get("user-agent") ?? "" });
  return new Response(`﻿${lines.join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}_export.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
