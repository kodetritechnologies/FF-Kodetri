import { getCurrentAdmin } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { ProductImport } from "@/models/ProductImport";

const cell = (value: string) => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const LEVELS: Record<string, string> = { error: "Error", warning: "Warning", note: "Note" };
const ACTIONS: Record<string, string> = { create: "Created", update: "Updated", skip: "Skipped" };

/** "Download error report": the problems of an import (?id=...) as CSV. */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin || !(can(admin.access, "Product", "create") || can(admin.access, "Product", "update"))) return new Response("Not allowed", { status: 403 });
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f]{24}$/.test(id)) return new Response("Import not found", { status: 404 });
  await connectDb();
  const job = await ProductImport.findById(id).select("file_name problems").lean();
  if (!job) return new Response("Import not found", { status: 404 });
  const lines = [["Row", "Product", "Result", "Level", "Problem"].join(",")];
  for (const problem of job.problems ?? [])
    lines.push([String(problem.line ?? ""), problem.name ?? "", ACTIONS[problem.action ?? ""] ?? problem.action ?? "", LEVELS[problem.level ?? ""] ?? problem.level ?? "", problem.message ?? ""].map((value) => cell(String(value))).join(","));
  const base = (job.file_name || "products").replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "-").slice(0, 80);
  return new Response(`﻿${lines.join("\r\n")}\r\n`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${base}-import-report.csv"`, "Cache-Control": "no-store" },
  });
}
