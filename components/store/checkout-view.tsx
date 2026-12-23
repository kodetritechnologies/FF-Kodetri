"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { placeOrderAction, quoteAction, regionsAction, verifyRazorpayAction } from "@/app/(site)/store-actions";
import { DONATION_PRESETS, MAX_DONATION } from "@/lib/store/donation-def";
import type { Quote } from "@/lib/store/orders";
import { money } from "./money";

type Option = { id: string; name: string };

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (event: string, handler: (response: unknown) => void) => void };
  }
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Razorpay could not be loaded."));
    document.body.appendChild(script);
  });
}

function RegionSelect({ id, label, parent, value, onChange }: { id: string; label: string; parent: string | null | undefined; value: string; onChange: (value: string) => void }) {
  const [options, setOptions] = useState<Option[]>([]);
  useEffect(() => {
    let live = true;
    if (parent === undefined) return;
    void regionsAction(parent).then((rows) => live && setOptions(rows));
    return () => {
      live = false;
    };
  }, [parent]);
  return (
    <div>
      <label htmlFor={id} className="form-label small">
        {label}
      </label>
      <select id={id} className="form-select" value={value} disabled={parent === undefined} onChange={(event) => onChange(event.target.value)}>
        <option value="">Select {label.toLowerCase()}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export function CheckoutView({
  customer,
  addresses,
  methods,
  online,
  codPrepay,
  symbol,
}: {
  customer: { name: string; phone: string };
  addresses: Array<{ id: string; label: string; countryId: string; stateId: string; isDefault: boolean }>;
  methods: Option[];
  online: Option[];
  codPrepay: number;
  symbol: string;
}) {
  const router = useRouter();
  const [addressId, setAddressId] = useState(addresses.find((row) => row.isDefault)?.id ?? addresses[0]?.id ?? "new");
  const [form, setForm] = useState({ name: customer.name, phone: customer.phone, line1: "", landmark: "", city: "", pincode: "", country_id: "", state_id: "" });
  const [saveAddress, setSaveAddress] = useState(true);
  const [method, setMethod] = useState(methods[0]?.id ?? "");
  const [prepayVia, setPrepayVia] = useState(online[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [totals, setTotals] = useState<Quote | null>(null);
  /** Why the order could not be placed (stays until the next try). */
  const [error, setError] = useState("");
  /** Why the totals could not be worked out (cleared by the next good quote). */
  const [quoteError, setQuoteError] = useState("");
  const [busy, setBusy] = useState(false);
  /** Optional donation (only offered when the store switched donations on). */
  const [donationText, setDonationText] = useState("");
  const donation = Math.min(MAX_DONATION, Math.max(0, Math.round((Number(donationText) || 0) * 100) / 100));

  const saved = addresses.find((row) => row.id === addressId);
  const country = saved ? saved.countryId : form.country_id;
  const state = saved ? saved.stateId : form.state_id;

  const refresh = useCallback(async () => {
    const result = await quoteAction(country, state, donation);
    if (result.ok) {
      setTotals(result.quote);
      setQuoteError("");
    } else setQuoteError(result.message);
  }, [country, state, donation]);
  useEffect(() => {
    // A short wait so typing a donation amount does not ask for a new total on every key.
    const timer = setTimeout(() => void refresh(), 250);
    return () => clearTimeout(timer);
  }, [refresh]);

  const field = (name: keyof typeof form, label: string, props: Record<string, unknown> = {}) => (
    <div>
      <label htmlFor={`co-${name}`} className="form-label small">
        {label}
      </label>
      <input id={`co-${name}`} className="form-control" value={form[name]} onChange={(event) => setForm({ ...form, [name]: event.target.value })} {...props} />
    </div>
  );

  const place = async () => {
    setBusy(true);
    setError("");
    const result = await placeOrderAction({ addressId: saved ? saved.id : "", address: { ...form, email: "" }, saveAddress, notes, method, prepayVia, donation: totals?.donationsEnabled ? donation : 0 });
    if (!result.ok) {
      setBusy(false);
      setError(result.message);
      void refresh();
      return;
    }
    const thanks = `/account/orders/${encodeURIComponent(result.number)}?placed=1`;
    const payment = result.payment;
    if (!payment) return router.push(thanks);
    if (payment.kind === "redirect") {
      window.location.href = payment.url;
      return;
    }
    try {
      await loadRazorpay();
      const popup = new window.Razorpay!({
        key: payment.key,
        order_id: payment.orderId,
        amount: payment.amount,
        currency: payment.currency,
        name: document.title,
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const check = await verifyRazorpayAction(result.orderId, response);
          router.push(check.ok ? `${thanks}&paid=1` : `${thanks}&payment=failed`);
        },
        modal: { ondismiss: () => router.push(`${thanks}&payment=cancelled`) },
      });
      popup.open();
    } catch {
      router.push(`${thanks}&payment=failed`);
    }
  };

  return (
    <div className="row g-4">
      <div className="col-lg-7 u-stack">
        <div className="card">
          <div className="card-body u-stack">
            <h2 className="h5 mb-0">Delivery Address</h2>
            {addresses.length ? (
              <div className="u-stack">
                {addresses.map((row) => (
                  <label key={row.id} className="form-check border rounded p-2 ps-5 mb-0" data-testid="saved-address">
                    <input className="form-check-input" type="radio" name="address" checked={addressId === row.id} onChange={() => setAddressId(row.id)} />
                    <span className="small">{row.label}</span>
                  </label>
                ))}
                <label className="form-check border rounded p-2 ps-5 mb-0">
                  <input className="form-check-input" type="radio" name="address" checked={addressId === "new"} onChange={() => setAddressId("new")} />
                  <span className="small">Use a new address</span>
                </label>
              </div>
            ) : null}
            {addressId === "new" ? (
              <div className="row g-2">
                <div className="col-md-6">{field("name", "Full name", { autoComplete: "name" })}</div>
                <div className="col-md-6">{field("phone", "Phone", { autoComplete: "tel", inputMode: "tel" })}</div>
                <div className="col-12">{field("line1", "Address", { autoComplete: "street-address" })}</div>
                <div className="col-md-6">{field("landmark", "Landmark (optional)")}</div>
                <div className="col-md-6">{field("city", "City", { autoComplete: "address-level2" })}</div>
                <div className="col-md-4">
                  <RegionSelect id="co-country" label="Country" parent={null} value={form.country_id} onChange={(value) => setForm({ ...form, country_id: value, state_id: "" })} />
                </div>
                <div className="col-md-4">
                  <RegionSelect id="co-state" label="State" parent={form.country_id || undefined} value={form.state_id} onChange={(value) => setForm({ ...form, state_id: value })} />
                </div>
                <div className="col-md-4">{field("pincode", "PIN / ZIP code", { autoComplete: "postal-code" })}</div>
                <div className="col-12 form-check ms-2">
                  <input className="form-check-input" type="checkbox" id="co-save" checked={saveAddress} onChange={(event) => setSaveAddress(event.target.checked)} />
                  <label className="form-check-label small" htmlFor="co-save">
                    Save this address for next time
                  </label>
                </div>
              </div>
            ) : null}
          </div>
        </div>
        <div className="card">
          <div className="card-body u-stack">
            <h2 className="h5 mb-0">Payment</h2>
            {methods.length === 0 ? <div className="alert alert-warning mb-0">No payment method is available. Please contact the store.</div> : null}
            {methods.map((option) => (
              <label key={option.id} className="form-check border rounded p-2 ps-5 mb-0" data-testid="pay-method">
                <input className="form-check-input" type="radio" name="method" value={option.id} checked={method === option.id} onChange={() => setMethod(option.id)} />
                <span>{option.name}</span>
              </label>
            ))}
            {method === "cod" && codPrepay > 0 ? (
              <div className="alert alert-info small mb-0">
                Cash on delivery needs an advance of <strong>{money(symbol, codPrepay)}</strong> now; the rest is paid on delivery.
                <select className="form-select form-select-sm mt-2" aria-label="Pay the advance with" value={prepayVia} onChange={(event) => setPrepayVia(event.target.value)}>
                  {online.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div>
              <label htmlFor="co-notes" className="form-label small">
                Order notes (optional)
              </label>
              <textarea id="co-notes" className="form-control" rows={2} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
            </div>
          </div>
        </div>
      </div>
      <div className="col-lg-5">
        <div className="card store-summary">
          <div className="card-body u-stack">
            <h2 className="h5 mb-0">Your Order</h2>
            {totals ? (
              <>
                {totals.notices.map((notice) => (
                  <div key={notice} className="alert alert-warning small mb-0">
                    {notice}
                  </div>
                ))}
                <ul className="list-unstyled small mb-0">
                  {totals.lines.map((line) => (
                    <li key={line.variant} className="d-flex justify-content-between gap-2 py-1 border-bottom" data-testid="checkout-line">
                      <span>
                        {line.quantity} × {line.name}
                        {line.variantName ? ` (${line.variantName})` : ""}
                      </span>
                      <span>{money(symbol, line.total)}</span>
                    </li>
                  ))}
                </ul>
                {totals.donationsEnabled ? (
                  <div className="border rounded p-2" data-testid="checkout-donation">
                    <div className="small fw-semibold mb-1">Add a donation (optional)</div>
                    <div className="d-flex flex-wrap gap-1 align-items-center">
                      {DONATION_PRESETS.map((amount) => (
                        <button key={amount} type="button" className={`btn btn-sm ${donation === amount ? "btn-primary" : "btn-outline-primary"}`} aria-pressed={donation === amount} onClick={() => setDonationText(donation === amount ? "" : String(amount))}>
                          {money(symbol, amount)}
                        </button>
                      ))}
                      <input type="number" min={0} max={MAX_DONATION} step="1" inputMode="decimal" className="form-control form-control-sm" style={{ maxWidth: 120 }} placeholder="Other" aria-label="Donation amount" value={donationText} onChange={(event) => setDonationText(event.target.value)} />
                      {donation > 0 ? (
                        <button type="button" className="btn btn-sm btn-link" onClick={() => setDonationText("")}>
                          Remove
                        </button>
                      ) : null}
                    </div>
                    {Number(donationText) > MAX_DONATION ? <div className="small text-danger mt-1">The donation can be up to {money(symbol, MAX_DONATION)}.</div> : null}
                  </div>
                ) : null}
                <dl className="row small mb-0">
                  <dt className="col-7 fw-normal">Subtotal</dt>
                  <dd className="col-5 text-end mb-1">{money(symbol, totals.subtotal)}</dd>
                  {totals.discount ? (
                    <>
                      <dt className="col-7 fw-normal" data-testid="checkout-discount-codes">Discount {totals.couponLines?.length ? `(${totals.couponLines.map((line) => line.code).join(", ")})` : totals.coupon ? `(${totals.coupon.code})` : ""}</dt>
                      <dd className="col-5 text-end mb-1">−{money(symbol, totals.discount)}</dd>
                    </>
                  ) : null}
                  <dt className="col-7 fw-normal">Shipping</dt>
                  <dd className="col-5 text-end mb-1" data-testid="checkout-shipping">
                    {totals.needsShipping ? (totals.shipping ? money(symbol, totals.shipping) : "Free") : "Not needed"}
                  </dd>
                  <dt className="col-7 fw-normal">{totals.taxName}</dt>
                  <dd className="col-5 text-end mb-1" data-testid="checkout-tax">
                    {money(symbol, totals.tax)}
                  </dd>
                  {totals.donation ? (
                    <>
                      <dt className="col-7 fw-normal">Donation</dt>
                      <dd className="col-5 text-end mb-1" data-testid="checkout-donation-amount">
                        {money(symbol, totals.donation)}
                      </dd>
                    </>
                  ) : null}
                  <dt className="col-7">Total</dt>
                  <dd className="col-5 text-end fw-bold mb-0" data-testid="checkout-total">
                    {money(symbol, totals.total)}
                  </dd>
                </dl>
              </>
            ) : (
              <div className="text-body-secondary small">Working out your total…</div>
            )}
            {error || quoteError ? (
              <div className="alert alert-danger small mb-0" role="alert" data-testid="checkout-error">
                {error || quoteError}
              </div>
            ) : null}
            <button type="button" className="btn btn-primary btn-lg" disabled={busy || !totals || !methods.length} onClick={() => void place()}>
              {busy ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : null}
              {method === "cod" && codPrepay === 0 ? "Place Order" : method === "wallet" ? "Place Order and Pay from Wallet" : "Place Order and Pay"}
            </button>
            <div className="small text-body-secondary">Prices are checked again when you place the order.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
