import { paging, preflight } from "@/lib/api-v1/handler";
import { card, storeV1 } from "@/lib/api-v1/store";
import { ok } from "@/lib/http/response";
import { listShop, type ShopQuery } from "@/lib/store/catalog";
import { requestNow } from "@/lib/site/now";

const SORTS = ["newest", "price_asc", "price_desc", "name"];
const FLAGS = ["featured", "hot", "trending", "recommended"];

/** GET /api/v1/products: the shop, with the same filters as the website. */
export const GET = storeV1(async (request) => {
  const { page, limit, params } = paging(request, 20);
  const number = (name: string) => {
    const value = Number(params.get(name));
    return params.get(name) && Number.isFinite(value) ? value : undefined;
  };
  const query: ShopQuery = {
    q: (params.get("q") ?? "").slice(0, 100) || undefined,
    category: params.get("category") ?? undefined,
    brand: params.get("brand") ?? undefined,
    min: number("min"),
    max: number("max"),
    sort: (SORTS.includes(params.get("sort") ?? "") ? params.get("sort") : "newest") as ShopQuery["sort"],
    inStock: params.get("in_stock") === "1",
    onSale: params.get("on_sale") === "1",
    // attr=Color:Red&attr=Size:M
    attributes: Object.fromEntries(params.getAll("attr").slice(0, 5).map((value) => value.split(":")).filter((pair) => pair.length === 2 && pair[0] && pair[1]).map(([name, value]) => [name.slice(0, 60), value.slice(0, 60)])),
    flag: (FLAGS.includes(params.get("flag") ?? "") ? params.get("flag") : undefined) as ShopQuery["flag"],
    page,
    limit,
  };
  const result = await listShop(requestNow(), query);
  return ok({ items: result.items.map(card), page: result.page, pages: result.pages, total: result.total, limit });
});

export const OPTIONS = preflight;
