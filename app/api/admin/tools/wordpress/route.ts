import { getCurrentAdmin } from "@/lib/auth/current";
import { finishSyncLog, startSyncLog } from "@/lib/data-sync/log";
import { importWordPress, parseWordPress } from "@/lib/data-sync/wordpress";
import { assertSameOrigin } from "@/lib/http/request";
import { can } from "@/lib/permissions";

export const maxDuration = 300;
const MAX_BYTES = 50 * 1024 * 1024;

const json = (data: unknown, status = 200) => Response.json(data, { status });

/**
 * Tools → Import, WordPress. mode=analyze returns what the file holds; mode=import brings it in
 * and streams progress as one JSON object per line, ending with { done, result }.
 */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return json({ error: "Forbidden" }, 403);
  }
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "DataTools", "create")) return json({ error: "You do not have permission to import." }, 403);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return json({ error: "Choose a WordPress export file (.xml)." }, 400);
  if (file.size > MAX_BYTES) return json({ error: "The file is larger than 50 MB." }, 400);
  if (!/\.xml$/i.test(file.name)) return json({ error: "Choose the .xml file WordPress made (Tools → Export)." }, 400);
  let data;
  try {
    data = parseWordPress(await file.text());
  } catch (error) {
    return json({ error: (error as Error).message || "The file could not be read." }, 400);
  }
  const counts = {
    blogCategories: data.categories.length,
    tags: data.tags.length,
    attachments: data.attachments.length,
    blogs: data.posts.length,
    pages: data.pages.length,
    productCategories: data.productCategories.length,
    products: data.products.length,
    variations: data.variations.length,
  };
  if (form!.get("mode") !== "import") return json({ siteUrl: data.siteUrl, counts });

  const options = {
    media: form!.get("media") === "on",
    blogs: form!.get("blogs") === "on",
    pages: form!.get("pages") === "on",
    products: form!.get("products") === "on" && can(admin.access, "Product", "create"),
    keepStatus: form!.get("keep_status") === "on",
  };
  const what = [options.blogs ? "Blogs, Categories, Tags" : "", options.pages ? "Pages" : "", options.products ? "Products" : "", options.media ? "Media" : ""].filter(Boolean).join(", ") || "Nothing";
  const logId = await startSyncLog({ action: "Import", what, source: "WordPress XML", fileName: file.name, actor: { id: admin.id, name: admin.name }, userAgent: request.headers.get("user-agent") ?? "" });
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (value: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      try {
        const result = await importWordPress(data, options, admin.id, (step, message, percent) => send({ step, message, percent }));
        const totals = Object.values(result.counts);
        const errors = Object.entries(result.errors).flatMap(([key, lines]) => lines.map((line) => `${key}: ${line}`));
        await finishSyncLog(logId, {
          total: totals.reduce((sum, row) => sum + row.created + row.skipped + row.failed, 0),
          ok: totals.reduce((sum, row) => sum + row.created, 0),
          failed: totals.reduce((sum, row) => sum + row.failed, 0),
          skipped: totals.reduce((sum, row) => sum + row.skipped, 0),
          errors,
        });
        send({ done: true, result });
      } catch (error) {
        await finishSyncLog(logId, { total: 0, ok: 0, failed: 0 }, (error as Error).message);
        send({ done: true, error: "An unexpected error occurred during import. See Import-Export Logs for details." });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
