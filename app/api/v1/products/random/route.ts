import { preflight } from "@/lib/api-v1/handler";
import { card, storeV1 } from "@/lib/api-v1/store";
import { ok } from "@/lib/http/response";
import { randomShopCards } from "@/lib/store/catalog";
import { requestNow } from "@/lib/site/now";

/** GET /api/v1/products/random: a few products picked at random (?category=slug&limit=6). */
export const GET = storeV1(async (request) => {
  const params = new URL(request.url).searchParams;
  const category = (params.get("category") ?? "").toLowerCase().replace(/[^a-z0-9,-]/g, "").slice(0, 200);
  const limit = Math.min(24, Math.max(1, Number(params.get("limit")) || 6));
  const items = await randomShopCards(requestNow(), { category: category || undefined, limit });
  return ok(items.map(card));
});

export const OPTIONS = preflight;
