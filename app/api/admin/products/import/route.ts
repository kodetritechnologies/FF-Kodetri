import { logActivity } from "@/lib/activity";
import { getCurrentAdmin, type CurrentAdmin } from "@/lib/auth/current";
import { startSyncLog } from "@/lib/data-sync/log";
import { connectDb } from "@/lib/db";
import { assertSameOrigin } from "@/lib/http/request";
import { enqueue } from "@/lib/jobs/queue";
import { can } from "@/lib/permissions";
import { CHUNK_SIZE, ImportFileError, markDuplicateSkus, planImport, readImportFile } from "@/lib/store/product-import";
import { IMPORT_MODES, MATCH_OPTIONS, MAX_IMPORT_BYTES, type ImportMode, type MatchBy } from "@/lib/store/product-import-columns";
import { readShopifyFile } from "@/lib/store/shopify-import";
import { ProductImport, ProductImportChunk } from "@/models/ProductImport";

export const maxDuration = 300;

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const allowed = (admin: CurrentAdmin | null, mode?: ImportMode) =>
  !!admin && (mode === "create_only" ? can(admin.access, "Product", "create") : mode === "update_only" ? can(admin.access, "Product", "update") : mode ? can(admin.access, "Product", "create") && can(admin.access, "Product", "update") : can(admin.access, "Product", "create") || can(admin.access, "Product", "update"));

/**
 * Products → Import Products. step=check reads the file and returns what each product would do
 * (nothing is changed); step=import stores the rows and starts the background import.
 */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return json({ error: "Forbidden" }, 403);
  }
  const admin = await getCurrentAdmin();
  const form = await request.formData().catch(() => null);
  const mode = (IMPORT_MODES.find((item) => item.value === form?.get("mode"))?.value ?? "create_update") as ImportMode;
  const matchBy = (MATCH_OPTIONS.find((item) => item.value === form?.get("match_by"))?.value ?? "auto") as MatchBy;
  if (!allowed(admin, mode)) return json({ error: mode === "create_only" ? "You do not have permission to create products." : mode === "update_only" ? "You do not have permission to update products." : "Create and update needs permission to both create and update products." }, 403);
  const shopify = form?.get("format") === "shopify";
  // Shopify: missing categories and brands are created, images downloaded (both can be switched off).
  const createMissing = shopify && form?.get("create_missing") !== "0";
  const downloadImages = shopify && form?.get("download_images") !== "0";
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size) return json({ error: shopify ? "Choose the .csv file Shopify made." : "Choose a .csv or .xlsx file." }, 400);
  if (file.size > MAX_IMPORT_BYTES) return json({ error: "The file is larger than 10 MB." }, 400);

  let data;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    data = shopify ? readShopifyFile(file.name, bytes) : await readImportFile(file.name, bytes);
    if (shopify) markDuplicateSkus(data.groups);
  } catch (error) {
    if (error instanceof ImportFileError) return json({ error: error.message }, 400);
    throw error;
  }

  if (form!.get("step") !== "import") {
    const plans = await planImport(data, { mode, matchBy, createMissing });
    const count = (test: (plan: (typeof plans)[number]) => boolean) => plans.filter(test).length;
    return json({
      source: data.source,
      rowCount: data.rowCount,
      notices: data.notices,
      warehouses: data.warehouses.map((item) => item.name),
      images: shopify ? data.groups.reduce((sum, group) => sum + (group.shopify?.images.length ?? 0), 0) : 0,
      summary: {
        products: plans.length,
        create: count((plan) => plan.action === "create"),
        update: count((plan) => plan.action === "update"),
        skip: count((plan) => plan.action === "skip" && !plan.failed),
        failed: count((plan) => plan.failed),
        warnings: count((plan) => plan.problems.some((problem) => problem.level === "warning")),
      },
      rows: plans.map((plan) => ({ line: plan.line, action: plan.action, failed: plan.failed, name: plan.name, problems: plan.problems })),
    });
  }

  await connectDb();
  const running = await ProductImport.exists({ status: { $in: ["queued", "running"] }, created_at: { $gt: new Date(Date.now() - 6 * 60 * 60 * 1000) } });
  if (running) return json({ error: "Another product import is still running. Wait for it to finish.", id: String(running._id) }, 409);
  const actor = { id: admin!.id, name: admin!.name };
  const logId = await startSyncLog({ action: "Import", what: "Products", source: data.source, fileName: file.name, actor, userAgent: request.headers.get("user-agent") ?? "" });
  const chunks = Math.ceil(data.groups.length / CHUNK_SIZE);
  const job = await new ProductImport({
    file_name: file.name.slice(0, 200),
    source: data.source,
    format: shopify ? "shopify" : "standalone",
    download_images: downloadImages,
    create_missing: createMissing,
    mode,
    match_by: matchBy,
    columns: data.columns,
    warehouses: data.warehouses,
    total: data.groups.length,
    rows: data.rowCount,
    chunks,
    log_id: logId ?? "",
    actor: admin!.id,
    actor_name: admin!.name,
  }).save();
  const docs = Array.from({ length: chunks }, (_, index) => ({ import_id: job._id, index, groups: data.groups.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE) }));
  for (let i = 0; i < docs.length; i += 20) await ProductImportChunk.insertMany(docs.slice(i, i + 20));
  const label = `Product import: ${file.name}`.slice(0, 200);
  await enqueue("products.import", { id: String(job._id), label }, { label, maxAttempts: 3 });
  await logActivity({ module: "Product", action: "import_started", actorId: admin!.id, actorName: admin!.name, targetId: String(job._id), summary: `Started importing ${data.groups.length} product(s) from "${file.name}"` });
  return json({ id: String(job._id) });
}

/** Progress of an import (?id=...). */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!allowed(admin)) return json({ error: "Not allowed" }, 403);
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f]{24}$/.test(id)) return json({ error: "Import not found." }, 404);
  await connectDb();
  const job = await ProductImport.findById(id).select("-problems.name").lean();
  if (!job) return json({ error: "Import not found." }, 404);
  const problems = job.problems ?? [];
  return json({
    id,
    fileName: job.file_name,
    status: job.status,
    total: job.total,
    processed: job.processed,
    created: job.created,
    updated: job.updated,
    skipped: job.skipped,
    failed: job.failed,
    errors: problems.filter((problem) => problem.level === "error").length,
    warnings: problems.filter((problem) => problem.level === "warning").length,
    error: job.error,
    finishedAt: job.finished_at,
  });
}
