import { API_ENDPOINTS } from "@/lib/api-v1/endpoints";
import { getCurrentAdmin } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { getSite, getSiteUrl } from "@/lib/site";

/** "Download Postman Collection": every /api/v1 address, with {{base_url}} and {{api_key}} to fill in. */
export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "ApiKey", "view")) return new Response("Not allowed", { status: 403 });
  const [site, baseUrl] = await Promise.all([getSite(), getSiteUrl()]);
  const examples: Record<string, string> = { ":slug": "home", ":location": "header-menu", ":id": "REGION_ID" };
  const item = API_ENDPOINTS.map((endpoint) => {
    const segments = endpoint.path.split("/").filter(Boolean).map((part) => (part.startsWith(":") ? `{{${part.slice(1)}}}` : part));
    const query = (endpoint.query ?? "").split("&").filter(Boolean).map((pair) => {
      const [key, value = ""] = pair.split("=");
      return { key, value, disabled: value === "" };
    });
    return {
      name: endpoint.title,
      request: {
        method: endpoint.method,
        header: [
          { key: "x-api-key", value: "{{api_key}}" },
          { key: "Accept", value: "application/json" },
          ...(endpoint.body ? [{ key: "Content-Type", value: "application/json" }] : []),
        ],
        url: {
          raw: `{{base_url}}/${segments.join("/")}${query.length ? `?${query.map((entry) => `${entry.key}=${entry.value}`).join("&")}` : ""}`,
          host: ["{{base_url}}"],
          path: segments,
          ...(query.length ? { query } : {}),
        },
        ...(endpoint.body ? { body: { mode: "raw", raw: JSON.stringify(endpoint.body, null, 2), options: { raw: { language: "json" } } } } : {}),
      },
    };
  });
  const collection = {
    info: { name: `${site?.name || "Website"} API v1`, schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
    variable: [
      { key: "base_url", value: baseUrl },
      { key: "api_key", value: "" },
      ...Object.entries(examples).map(([key, value]) => ({ key: key.slice(1), value })),
    ],
    item,
  };
  return new Response(JSON.stringify(collection, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="api-v1.postman_collection.json"' },
  });
}
