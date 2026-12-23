"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import { fieldKey, hasOptions, MAX_REGISTER_FIELDS, REGISTER_FIELD_TYPES, type RegisterField, type RegisterFieldType } from "@/lib/store/register-form-def";
import { saveRegisterFormAction } from "./actions";

interface Row extends Omit<RegisterField, "options"> {
  /** One option per line while editing. */
  optionsText: string;
  /** The key follows the label until the admin edits the key. */
  keyTouched: boolean;
  uid: number;
}

let nextUid = 1;
const toRow = (field: RegisterField): Row => ({ ...field, optionsText: field.options.join("\n"), keyTouched: true, uid: nextUid++ });
const blankRow = (): Row => ({ label: "", key: "", type: "text", optionsText: "", required: false, placeholder: "", show_on_profile: false, keyTouched: false, uid: nextUid++ });

export function RegisterFormBuilder({ initial, readOnly }: { initial: RegisterField[]; readOnly: boolean }) {
  const [rows, setRows] = useState<Row[]>(() => initial.map(toRow));
  const [saving, setSaving] = useState(false);

  const update = (uid: number, patch: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => {
        if (row.uid !== uid) return row;
        const next = { ...row, ...patch };
        if (patch.label !== undefined && !row.keyTouched) next.key = fieldKey(patch.label);
        if (patch.key !== undefined) next.key = patch.key.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 40);
        return next;
      }),
    );

  const move = (index: number, by: number) =>
    setRows((current) => {
      const target = index + by;
      if (target < 0 || target >= current.length) return current;
      const copy = [...current];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });

  async function remove(row: Row) {
    const answer = await Swal.fire({
      title: "Remove this field?",
      text: `"${row.label || "Untitled"}" will no longer be asked. Answers already given stay on the customers.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, remove",
      cancelButtonText: "No",
      reverseButtons: true,
    });
    if (answer.isConfirmed) setRows((current) => current.filter((item) => item.uid !== row.uid));
  }

  async function save() {
    const keys = rows.map((row) => row.key || fieldKey(row.label));
    const duplicate = keys.find((key, index) => key && keys.indexOf(key) !== index);
    if (duplicate) {
      void Swal.fire({ text: `Two fields use the key "${duplicate}". Each key must be unique.`, icon: "warning" });
      return;
    }
    setSaving(true);
    const payload = rows.map((row) => ({
      label: row.label,
      key: row.key,
      type: row.type,
      options: row.optionsText.split("\n"),
      required: row.required,
      placeholder: row.placeholder,
      show_on_profile: row.show_on_profile,
    }));
    const result = await saveRegisterFormAction(payload).catch(() => ({ ok: false, message: "The server could not be reached. Try again." }));
    setSaving(false);
    if (result.ok) void Swal.fire({ title: "Register form saved!", icon: "success" });
    else void Swal.fire({ text: result.message || "An error occurred.", icon: "error" });
  }

  return (
    <div className="card">
      <div className="card-header card-header-dark d-flex align-items-center justify-content-between">
        <h6 className="mb-0">Customer Register Form</h6>
        <small className="text-white-50">
          {rows.length} / {MAX_REGISTER_FIELDS} fields
        </small>
      </div>
      <div className="card-body">
        <p className="text-body-secondary small">
          Extra questions asked when a customer creates an account, after name, email, mobile and password. Answers are shown on the customer&apos;s page in the admin. Fields marked &quot;Show on profile&quot; can be changed later by the customer.
        </p>
        {rows.length === 0 ? <p className="text-body-secondary">No extra fields yet. The standard sign-up form is used.</p> : null}
        <div className="d-flex flex-column gap-3">
          {rows.map((row, index) => (
            <fieldset key={row.uid} className="border rounded p-3" disabled={readOnly}>
              <div className="d-flex align-items-center justify-content-between mb-2">
                <strong>Field {index + 1}</strong>
                {!readOnly ? (
                  <div className="btn-group btn-group-sm">
                    <button type="button" className="btn btn-outline-secondary" aria-label="Move up" title="Move up" disabled={index === 0} onClick={() => move(index, -1)}>
                      <i className="bi bi-arrow-up" aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-outline-secondary" aria-label="Move down" title="Move down" disabled={index === rows.length - 1} onClick={() => move(index, 1)}>
                      <i className="bi bi-arrow-down" aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-outline-danger" aria-label="Remove field" title="Remove field" onClick={() => void remove(row)}>
                      <i className="bi bi-trash" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </div>
              <div className="row g-2">
                <div className="col-md-4">
                  <label className="form-label small" htmlFor={`rf-label-${row.uid}`}>
                    Label
                  </label>
                  <input id={`rf-label-${row.uid}`} className="form-control" maxLength={100} value={row.label} onChange={(event) => update(row.uid, { label: event.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small" htmlFor={`rf-key-${row.uid}`}>
                    Key
                  </label>
                  <input id={`rf-key-${row.uid}`} className="form-control font-monospace" maxLength={40} value={row.key} onChange={(event) => update(row.uid, { key: event.target.value, keyTouched: true })} />
                  <div className="form-text">a-z, 0-9 and _ only. Used by the API.</div>
                </div>
                <div className="col-md-3">
                  <label className="form-label small" htmlFor={`rf-type-${row.uid}`}>
                    Type
                  </label>
                  <select id={`rf-type-${row.uid}`} className="form-select" value={row.type} onChange={(event) => update(row.uid, { type: event.target.value as RegisterFieldType })}>
                    {REGISTER_FIELD_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-2">
                  <label className="form-label small" htmlFor={`rf-ph-${row.uid}`}>
                    {row.type === "agree" ? "Checkbox text" : "Placeholder"}
                  </label>
                  <input id={`rf-ph-${row.uid}`} className="form-control" maxLength={150} value={row.placeholder} placeholder={row.type === "agree" ? "I agree to…" : ""} onChange={(event) => update(row.uid, { placeholder: event.target.value })} />
                </div>
                {hasOptions(row.type) ? (
                  <div className="col-12">
                    <label className="form-label small" htmlFor={`rf-opt-${row.uid}`}>
                      Options (one per line)
                    </label>
                    <textarea id={`rf-opt-${row.uid}`} className="form-control" rows={3} value={row.optionsText} onChange={(event) => update(row.uid, { optionsText: event.target.value })} />
                  </div>
                ) : null}
                <div className="col-12 d-flex flex-wrap gap-4">
                  <div className="form-check">
                    <input className="form-check-input" type="checkbox" id={`rf-req-${row.uid}`} checked={row.required} onChange={(event) => update(row.uid, { required: event.target.checked })} />
                    <label className="form-check-label" htmlFor={`rf-req-${row.uid}`}>
                      Required
                    </label>
                  </div>
                  <div className="form-check">
                    <input className="form-check-input" type="checkbox" id={`rf-prof-${row.uid}`} checked={row.show_on_profile} onChange={(event) => update(row.uid, { show_on_profile: event.target.checked })} />
                    <label className="form-check-label" htmlFor={`rf-prof-${row.uid}`}>
                      Show on profile (customer can edit later)
                    </label>
                  </div>
                </div>
              </div>
            </fieldset>
          ))}
        </div>
      </div>
      {!readOnly ? (
        <div className="card-footer d-flex gap-2">
          <button type="button" className="btn btn-outline-primary" disabled={rows.length >= MAX_REGISTER_FIELDS} onClick={() => setRows((current) => [...current, blankRow()])}>
            <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Add Field
          </button>
          <button type="button" className="btn btn-primary ms-auto" disabled={saving} onClick={() => void save()}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
