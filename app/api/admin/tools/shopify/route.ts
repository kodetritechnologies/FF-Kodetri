import { getCurrentAdmin } from "@/lib/auth/current";
import { finishSyncLog, startSyncLog } from "@/lib/data-sync/log";
import { assertSameOrigin } from "@/lib/http/request";
import { can } from "@/lib/permissions";
import { importShopifyCustomers, importShopifyOrders } from "@/lib/store/shopify-import";
import { importShopifyFromApi, testShopifyCredentials } from "@/lib/store/shopify-api";

export const maxDuration = 300;
const MAX_BYTES = 50 * 1024 * 1024;

const json = (data: unknown, status = 200) => Response.json(data, { status });

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return json({ error: "Forbidden" }, 403);
  }

  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "DataTools", "create")) {
    return json({ error: "You do not have permission to import." }, 403);
  }

  const form = await request.formData().catch(() => null);
  if (!form) return json({ error: "Invalid form data." }, 400);

  const mode = String(form.get("mode") ?? "");

  // 1. Test Shopify API credentials
  if (mode === "test_api") {
    const domain = String(form.get("domain") ?? "");
    const accessToken = String(form.get("access_token") ?? "");
    const result = await testShopifyCredentials(domain, accessToken);
    return json(result, result.ok ? 200 : 400);
  }

  // 2. Direct Shopify API import
  if (mode === "api_import") {
    const domain = String(form.get("domain") ?? "");
    const accessToken = String(form.get("access_token") ?? "");
    const importCustomers = form.get("customers") === "on";
    const importProducts = form.get("products") === "on";
    const importOrders = form.get("orders") === "on";
    const downloadImages = form.get("download_images") === "on";
    const createMissing = form.get("create_missing") === "on";

    const what = [
      importProducts ? "Products" : "",
      importCustomers ? "Customers" : "",
      importOrders ? "Orders" : "",
    ].filter(Boolean).join(", ") || "Nothing";

    const logId = await startSyncLog({
      action: "Import",
      what,
      source: `Shopify API (${domain})`,
      fileName: domain,
      actor: { id: admin.id, name: admin.name },
      userAgent: request.headers.get("user-agent") ?? "",
    });

    const result = await importShopifyFromApi({
      storeDomain: domain,
      accessToken,
      importCustomers,
      importProducts,
      importOrders,
      downloadImages,
      createMissing,
    });

    const totalCreated = result.products.created + result.customers.created + result.orders.created;
    const totalFailed = result.products.failed + result.customers.failed + result.orders.failed;
    const totalSkipped = result.orders.skipped + result.customers.updated;

    await finishSyncLog(
      logId,
      {
        total: totalCreated + totalSkipped + totalFailed,
        ok: totalCreated,
        skipped: totalSkipped,
        failed: totalFailed,
      },
      result.error,
    );

    return json(result, result.ok ? 200 : 400);
  }

  // 3. Customers CSV Import
  if (mode === "customers_csv") {
    const file = form.get("file");
    if (!(file instanceof File)) return json({ error: "Upload a valid CSV file." }, 400);
    if (file.size > MAX_BYTES) return json({ error: "File exceeds 50MB limit." }, 400);

    const text = await file.text();
    const logId = await startSyncLog({
      action: "Import",
      what: "Customers",
      source: "Shopify Customers CSV",
      fileName: file.name,
      actor: { id: admin.id, name: admin.name },
      userAgent: request.headers.get("user-agent") ?? "",
    });

    const res = await importShopifyCustomers(text);
    const total = res.created + res.updated + res.failed;
    await finishSyncLog(logId, {
      total,
      ok: res.created,
      skipped: res.updated,
      failed: res.failed,
    });

    return json({ ok: true, result: res });
  }

  // 4. Orders CSV Import
  if (mode === "orders_csv") {
    const file = form.get("file");
    if (!(file instanceof File)) return json({ error: "Upload a valid CSV file." }, 400);
    if (file.size > MAX_BYTES) return json({ error: "File exceeds 50MB limit." }, 400);

    const text = await file.text();
    const logId = await startSyncLog({
      action: "Import",
      what: "Orders",
      source: "Shopify Orders CSV",
      fileName: file.name,
      actor: { id: admin.id, name: admin.name },
      userAgent: request.headers.get("user-agent") ?? "",
    });

    const res = await importShopifyOrders(text);
    const total = res.created + res.skipped + res.failed;
    await finishSyncLog(logId, {
      total,
      ok: res.created,
      skipped: res.skipped,
      failed: res.failed,
    });

    return json({ ok: true, result: res });
  }

  return json({ error: "Unknown mode." }, 400);
}
