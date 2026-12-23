import { origin, preflight, v1 } from "@/lib/api-v1/handler";
import { API_ENDPOINTS } from "@/lib/api-v1/endpoints";
import { ok } from "@/lib/http/response";

/** GET /api/v1: what the API offers. Open, so a developer can find out how to start. */
export const GET = v1(
  async () =>
    ok({
      version: "v1",
      authentication: "Send your API key in the x-api-key header (access_key and Authorization: Bearer also work). Create keys in the admin panel → Website Settings → API Keys.",
      endpoints: API_ENDPOINTS.map((endpoint) => ({ ...endpoint, url: `${origin()}${endpoint.path}` })),
    }),
  { open: true },
);

export const OPTIONS = preflight;
