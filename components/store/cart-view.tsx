"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { applyCouponAction, setQuantityAction } from "@/app/(site)/store-actions";
import type { CartView as Cart } from "@/lib/store/cart";
import { money } from "./money";

export function CartView({
  cart,
  totals,
  signedIn,
}: {
  cart: Cart;
  totals: { discount: number; coupon: { code: string; label: string } | null; autoCoupons?: Array<{ code: string; label: string; discount: number }>; couponMessage: string; shipping: number; needsShipping: boolean } | null;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [code, setCode] = useState(cart.coupon);
  const symbol = cart.currency.symbol;

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 1000);
    return () => window.clearTimeout(timer);
  }, [message]);

  const run = async (work: () => Promise<{ ok: boolean; message: string }>) => {
    setBusy(true);
    const result = await work();
    setBusy(false);
    setMessage({ ok: result.ok, text: result.message });
    router.refresh();
  };

  if (!cart.lines.length)
    return (
      <div className="text-center py-5">
        <i className="bi bi-bag fs-1 text-body-secondary" aria-hidden="true" />
        <p className="mt-2 mb-3">Your cart is empty.</p>
        {cart.notices.map((notice) => (
          <div key={notice} className="alert alert-warning small">
            {notice}
          </div>
        ))}
        <Link href="/shop" className="btn btn-primary">
          Continue shopping
        </Link>
      </div>
    );

  return (
    <div className="row g-4">
      <div className="col-lg-8">
        {cart.notices.map((notice) => (
          <div key={notice} className="alert alert-warning small" data-testid="cart-notice">
            {notice}
          </div>
        ))}
        {message ? <div className={`alert ${message.ok ? "alert-success" : "alert-danger"} py-2`} role="status" data-testid="cart-message">{message.text}</div> : null}
        <div className="list-group">
          {cart.lines.map((line) => (
            <div key={line.variant} className="list-group-item d-flex gap-3 align-items-center flex-wrap" data-testid="cart-line">
              {line.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- media library image
                <img src={line.image} alt="" className="store-cart-image" />
              ) : (
                <span className="store-cart-image d-inline-flex align-items-center justify-content-center">
                  <i className="bi bi-bag text-body-secondary" />
                </span>
              )}
              <div className="flex-grow-1">
                <Link href={`/product/${line.slug}`} className="fw-semibold text-decoration-none">
                  {line.name}
                </Link>
                {line.variantName ? <div className="small text-body-secondary">{line.variantName}</div> : null}
                <div className="small">
                  {money(symbol, line.unitPrice)}
                  {line.mrp > line.unitPrice ? <s className="text-body-secondary ms-1">{money(symbol, line.mrp)}</s> : null}
                </div>
              </div>
              <div className="input-group input-group-sm" style={{ width: 120 }}>
                <button type="button" className="btn btn-outline-secondary" aria-label={`One less ${line.name}`} disabled={busy} onClick={() => void run(() => setQuantityAction(line.variant, line.quantity - 1))}>
                  −
                </button>
                <span className="form-control text-center" aria-label="Quantity" data-testid="line-quantity">
                  {line.quantity}
                </span>
                <button type="button" className="btn btn-outline-secondary" aria-label={`One more ${line.name}`} disabled={busy || (line.stock !== null && line.quantity >= line.stock)} onClick={() => void run(() => setQuantityAction(line.variant, line.quantity + 1))}>
                  +
                </button>
              </div>
              <div className="fw-semibold text-end" style={{ minWidth: 90 }}>
                {money(symbol, line.total)}
              </div>
              <button type="button" className="btn btn-sm btn-link text-danger" aria-label={`Remove ${line.name}`} disabled={busy} onClick={() => void run(() => setQuantityAction(line.variant, 0))}>
                <i className="bi bi-trash" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        <Link href="/shop" className="btn btn-link px-0 mt-2">
          ← Continue shopping
        </Link>
      </div>
      <div className="col-lg-4">
        <div className="card store-summary">
          <div className="card-body u-stack">
            <h2 className="h5 mb-0">Order Summary</h2>
            <form
              className="input-group"
              onSubmit={(event) => {
                event.preventDefault();
                void run(() => applyCouponAction(code));
              }}
            >
              <input className="form-control" placeholder="Coupon code" aria-label="Coupon code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} />
              <button type="submit" className="btn btn-outline-primary" disabled={busy}>
                Apply
              </button>
            </form>
            {totals?.coupon ? (
              <div className="small text-success d-flex justify-content-between" data-testid="coupon-applied">
                <span>
                  Coupon {totals.coupon.code}: {totals.coupon.label}
                </span>
                <button type="button" className="btn btn-link btn-sm p-0" onClick={() => void run(() => applyCouponAction(""))}>
                  Remove
                </button>
              </div>
            ) : totals?.couponMessage && cart.coupon ? (
              <div className="small text-danger">{totals.couponMessage}</div>
            ) : null}
            {totals?.autoCoupons?.map((offer) => (
              <div key={offer.code} className="small text-success" data-testid="auto-coupon">
                <i className="bi bi-gift me-1" aria-hidden="true" />
                Offer {offer.code}: {offer.label} applied
              </div>
            ))}
            <dl className="row small mb-0">
              <dt className="col-7 fw-normal">Subtotal ({cart.count} items)</dt>
              <dd className="col-5 text-end mb-1" data-testid="cart-subtotal">
                {money(symbol, cart.subtotal)}
              </dd>
              {cart.savings > 0 ? (
                <>
                  <dt className="col-7 fw-normal text-success">You save</dt>
                  <dd className="col-5 text-end text-success mb-1">{money(symbol, cart.savings)}</dd>
                </>
              ) : null}
              {totals?.discount ? (
                <>
                  <dt className="col-7 fw-normal">Coupon discount</dt>
                  <dd className="col-5 text-end mb-1" data-testid="cart-discount">
                    −{money(symbol, totals.discount)}
                  </dd>
                </>
              ) : null}
              <dt className="col-7 fw-normal">Shipping</dt>
              <dd className="col-5 text-end mb-1">{totals?.needsShipping ? (totals.shipping ? money(symbol, totals.shipping) : "Free") : "Not needed"}</dd>
              <dt className="col-7 fw-normal">Tax</dt>
              <dd className="col-5 text-end mb-1 text-body-secondary">At checkout</dd>
            </dl>
            <Link href={signedIn ? "/checkout" : "/account/login?next=/checkout"} className="btn btn-primary btn-lg" data-testid="to-checkout">
              Proceed to Checkout
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
