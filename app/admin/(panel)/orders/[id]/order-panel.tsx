"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmDialog, toast } from "@/lib/confirm";
import { changeStatusAction, recordPaymentAction, recordRefundAction, saveOrderNotesAction } from "../actions";

/** Status, payment, refund, tracking and notes of one order. */
export function OrderPanel({
  id,
  canUpdate,
  status,
  nextStatuses,
  due,
  refundable,
  symbol,
  notes: initialNotes,
  tags: initialTags,
  tracking,
  wallet,
}: {
  id: string;
  canUpdate: boolean;
  status: string;
  nextStatuses: Array<{ value: string; label: string }>;
  due: number;
  refundable: number;
  symbol: string;
  notes: string;
  tags: string;
  tracking: { carrier: string; number: string; url: string };
  /** The buyer's wallet balance, or null for a guest order. */
  wallet: number | null;
}) {
  const router = useRouter();
  const [next, setNext] = useState(nextStatuses[0]?.value ?? "");
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [carrier, setCarrier] = useState(tracking.carrier);
  const [number, setNumber] = useState(tracking.number);
  const [url, setUrl] = useState(tracking.url);
  const [amount, setAmount] = useState(due ? String(due) : "");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [refund, setRefund] = useState(refundable ? String(refundable) : "");
  const [refundNote, setRefundNote] = useState("");
  const [restock, setRestock] = useState(true);
  const [toWallet, setToWallet] = useState(false);
  const [notes, setNotes] = useState(initialNotes);
  const [tags, setTags] = useState(initialTags);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<{ ok: boolean; message: string }>) => {
    setBusy(true);
    const result = await work();
    setBusy(false);
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) router.refresh();
  };
  if (!canUpdate) return null;
  return (
    <>
      {nextStatuses.length ? (
        <div className="card">
          <div className="card-header card-header-dark">Update Status</div>
          <div className="card-body u-stack">
            <select className="form-select" aria-label="New status" value={next} onChange={(event) => setNext(event.target.value)}>
              {nextStatuses.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            {next === "shipped" ? (
              <>
                <input className="form-control form-control-sm" placeholder="Carrier (e.g. Delhivery)" aria-label="Carrier" value={carrier} onChange={(event) => setCarrier(event.target.value)} />
                <input className="form-control form-control-sm" placeholder="Tracking number" aria-label="Tracking number" value={number} onChange={(event) => setNumber(event.target.value)} />
                <input className="form-control form-control-sm" placeholder="Tracking link (https://…)" aria-label="Tracking link" value={url} onChange={(event) => setUrl(event.target.value)} />
              </>
            ) : null}
            <input className="form-control form-control-sm" placeholder="Note (optional)" aria-label="Status note" value={note} onChange={(event) => setNote(event.target.value)} />
            <div className="form-check">
              <input id="op-notify" className="form-check-input" type="checkbox" checked={notify} onChange={(event) => setNotify(event.target.checked)} />
              <label htmlFor="op-notify" className="form-check-label small">
                Tell the customer (email, and WhatsApp when switched on)
              </label>
            </div>
            <button
              type="button"
              className={`btn ${next === "cancelled" || next === "refunded" ? "btn-danger" : "btn-primary"}`}
              disabled={busy || !next}
              onClick={async () => {
                if ((next === "cancelled" || next === "refunded") && !(await confirmDialog({ title: `Mark the order ${next}?`, text: "Its stock goes back to the warehouses and a used coupon is released.", confirmText: "Yes", danger: true }))) return;
                await run(() => changeStatusAction(id, { status: next, note, notify, carrier, tracking: number, trackingUrl: url }));
                setNote("");
              }}
            >
              Update Status
            </button>
          </div>
        </div>
      ) : (
        <div className="alert alert-secondary small mb-0">This order is {status}: no further status.</div>
      )}
      {due > 0 && !["cancelled", "refunded"].includes(status) ? (
        <div className="card">
          <div className="card-header card-header-dark">Record Payment</div>
          <div className="card-body u-stack">
            <div className="small text-body-secondary">
              Still due: {symbol}
              {due}
            </div>
            <input type="number" min={0} step="0.01" className="form-control form-control-sm" aria-label="Amount received" value={amount} onChange={(event) => setAmount(event.target.value)} />
            <select className="form-select form-select-sm" aria-label="Received by" value={method} onChange={(event) => setMethod(event.target.value)}>
              <option value="cash">Cash</option>
              <option value="bank transfer">Bank transfer</option>
              <option value="upi">UPI</option>
              <option value="card">Card (in store)</option>
              {wallet !== null ? (
                <option value="wallet" disabled={wallet <= 0}>
                  Customer wallet (balance {symbol}
                  {wallet})
                </option>
              ) : null}
            </select>
            <input className="form-control form-control-sm" placeholder="Reference (optional)" aria-label="Payment reference" value={reference} onChange={(event) => setReference(event.target.value)} />
            <button type="button" className="btn btn-success" disabled={busy} onClick={() => void run(() => recordPaymentAction(id, { amount: Number(amount), method, reference }))}>
              Record Payment
            </button>
          </div>
        </div>
      ) : null}
      {refundable > 0 ? (
        <div className="card">
          <div className="card-header card-header-dark">Record Refund</div>
          <div className="card-body u-stack">
            <div className="small text-body-secondary">Refund the money at the gateway or in cash first, then record it here.</div>
            <input type="number" min={0} step="0.01" className="form-control form-control-sm" aria-label="Refund amount" value={refund} onChange={(event) => setRefund(event.target.value)} />
            <input className="form-control form-control-sm" placeholder="Reason (optional)" aria-label="Refund reason" value={refundNote} onChange={(event) => setRefundNote(event.target.value)} />
            {wallet !== null ? (
              <div className="form-check">
                <input id="op-to-wallet" className="form-check-input" type="checkbox" checked={toWallet} onChange={(event) => setToWallet(event.target.checked)} />
                <label htmlFor="op-to-wallet" className="form-check-label small">
                  Refund to the customer&apos;s wallet
                </label>
              </div>
            ) : null}
            <div className="form-check">
              <input id="op-restock" className="form-check-input" type="checkbox" checked={restock} onChange={(event) => setRestock(event.target.checked)} />
              <label htmlFor="op-restock" className="form-check-label small">
                Put the stock back
              </label>
            </div>
            <button
              type="button"
              className="btn btn-outline-danger"
              disabled={busy}
              onClick={async () => {
                if (!(await confirmDialog({ title: `Record a refund of ${symbol}${refund}${toWallet ? " to the wallet" : ""}?`, confirmText: "Yes, record it", danger: true }))) return;
                await run(() => recordRefundAction(id, { amount: Number(refund), note: refundNote, restock, toWallet }));
              }}
            >
              Record Refund
            </button>
          </div>
        </div>
      ) : null}
      <div className="card">
        <div className="card-header card-header-dark">Notes &amp; Tags</div>
        <div className="card-body u-stack">
          <textarea className="form-control form-control-sm" rows={3} placeholder="Notes for the team (the customer does not see them)" aria-label="Admin notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
          <input className="form-control form-control-sm" placeholder="Tags, separated by commas" aria-label="Tags" value={tags} onChange={(event) => setTags(event.target.value)} />
          <button type="button" className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => void run(() => saveOrderNotesAction(id, { notes, tags }))}>
            Save Notes
          </button>
        </div>
      </div>
    </>
  );
}
