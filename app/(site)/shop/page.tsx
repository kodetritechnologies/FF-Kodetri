import type { Metadata } from "next";
import Link from "next/link";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { PageTitle } from "@/components/site/page-title";
import { ProductCards } from "@/components/store/product-cards";
import { requestNow } from "@/lib/site/now";
import { pageMetadata } from "@/lib/site/seo";
import { listShop, shopFilters, type ShopQuery } from "@/lib/store/catalog";
import { requireStore } from "@/lib/store/site";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "name", label: "Name" },
];

function readQuery(params: Record<string, string | string[] | undefined>): ShopQuery {
  const number = (value: string) => (value.trim() === "" || Number.isNaN(Number(value)) ? undefined : Math.max(0, Number(value)));
  const sort = one(params.sort);
  const flag = one(params.flag);
  return {
    q: one(params.q).trim().slice(0, 80) || undefined,
    category: one(params.category).slice(0, 100) || undefined,
    brand: one(params.brand).slice(0, 100) || undefined,
    min: number(one(params.min)),
    max: number(one(params.max)),
    sort: (SORT_OPTIONS.some((option) => option.value === sort) ? sort : "newest") as ShopQuery["sort"],
    inStock: one(params.stock) === "1",
    flag: ["featured", "hot", "trending", "recommended"].includes(flag) ? (flag as ShopQuery["flag"]) : undefined,
    page: Math.max(1, Number.parseInt(one(params.page), 10) || 1),
  };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = readQuery(await searchParams);
  return pageMetadata({ title: query.q ? `Search: ${query.q}` : "Shop", path: "/shop", robots: query.q || (query.page ?? 1) > 1 ? "noindex, follow" : undefined });
}

async function ShopContent({ searchParams }: Props) {
  const store = await requireStore();
  const params = await searchParams;
  const query = readQuery(params);
  const now = requestNow();
  const [listing, filters] = await Promise.all([listShop(now, query), shopFilters(now)]);
  const link = (changes: Record<string, string | number | undefined>) => {
    const next = new URLSearchParams();
    const merged = { q: query.q, category: query.category, brand: query.brand, min: query.min, max: query.max, sort: query.sort === "newest" ? undefined : query.sort, stock: query.inStock ? "1" : undefined, flag: query.flag, page: undefined as number | undefined, ...changes };
    for (const [key, value] of Object.entries(merged)) if (value !== undefined && value !== "") next.set(key, String(value));
    const text = next.toString();
    return text ? `/shop?${text}` : "/shop";
  };
  const category = filters.categories.find((item) => item.slug === query.category);
  return (
    <>
      <PageTitle title={category?.name ?? "Shop"} trail={category ? [{ href: "/shop", label: "Shop" }] : []} />
      <div className="container py-4">
        <div className="row g-4">
          <aside className="col-lg-3 store-filters">
            <form action="/shop" className="u-stack" role="search">
              {query.category ? <input type="hidden" name="category" value={query.category} /> : null}
              {query.brand ? <input type="hidden" name="brand" value={query.brand} /> : null}
              <div>
                <label htmlFor="shop-q" className="form-label fw-semibold">
                  Search
                </label>
                <input id="shop-q" name="q" className="form-control" placeholder="Search products" defaultValue={query.q ?? ""} />
              </div>
              <div>
                <div className="form-label fw-semibold">Price</div>
                <div className="d-flex gap-2">
                  <input name="min" type="number" min={0} className="form-control" placeholder={`Min ${filters.price.min}`} aria-label="Minimum price" defaultValue={query.min ?? ""} />
                  <input name="max" type="number" min={0} className="form-control" placeholder={`Max ${filters.price.max}`} aria-label="Maximum price" defaultValue={query.max ?? ""} />
                </div>
              </div>
              <div className="form-check">
                <input className="form-check-input" type="checkbox" id="shop-stock" name="stock" value="1" defaultChecked={query.inStock} />
                <label className="form-check-label" htmlFor="shop-stock">
                  In stock only
                </label>
              </div>
              <div>
                <label htmlFor="shop-sort" className="form-label fw-semibold">
                  Sort by
                </label>
                <select id="shop-sort" name="sort" className="form-select" defaultValue={query.sort}>
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className="btn btn-primary">
                Apply
              </button>
            </form>
            {filters.categories.length ? (
              <div className="mt-4">
                <div className="fw-semibold mb-2">Categories</div>
                <ul className="list-unstyled small">
                  <li>
                    <Link href={link({ category: undefined })} className={!query.category ? "fw-bold" : ""}>
                      All products
                    </Link>
                  </li>
                  {filters.categories.map((item) => (
                    <li key={item.slug}>
                      <Link href={link({ category: item.slug })} className={query.category === item.slug ? "fw-bold" : ""}>
                        {item.name}
                      </Link>{" "}
                      <span className="text-body-secondary">({item.count})</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {filters.brands.length ? (
              <div className="mt-3">
                <div className="fw-semibold mb-2">Brands</div>
                <ul className="list-unstyled small">
                  {filters.brands.map((item) => (
                    <li key={item.slug}>
                      <Link href={link({ brand: query.brand === item.slug ? undefined : item.slug })} className={query.brand === item.slug ? "fw-bold" : ""}>
                        {item.name}
                      </Link>{" "}
                      <span className="text-body-secondary">({item.count})</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </aside>
          <div className="col-lg-9">
            <div className="d-flex justify-content-between align-items-center mb-3 small text-body-secondary">
              <span data-testid="shop-total">{listing.total} product(s)</span>
              {query.q || query.category || query.brand || query.min !== undefined || query.max !== undefined || query.inStock ? <Link href="/shop">Clear filters</Link> : null}
            </div>
            {listing.items.length ? (
              <ProductCards items={listing.items} symbol={store.symbol} />
            ) : (
              <div className="text-center text-body-secondary py-5">
                <i className="bi bi-search fs-1" aria-hidden="true" />
                <p className="mt-2">No products match. Try other filters.</p>
              </div>
            )}
            {listing.pages > 1 ? (
              <nav className="mt-4" aria-label="Pages">
                <ul className="pagination justify-content-center">
                  {Array.from({ length: listing.pages }, (_, index) => index + 1).map((page) => (
                    <li key={page} className={`page-item ${page === listing.page ? "active" : ""}`}>
                      <Link className="page-link" href={link({ page: page > 1 ? page : undefined })}>
                        {page}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}

export default function ShopPage(props: Props) {
  return (
    <BuiltinScope>
      <ShopContent {...props} />
    </BuiltinScope>
  );
}
