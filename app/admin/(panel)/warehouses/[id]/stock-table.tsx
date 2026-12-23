"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Modal } from "@/components/admin/modal";
import { toast } from "@/lib/confirm";
import { adjustStockAction, assignVariantsAction, unassignedVariantsAction } from "../actions";

interface Item {
  variant: string;
  productId: string;
  product: string;
  variantName: string;
  sku: string;
  quantity: number;
  trashed: boolean;
}

const REASONS = [
  { value: "adjustment", label: "Manual Adjustment" },
  { value: "restock", label: "Restock / Procurement" },
  { value: "return", label: "Customer Return" },
];

export function StockTable({ warehouse, items, total, canUpdate }: { warehouse: string; items: Item[]; total: number; canUpdate: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState("");
  const [adjusting, setAdjusting] = useState<Item | null>(null);
  const [change, setChange] = useState("");
  const [reason, setReason] = useState("adjustment");
  const [note, setNote] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Array<{ id: string; label: string; sku: string }>>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!assigning) return;
    const timer = setTimeout(() => void unassignedVariantsAction(warehouse, query).then(setFound), 250);
    return () => clearTimeout(timer);
  }, [assigning, query, warehouse]);

  const shown = items.filter((item) => !filter || `${item.product} ${item.variantName} ${item.sku}`.toLowerCase().includes(filter.toLowerCase()));
  const next = adjusting ? adjusting.quantity + (Number(change) || 0) : 0;

  return (
    <div className="card">
      <div className="card-header bg-white d-flex flex-wrap align-items-center justify-content-between gap-2">
        <span className="fw-semibold">
          Stock Inventory <span className="badge bg-secondary">{total.toLocaleString()} units</span>
        </span>
        <div className="d-flex gap-2">
          <input className="form-control form-control-sm" style={{ maxWidth: 220 }} placeholder="Search name or SKU" aria-label="Search stock" value={filter} onChange={(event) => setFilter(event.target.value)} />
          {canUpdate ? (
            <button type="button" className="btn btn-sm btn-primary text-nowrap" onClick={() => setAssigning(true)}>
              <i className="bi bi-plus-lg me-1" aria-hidden="true" />
              Assign Products
            </button>
          ) : null}
        </div>
      </div>
      <div className="table-responsive">
        <table className="table align-middle mb-0">
          <thead>
            <tr>
              <th>Product</th>
              <th>SKU</th>
              <th>Stock Level</th>
              <th className="text-end">Action</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={4} className="text-center text-body-secondary py-4">
                  No products in this warehouse yet.
                </td>
              </tr>
            ) : (
              shown.map((item) => (
                <tr key={item.variant} data-testid="stock-row">
                  <td>
                    <Link href={`/admin/products/${item.productId}/edit`} className="fw-semibold">
                      {item.product}
                    </Link>
                    {item.variantName ? <span className="text-body-secondary"> — {item.variantName}</span> : null}
                    {item.trashed ? <span className="badge bg-secondary ms-1">In trash</span> : null}
                  </td>
                  <td>{item.sku || "—"}</td>
                  <td>
                    <span className={`badge ${item.quantity > 0 ? "bg-success-subtle text-success" : "bg-danger-subtle text-danger"}`}>{item.quantity}</span>
                  </td>
                  <td className="text-end">
                    {canUpdate ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => {
                          setAdjusting(item);
                          setChange("");
                          setNote("");
                          setReason("adjustment");
                        }}
                      >
                        Adjust
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {adjusting ? (
        <Modal
          title="Adjust Stock Level"
          onClose={() => setAdjusting(null)}
          footer={
            <>
              <button type="button" className="btn btn-light border" onClick={() => setAdjusting(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !Number(change) || next < 0}
                onClick={async () => {
                  setBusy(true);
                  const result = await adjustStockAction({ warehouse, variant: adjusting.variant, change: Number(change), action: reason, note });
                  setBusy(false);
                  toast(result.ok ? "success" : "error", result.message);
                  if (result.ok) {
                    setAdjusting(null);
                    router.refresh();
                  }
                }}
              >
                Save
              </button>
            </>
          }
        >
          <div className="fw-semibold">
            {adjusting.product}
            {adjusting.variantName ? ` — ${adjusting.variantName}` : ""}
          </div>
          <div className="small">Current Stock: {adjusting.quantity}</div>
          <div>
            <label htmlFor="adjust-change" className="form-label small">
              Adjustment (+/-)
            </label>
            <input id="adjust-change" type="number" step={1} className={`form-control ${next < 0 ? "is-invalid" : ""}`} placeholder="e.g. 10 or -3" value={change} onChange={(event) => setChange(event.target.value)} />
            <div className={next < 0 ? "invalid-feedback" : "form-text"}>{next < 0 ? "Stock cannot go below 0." : `New stock: ${next}`}</div>
          </div>
          <div>
            <label htmlFor="adjust-reason" className="form-label small">
              Action Type
            </label>
            <select id="adjust-reason" className="form-select" value={reason} onChange={(event) => setReason(event.target.value)}>
              {REASONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="adjust-note" className="form-label small">
              Reason / Note
            </label>
            <input id="adjust-note" className="form-control" maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
          </div>
        </Modal>
      ) : null}

      {assigning ? (
        <Modal
          title="Assign Products to Warehouse"
          onClose={() => setAssigning(false)}
          footer={
            <>
              <button type="button" className="btn btn-light border" onClick={() => setAssigning(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || picked.length === 0}
                onClick={async () => {
                  setBusy(true);
                  const result = await assignVariantsAction(warehouse, picked);
                  setBusy(false);
                  toast(result.ok ? "success" : "error", result.message);
                  if (result.ok) {
                    setAssigning(false);
                    setPicked([]);
                    router.refresh();
                  }
                }}
              >
                Assign Selected ({picked.length})
              </button>
            </>
          }
        >
          <input className="form-control" autoFocus placeholder="Search by name or SKU" aria-label="Search products" value={query} onChange={(event) => setQuery(event.target.value)} />
          <div className="list-group" style={{ maxHeight: 300, overflowY: "auto" }}>
            {found.length === 0 ? <div className="small text-body-secondary p-2">No products to add (only products with stock tracking can be assigned).</div> : null}
            {found.map((item) => (
              <label key={item.id} className="list-group-item d-flex gap-2 align-items-center small" data-testid="assign-option">
                <input type="checkbox" className="form-check-input m-0" checked={picked.includes(item.id)} onChange={(event) => setPicked((list) => (event.target.checked ? [...list, item.id] : list.filter((id) => id !== item.id)))} />
                <span className="flex-grow-1">{item.label}</span>
                {item.sku ? <code>{item.sku}</code> : null}
              </label>
            ))}
          </div>
          <div className="small text-body-secondary">Assigned products start with 0 here; use Adjust to add stock.</div>
        </Modal>
      ) : null}
    </div>
  );
}
