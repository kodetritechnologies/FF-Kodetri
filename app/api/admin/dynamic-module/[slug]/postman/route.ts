import { getCurrentAdmin } from "@/lib/auth/current";
import { getModuleBySlug } from "@/lib/modules/load";
import { getSiteUrl } from "@/lib/site";
import { can } from "@/lib/permissions";

/** "API": a Postman collection with the module's endpoints and an example body. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const def = await getModuleBySlug((await params).slug);
  if (!def || !def.enableApi) return new Response("Module not found", { status: 404 });
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, def.permission, "view")) return new Response("Not allowed", { status: 403 });

  const example: Record<string, unknown> = {};
  for (const field of def.fields) {
    if (field.type === "switch") example[field.name] = false;
    else if (field.type === "checkbox" || field.type === "category" || field.type === "region" || field.multiple || field.attachment_type === "images" || field.attachment_type === "documents")
      example[field.name] = [];
    else if (field.type === "input" && field.input_type === "number") example[field.name] = 0;
    else example[field.name] = field.options?.[0]?.key ?? "";
  }
  if (def.statusColumn) example.status = "active";

  const base = await getSiteUrl();
  const path = ["api", "module", def.slug];
  const json = { key: "Content-Type", value: "application/json" };
  const key = { key: "x-api-key", value: "{{api_key}}" };
  const url = (extra: string[] = [], query: Array<{ key: string; value: string }> = []) => ({
    raw: `{{base_url}}/${[...path, ...extra].join("/")}${query.length ? `?${query.map((item) => `${item.key}=${item.value}`).join("&")}` : ""}`,
    host: ["{{base_url}}"],
    path: [...path, ...extra],
    ...(query.length ? { query } : {}),
  });
  const body = { mode: "raw", raw: JSON.stringify(example, null, 2), options: { raw: { language: "json" } } };
  const collection = {
    info: {
      name: `${def.name} API`,
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    variable: [
      { key: "base_url", value: base },
      { key: "api_key", value: "" },
      { key: "id", value: "" },
    ],
    item: [
      { name: `List ${def.name}`, request: { method: "GET", header: [], url: url([], [{ key: "page", value: "1" }, { key: "limit", value: "20" }]) } },
      { name: `Get ${def.name}`, request: { method: "GET", header: [], url: url(["{{id}}"]) } },
      { name: `Create ${def.name}`, request: { method: "POST", header: [json, key], body, url: url() } },
      { name: `Update ${def.name}`, request: { method: "PUT", header: [json, key], body, url: url(["{{id}}"]) } },
      { name: `Delete ${def.name}`, request: { method: "DELETE", header: [key], url: url(["{{id}}"]) } },
    ],
  };
  return new Response(JSON.stringify(collection, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${def.slug}.postman_collection.json"`,
      "Cache-Control": "no-store",
    },
  });
}
