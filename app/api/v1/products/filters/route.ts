import { preflight } from "@/lib/api-v1/handler";
import { storeV1 } from "@/lib/api-v1/store";
import { ok } from "@/lib/http/response";
import { shopFilters } from "@/lib/store/catalog";
import { requestNow } from "@/lib/site/now";

/** GET /api/v1/products/filters: categories, brands and the price range of the shop, with counts. */
export const GET = storeV1(async () => ok(await shopFilters(requestNow())));

export const OPTIONS = preflight;
