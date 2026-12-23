"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import { regenerateApiKeyAction } from "@/app/admin/(panel)/modules/actions";
import { CONFIRM_COLOUR, confirmDialog, toast } from "@/lib/confirm";

/** The module's API: its addresses and the key for writing. */
export function ApiKeyCard({ id, slug, hint }: { id: string; slug: string; hint: string }) {
  const [saved, setSaved] = useState(hint);
  const [shown, setShown] = useState("");

  async function regenerate() {
    if (saved && !(await confirmDialog({ title: "Create a new key?", text: "The current key stops working at once.", confirmText: "Yes, create it" }))) return;
    const result = await regenerateApiKeyAction(id);
    if (!result.ok || !result.key) {
      await Swal.fire({ icon: "error", title: "Failed", text: result.message, confirmButtonColor: CONFIRM_COLOUR });
      return;
    }
    setShown(result.key);
    setSaved(result.key.slice(-4));
  }

  const base = `/api/module/${slug}`;
  const rows: Array<[string, string, string]> = [
    ["GET", base, "List active records. ?page=, ?limit= (up to 100), ?q= to search"],
    ["GET", `${base}/{id or slug}`, "One record"],
    ["POST", base, "Create a record (JSON body with the field names). Needs the key"],
    ["PUT", `${base}/{id}`, "Change a record (only the fields sent). Needs the key"],
    ["DELETE", `${base}/{id}`, "Delete a record (to the Trash when Soft Delete is on). Needs the key"],
  ];

  return (
    <div className="card mb-4">
      <div className="card-header bg-white fw-semibold">API</div>
      <div className="card-body">
        <div className="table-responsive">
          <table className="table table-sm align-middle">
            <tbody>
              {rows.map(([method, path, text]) => (
                <tr key={method + path}>
                  <td style={{ width: 80 }}>
                    <span className={`badge ${method === "GET" ? "bg-success" : method === "DELETE" ? "bg-danger" : "bg-primary"}`}>{method}</span>
                  </td>
                  <td>
                    <code>{path}</code>
                  </td>
                  <td className="small text-body-secondary">{text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small mb-2">
          Send the key in the header <code>x-api-key</code>. Reading works without a key.
        </p>
        {shown ? (
          <div className="alert alert-warning">
            <div className="fw-semibold mb-1">Copy this key now. It will not be shown again.</div>
            <div className="input-group">
              <input className="form-control font-monospace" value={shown} readOnly aria-label="New API key" />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  void navigator.clipboard.writeText(shown);
                  toast("success", "Key copied");
                }}
              >
                <i className="bi bi-clipboard me-1" aria-hidden="true" /> Copy
              </button>
            </div>
          </div>
        ) : null}
        <div className="d-flex align-items-center gap-3">
          <span className="small">{saved ? <>Current key ends in <code>…{saved}</code></> : "No key yet: the API is read-only."}</span>
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={regenerate}>
            <i className="bi bi-key me-1" aria-hidden="true" /> {saved ? "Create New Key" : "Create Key"}
          </button>
        </div>
      </div>
    </div>
  );
}
