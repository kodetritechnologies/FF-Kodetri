"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { regionsAction } from "@/app/(site)/store-actions";
import { deleteAddressAction, saveAddressAction, type AddressForm } from "../actions";

type Row = AddressForm & { id: string; state: string; country: string };
const BLANK: AddressForm = { name: "", phone: "", line1: "", landmark: "", city: "", pincode: "", country_id: "", state_id: "", type: "both", is_default: false };

function Regions({ parent, value, onChange, label, id }: { parent: string | null | undefined; value: string; onChange: (value: string) => void; label: string; id: string }) {
  const [options, setOptions] = useState<Array<{ id: string; name: string }>>([]);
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

export function AddressBook({ addresses }: { addresses: Row[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<AddressForm | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 1000);
    return () => window.clearTimeout(timer);
  }, [message]);
  const set = (change: Partial<AddressForm>) => setEditing((current) => (current ? { ...current, ...change } : current));
  const input = (name: keyof AddressForm, label: string) => (
    <div>
      <label htmlFor={`ad-${name}`} className="form-label small">
        {label}
      </label>
      <input id={`ad-${name}`} className="form-control" value={String(editing?.[name] ?? "")} onChange={(event) => set({ [name]: event.target.value })} />
    </div>
  );
  return (
    <div className="u-stack">
      {message ? <div className={`alert ${message.ok ? "alert-success" : "alert-danger"} py-2`} role="status">{message.text}</div> : null}
      <div className="row g-3">
        {addresses.map((row) => (
          <div key={row.id} className="col-md-6">
            <div className="card h-100" data-testid="address-card">
              <div className="card-body small">
                <div className="fw-semibold">
                  {row.name} {row.is_default ? <span className="badge bg-primary ms-1">Default</span> : null}
                </div>
                {row.line1}
                {row.landmark ? `, ${row.landmark}` : ""}
                <br />
                {[row.city, row.state, row.pincode].filter(Boolean).join(", ")}
                <br />
                {row.country}
                <br />
                {row.phone}
              </div>
              <div className="card-footer bg-transparent d-flex gap-2">
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setEditing({ ...row })}>
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  onClick={async () => {
                    if (!window.confirm("Delete this address?")) return;
                    const result = await deleteAddressAction(row.id);
                    setMessage({ ok: result.ok, text: result.message });
                    router.refresh();
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {editing ? (
        <div className="card">
          <div className="card-body row g-2">
            <h2 className="h6 col-12">{editing.id ? "Edit address" : "New address"}</h2>
            <div className="col-md-6">{input("name", "Full name")}</div>
            <div className="col-md-6">{input("phone", "Phone")}</div>
            <div className="col-12">{input("line1", "Address")}</div>
            <div className="col-md-6">{input("landmark", "Landmark (optional)")}</div>
            <div className="col-md-6">{input("city", "City")}</div>
            <div className="col-md-4">
              <Regions id="ad-country" label="Country" parent={null} value={editing.country_id} onChange={(value) => set({ country_id: value, state_id: "" })} />
            </div>
            <div className="col-md-4">
              <Regions id="ad-state" label="State" parent={editing.country_id || undefined} value={editing.state_id} onChange={(value) => set({ state_id: value })} />
            </div>
            <div className="col-md-4">{input("pincode", "PIN / ZIP code")}</div>
            <div className="col-12 form-check ms-2">
              <input id="ad-default" type="checkbox" className="form-check-input" checked={editing.is_default} onChange={(event) => set({ is_default: event.target.checked })} />
              <label htmlFor="ad-default" className="form-check-label small">
                Use as my default address
              </label>
            </div>
            <div className="col-12 d-flex gap-2">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const result = await saveAddressAction(editing);
                  setBusy(false);
                  setMessage({ ok: result.ok, text: result.message });
                  if (result.ok) {
                    setEditing(null);
                    router.refresh();
                  }
                }}
              >
                Save Address
              </button>
              <button type="button" className="btn btn-light border" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <button type="button" className="btn btn-outline-primary" onClick={() => setEditing({ ...BLANK })}>
            <i className="bi bi-plus-lg me-1" aria-hidden="true" />
            Add Address
          </button>
        </div>
      )}
    </div>
  );
}
