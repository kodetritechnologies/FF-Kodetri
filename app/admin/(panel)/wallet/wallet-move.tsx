"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Modal } from "@/components/admin/modal";
import { toast } from "@/lib/confirm";
import { walletCustomersAction, walletMoveAction } from "./actions";

type Found = Awaited<ReturnType<typeof walletCustomersAction>>[number];

/** "Add Transaction": credit or debit one customer's wallet. With `customer`, that customer is fixed. */
export function WalletMove({ customer, symbol, label = "Add Transaction" }: { customer?: { id: string; name: string; balance: number }; symbol: string; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [chosen, setChosen] = useState<{ id: string; name: string; balance: number } | null>(customer ?? null);
  const [type, setType] = useState("credit");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open || customer) return;
    const timer = setTimeout(() => void walletCustomersAction(search).then(setFound), 250);
    return () => clearTimeout(timer);
  }, [search, open, customer]);
  const close = () => {
    setOpen(false);
    setAmount("");
    setNote("");
    if (!customer) setChosen(null);
  };
  const save = async () => {
    if (!chosen) return toast("error", "Choose a customer.");
    setBusy(true);
    const result = await walletMoveAction({ customerId: chosen.id, type, amount: Number(amount), note });
    setBusy(false);
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) {
      close();
      router.refresh();
    }
  };
  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
        <i className="bi bi-plus-lg me-1" aria-hidden="true" />
        {label}
      </button>
      {open ? (
        <Modal
          title={label}
          onClose={close}
          footer={
            <>
              <button type="button" className="btn btn-secondary text-white" onClick={close}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" disabled={busy || !chosen} onClick={() => void save()}>
                {busy ? "Saving…" : "Save"}
              </button>
            </>
          }
        >
          <div className="u-stack">
            {chosen ? (
              <div className="alert alert-light border d-flex justify-content-between align-items-center mb-0 py-2">
                <span>
                  <strong>{chosen.name}</strong>
                  <span className="text-body-secondary ms-2" data-testid="wallet-balance">
                    Balance {symbol}
                    {chosen.balance}
                  </span>
                </span>
                {customer ? null : (
                  <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setChosen(null)}>
                    Change
                  </button>
                )}
              </div>
            ) : (
              <div>
                <label htmlFor="wm-search" className="form-label">
                  Customer
                </label>
                <input id="wm-search" className="form-control" placeholder="Search by name, email or mobile" value={search} onChange={(event) => setSearch(event.target.value)} autoFocus />
                <div className="list-group mt-2" style={{ maxHeight: 220, overflowY: "auto" }}>
                  {found.map((row) => (
                    <button key={row.id} type="button" className="list-group-item list-group-item-action d-flex justify-content-between" data-testid="wallet-customer" onClick={() => setChosen(row)}>
                      <span>
                        {row.name} <span className="small text-body-secondary">{row.contact}</span>
                      </span>
                      <span className="small">
                        {symbol}
                        {row.balance}
                      </span>
                    </button>
                  ))}
                  {found.length === 0 ? <div className="small text-body-secondary">No customers found.</div> : null}
                </div>
              </div>
            )}
            <div className="row g-2">
              <div className="col-6">
                <label htmlFor="wm-type" className="form-label">
                  Type
                </label>
                <select id="wm-type" className="form-select" value={type} onChange={(event) => setType(event.target.value)}>
                  <option value="credit">Credit (add money)</option>
                  <option value="debit">Debit (take money)</option>
                </select>
              </div>
              <div className="col-6">
                <label htmlFor="wm-amount" className="form-label">
                  Amount
                </label>
                <input id="wm-amount" type="number" min={0} step="0.01" className="form-control" value={amount} onChange={(event) => setAmount(event.target.value)} />
              </div>
            </div>
            <div>
              <label htmlFor="wm-note" className="form-label">
                Reason
              </label>
              <input id="wm-note" className="form-control" maxLength={300} placeholder="e.g. Goodwill credit for a late delivery" value={note} onChange={(event) => setNote(event.target.value)} />
              <div className="form-text">The customer sees this in their wallet history.</div>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
