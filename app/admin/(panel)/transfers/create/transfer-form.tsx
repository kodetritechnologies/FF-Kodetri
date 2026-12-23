"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "@/lib/confirm";
import { createTransferAction, sourceStockAction } from "../actions";

type Option = { id: string; label: string; sku: string; available: number };

export function TransferForm({ warehouses }: { warehouses: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [from, setFrom] = useState(warehouses[0]?.id ?? "");
  const [to, setTo] = useState(warehouses[1]?.id ?? "");
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<Option[]>([]);
  const [items, setItems] = useState<Array<Option & { quantity: string }>>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!from) return;
    const timer = setTimeout(() => void sourceStockAction(from, query).then(setOptions), 250);
    return () => clearTimeout(timer);
  }, [from, query]);

  if (warehouses.length < 2)
    return (
      <div className="alert alert-info">
        A transfer needs two warehouses. <Link href="/admin/warehouses/create">Add a warehouse</Link> first.
      </div>
    );

  return (
    <div className="row g-3">
      <div className="col-lg-8">
        <div className="card">
          <div className="card-header card-header-dark">Items</div>
          <div className="card-body u-stack">
            <input className="form-control" placeholder="Search products in the source warehouse" aria-label="Search products" value={query} onChange={(event) => setQuery(event.target.value)} />
            <div className="list-group" style={{ maxHeight: 220, overflowY: "auto" }}>
              {options
                .filter((option) => !items.some((item) => item.id === option.id))
                .map((option) => (
                  <button key={option.id} type="button" className="list-group-item list-group-item-action d-flex justify-content-between small" onClick={() => setItems((list) => [...list, { ...option, quantity: "1" }])} data-testid="transfer-option">
                    <span>
                      {option.label} {option.sku ? <code className="ms-1">{option.sku}</code> : null}
                    </span>
                    <span className="text-body-secondary">{option.available} available</span>
                  </button>
                ))}
              {options.length === 0 ? <div className="small text-body-secondary p-2">No stock in the source warehouse matches.</div> : null}
            </div>
            <table className="table table-sm align-middle mb-0">
              <thead>
                <tr>
                  <th>Product</th>
                  <th style={{ width: 130 }}>Quantity</th>
                  <th style={{ width: 40 }} />
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="text-center text-body-secondary small py-3">
                      Pick products above.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id} data-testid="transfer-item">
                      <td>
                        {item.label}
                        <div className="small text-body-secondary">{item.available} available</div>
                      </td>
                      <td>
                        <input type="number" min={1} max={item.available} className={`form-control form-control-sm ${Number(item.quantity) > item.available ? "is-invalid" : ""}`} aria-label={`Quantity of ${item.label}`} value={item.quantity} onChange={(event) => setItems((list) => list.map((row) => (row.id === item.id ? { ...row, quantity: event.target.value } : row)))} />
                      </td>
                      <td>
                        <button type="button" className="btn btn-sm btn-ghost-danger" aria-label={`Remove ${item.label}`} onClick={() => setItems((list) => list.filter((row) => row.id !== item.id))}>
                          <i className="bi bi-x-lg" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="col-lg-4">
        <div className="card">
          <div className="card-header card-header-dark">Transfer</div>
          <div className="card-body u-stack">
            <div>
              <label htmlFor="from" className="form-label small fw-semibold">
                SOURCE WAREHOUSE
              </label>
              <select
                id="from"
                className="form-select"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setItems([]);
                }}
              >
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="to" className="form-label small fw-semibold">
                DESTINATION WAREHOUSE
              </label>
              <select id="to" className={`form-select ${from === to ? "is-invalid" : ""}`} value={to} onChange={(event) => setTo(event.target.value)}>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name}
                  </option>
                ))}
              </select>
              {from === to ? <div className="invalid-feedback">Source and destination warehouses cannot be the same</div> : null}
            </div>
            <div>
              <label htmlFor="note" className="form-label small fw-semibold">
                Reason / Reference Note
              </label>
              <textarea id="note" className="form-control" rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || items.length === 0}
              onClick={async () => {
                setBusy(true);
                const result = await createTransferAction({ from, to, note, items: items.map((item) => ({ variant: item.id, quantity: Number(item.quantity) })) });
                setBusy(false);
                toast(result.ok ? "success" : "error", result.message);
                if (result.ok && result.id) router.push(`/admin/transfers/${result.id}`);
              }}
            >
              Create Transfer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
