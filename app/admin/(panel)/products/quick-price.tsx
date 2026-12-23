"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/lib/confirm";
import { quickPriceAction } from "./actions";

/** Price cell of a simple product: click to change MRP and sale price in place. */
export function QuickPrice({ productId, price, sale, currency, editable }: { productId: string; price: number; sale: number | null; currency: string; editable: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mrp, setMrp] = useState(String(price));
  const [salePrice, setSalePrice] = useState(sale ? String(sale) : "");
  const [busy, setBusy] = useState(false);
  const money = (value: number) => `${currency}${value.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  const view = (
    <span>
      {sale && sale < price ? (
        <>
          <span className="text-decoration-line-through text-body-secondary me-1">{money(price)}</span>
          <strong>{money(sale)}</strong>
        </>
      ) : (
        <strong>{money(price)}</strong>
      )}
    </span>
  );
  if (!editable) return view;
  if (!open)
    return (
      <button type="button" className="btn btn-link p-0 text-reset text-decoration-none" title="Click to change the price" onClick={() => setOpen(true)} data-testid="quick-price">
        {view} <i className="bi bi-pencil small text-body-secondary" aria-hidden="true" />
      </button>
    );
  return (
    <form
      className="d-flex flex-wrap gap-1 align-items-center"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        const result = await quickPriceAction(productId, mrp, salePrice);
        setBusy(false);
        toast(result.ok ? "success" : "error", result.message);
        if (result.ok) {
          setOpen(false);
          router.refresh();
        }
      }}
    >
      <input type="number" min={0} step="0.01" className="form-control form-control-sm" style={{ width: 80 }} aria-label="MRP" value={mrp} onChange={(event) => setMrp(event.target.value)} />
      <input type="number" min={0} step="0.01" className="form-control form-control-sm" style={{ width: 80 }} aria-label="Sale price" placeholder="Sale" value={salePrice} onChange={(event) => setSalePrice(event.target.value)} />
      <button type="submit" className="btn btn-sm btn-primary" disabled={busy} aria-label="Save price">
        <i className="bi bi-check-lg" aria-hidden="true" />
      </button>
      <button type="button" className="btn btn-sm btn-light border" aria-label="Cancel" onClick={() => setOpen(false)}>
        <i className="bi bi-x-lg" aria-hidden="true" />
      </button>
    </form>
  );
}
