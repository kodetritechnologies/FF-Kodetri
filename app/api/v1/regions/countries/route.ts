import { preflight, v1 } from "@/lib/api-v1/handler";
import { ok } from "@/lib/http/response";
import { regionChildren } from "@/lib/api-v1/regions";

/** GET /api/v1/regions/countries: active countries. */
export const GET = v1(async () => ok(await regionChildren(null)));

export const OPTIONS = preflight;
