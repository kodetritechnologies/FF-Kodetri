import Link from "next/link";
import type { ShopCard } from "@/lib/store/catalog";
import { Price } from "./money";
import { SIZES, srcSetFor } from "@/lib/media/responsive";

export function ProductCards({ items, symbol, columns = 3 }: { items: ShopCard[]; symbol: string; columns?: 2 | 3 | 4 }) {
  const col = columns === 4 ? "col-6 col-md-4 col-lg-3" : columns === 2 ? "col-6" : "col-6 col-lg-4";
  return (
    <div className="row g-3 g-lg-4">
      {items.map((item) => (
        <div key={item.id} className={col}>
          <article className="card h-100 site-card store-card" data-testid="product-card">
            <Link href={`/product/${item.slug}`} className="site-card-image" tabIndex={-1} aria-hidden="true">
              {item.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
                <img src={item.image} srcSet={srcSetFor(item.image)} sizes={SIZES.card} alt="" loading="lazy" decoding="async" />
              ) : (
                <span className="site-card-placeholder">
                  <i className="bi bi-bag" />
                </span>
              )}
              {!item.inStock ? <span className="store-ribbon bg-secondary">Sold out</span> : item.onSale ? <span className="store-ribbon bg-danger">Sale</span> : item.badges[0] ? <span className="store-ribbon bg-dark">{item.badges[0]}</span> : null}
            </Link>
            <div className="card-body d-flex flex-column">
              {item.brand ? <div className="small text-body-secondary">{item.brand}</div> : null}
              <h2 className="h6 mb-2">
                <Link href={`/product/${item.slug}`} className="stretched-link text-decoration-none text-body">
                  {item.name}
                </Link>
              </h2>
              <div className="mt-auto">
                <Price symbol={symbol} price={item.priceMin} mrp={item.onSale && !item.variable ? item.mrp : undefined} from={item.variable && item.priceMin !== item.priceMax} />
              </div>
            </div>
          </article>
        </div>
      ))}
    </div>
  );
}
