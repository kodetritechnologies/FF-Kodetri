"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { addToCartAction, toggleWishlistAction } from "@/app/(site)/store-actions";
import type { ShopVariant } from "@/lib/store/catalog";
import { Price } from "./money";
import { SIZES, srcSetFor } from "@/lib/media/responsive";

interface BuyProduct {
  id: string;
  name: string;
  brand: string;
  brandSlug: string;
  images: string[];
  attributes: Array<{ name: string; values: string[] }>;
  variants: ShopVariant[];
  variable: boolean;
  isDigital: boolean;
  shortDescription: string;
}

/** Gallery, option picker, quantity, Add to Cart and wishlist. */
export function ProductBuy({ product, symbol, signedIn, saved: initiallySaved, initialChoice }: { product: BuyProduct; symbol: string; signedIn: boolean; saved: boolean; initialChoice?: Record<string, string> }) {
  const router = useRouter();
  const [choice, setChoice] = useState<Record<string, string>>(initialChoice ?? {});
  const [image, setImage] = useState(product.images[0] ?? null);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState(initiallySaved);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 1000);
    return () => window.clearTimeout(timer);
  }, [message]);

  const variant = useMemo(() => {
    if (!product.variable) return product.variants[0] ?? null;
    if (product.attributes.some((attribute) => !choice[attribute.name])) return null;
    return product.variants.find((item) => product.attributes.every((attribute) => item.options[attribute.name] === choice[attribute.name])) ?? null;
  }, [choice, product]);
  // A value is only offered when some variant with the choices so far has it.
  const possible = (name: string, value: string) => product.variants.some((item) => item.options[name] === value && Object.entries(choice).every(([key, picked]) => key === name || item.options[key] === picked));
  const prices = product.variants.map((item) => item.price);
  const soldOut = variant ? variant.stock !== null && variant.stock <= 0 : product.variants.every((item) => item.stock !== null && item.stock <= 0);
  const left = variant?.stock ?? null;
  const shown = variant?.image ?? image;

  return (
    <div className="row g-4">
      <div className="col-md-6">
        <div className="store-gallery-main">
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element -- media library image
            <img src={shown} srcSet={srcSetFor(shown)} sizes={SIZES.half} alt={product.name} fetchPriority="high" />
          ) : (
            <i className="bi bi-bag fs-1 text-body-secondary" />
          )}
        </div>
        {product.images.length > 1 ? (
          <div className="store-thumbs d-flex flex-wrap gap-2 mt-2">
            {product.images.map((url) => (
              <button key={url} type="button" className={url === shown ? "active" : ""} aria-label="Show this picture" onClick={() => setImage(url)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- media library image */}
                <img src={url} srcSet={srcSetFor(url, [320])} sizes={SIZES.thumb} alt="" loading="lazy" decoding="async" />
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="col-md-6">
        {product.brand ? (
          <Link href={`/shop?brand=${product.brandSlug}`} className="small text-body-secondary text-decoration-none">
            {product.brand}
          </Link>
        ) : null}
        <h1 className="h3 mb-2">{product.name}</h1>
        <div className="fs-5 mb-3" data-testid="buy-price">
          {variant ? <Price symbol={symbol} price={variant.price} mrp={variant.mrp} /> : <Price symbol={symbol} price={Math.min(...prices)} from={Math.min(...prices) !== Math.max(...prices)} />}
        </div>
        <div className="site-prose mb-3" dangerouslySetInnerHTML={{ __html: product.shortDescription }} />
        {product.variable
          ? product.attributes.map((attribute) => (
              <div key={attribute.name} className="mb-3">
                <div className="fw-semibold small mb-1">
                  {attribute.name}: <span className="fw-normal">{choice[attribute.name] ?? "choose"}</span>
                </div>
                <div className="d-flex flex-wrap gap-2">
                  {attribute.values.map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={`btn btn-sm btn-outline-dark store-option ${choice[attribute.name] === value ? "active" : ""}`}
                      disabled={!possible(attribute.name, value)}
                      aria-pressed={choice[attribute.name] === value}
                      onClick={() => {
                        setChoice((current) => ({ ...current, [attribute.name]: value }));
                        setMessage(null);
                      }}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            ))
          : null}
        <div className="mb-3 small" data-testid="stock-note">
          {product.variable && !variant ? (
            <span className="text-body-secondary">Choose {product.attributes.map((attribute) => attribute.name.toLowerCase()).join(" and ")} to see availability.</span>
          ) : soldOut ? (
            <span className="text-danger fw-semibold">Out of stock</span>
          ) : left !== null && left <= 5 ? (
            <span className="text-warning-emphasis fw-semibold">Only {left} left</span>
          ) : (
            <span className="text-success fw-semibold">In stock{product.isDigital ? " · instant download" : ""}</span>
          )}
        </div>
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <div className="input-group" style={{ width: 130 }}>
            <button type="button" className="btn btn-outline-secondary" aria-label="One less" onClick={() => setQuantity((value) => Math.max(1, value - 1))}>
              −
            </button>
            <input className="form-control text-center" aria-label="Quantity" inputMode="numeric" value={quantity} onChange={(event) => setQuantity(Math.max(1, Math.min(999, Number.parseInt(event.target.value, 10) || 1)))} />
            <button type="button" className="btn btn-outline-secondary" aria-label="One more" onClick={() => setQuantity((value) => Math.min(999, value + 1))}>
              +
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={busy || soldOut || !variant}
            onClick={async () => {
              if (!variant) return;
              setBusy(true);
              const result = await addToCartAction(variant.id, quantity);
              setBusy(false);
              setMessage({ ok: result.ok, text: result.message });
              if (result.ok) router.refresh();
            }}
          >
            <i className="bi bi-bag-plus me-1" aria-hidden="true" />
            Add to Cart
          </button>
          <button
            type="button"
            className={`btn btn-lg ${saved ? "btn-danger" : "btn-outline-danger"}`}
            title={saved ? "Remove from wishlist" : "Save to wishlist"}
            aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
            onClick={async () => {
              if (!signedIn) {
                if (typeof window.openSiteAuthModal === "function") {
                  window.openSiteAuthModal({
                    tab: "login",
                    banner: "Sign in or create an account to save products to your wishlist.",
                  });
                } else {
                  router.push(`/account/login?next=${encodeURIComponent(window.location.pathname)}`);
                }
                return;
              }
              const result = await toggleWishlistAction(product.id);
              if (result.ok) setSaved(!!result.saved);
              setMessage({ ok: result.ok, text: result.message });
            }}
          >
            <i className={`bi ${saved ? "bi-heart-fill" : "bi-heart"}`} aria-hidden="true" />
          </button>
        </div>
        {message ? (
          <div className={`alert ${message.ok ? "alert-success" : "alert-danger"} mt-3 py-2 d-flex justify-content-between align-items-center`} role="status" data-testid="buy-message">
            <span>{message.text}</span>
            {message.ok && message.text.startsWith("Added") ? (
              <Link href="/cart" className="btn btn-sm btn-success">
                View cart
              </Link>
            ) : null}
          </div>
        ) : null}
        {variant?.sku ? <div className="small text-body-secondary mt-3">SKU: {variant.sku}</div> : null}
      </div>
    </div>
  );
}
