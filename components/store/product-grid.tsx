import Link from "next/link";
import { listShop, randomShopCards, type ShopQuery } from "@/lib/store/catalog";
import { getSite } from "@/lib/site";
import { ProductCards } from "./product-cards";

export interface ProductGridOptions {
  limit?: number;
  columns?: number;
  /** Category slug(s), "a,b". */
  category?: string;
  flag?: string;
  sort?: string;
  onSale?: boolean;
  showButton?: boolean;
  title?: string;
}

const FLAGS = ["featured", "hot", "trending", "recommended"];
const SORTS = ["newest", "price_asc", "price_desc", "name", "random"];

/** Product cards on a page: [product-grid] shortcode, the visual editor's Products block. Store websites only. */
export async function ProductGrid({ options, now }: { options: ProductGridOptions; now: Date }) {
  const site = await getSite();
  if (site?.type !== "ecommerce") return null;
  const limit = Math.min(24, Math.max(1, Math.trunc(Number(options.limit) || 4)));
  const columns = ([2, 3, 4] as const).find((value) => value === Number(options.columns)) ?? 4;
  const category = String(options.category ?? "").toLowerCase().replace(/[^a-z0-9,-]/g, "").slice(0, 200);
  const flag = FLAGS.includes(String(options.flag)) ? (options.flag as ShopQuery["flag"]) : undefined;
  const sort = SORTS.includes(String(options.sort)) ? String(options.sort) : "newest";
  const items =
    sort === "random"
      ? await randomShopCards(now, { category: category || undefined, limit })
      : (await listShop(now, { category: category || undefined, flag, onSale: options.onSale === true, sort: sort as ShopQuery["sort"], limit })).items;
  if (!items.length) return null;
  const more = new URLSearchParams({ ...(category ? { category: category.split(",")[0] } : {}), ...(flag ? { flag } : {}) }).toString();
  return (
    <section className="my-4" data-testid="product-grid">
      {options.title ? <h2 className="h4 mb-3">{options.title}</h2> : null}
      <ProductCards items={items} symbol={site.currency?.symbol ?? ""} columns={columns} />
      {options.showButton !== false ? (
        <div className="text-center mt-4">
          <Link href={`/shop${more ? `?${more}` : ""}`} className="btn btn-outline-primary">
            View all products
          </Link>
        </div>
      ) : null}
    </section>
  );
}
