"use client";

import { useRef, useState } from "react";
import Swal from "sweetalert2";
import { toast } from "@/lib/confirm";
import type { RedirectRule } from "@/lib/redirect-rules";
import { saveRedirectsAction } from "../actions";

interface Row extends RedirectRule {
  key: number;
}

export function RedirectsForm({
  initial,
  readOnly,
}: {
  initial: RedirectRule[];
  readOnly: boolean;
}) {
  const nextKey = useRef(initial.length + 1);
  const blank = (): Row => ({
    key: nextKey.current++,
    current_url: "",
    redirect_url: "",
    redirect_type: "301",
  });
  // The first empty row (for a list with no rules yet) uses key -1, so no ref is read while rendering.
  const [rows, setRows] = useState<Row[]>(() =>
    initial.length > 0
      ? initial.map((rule, index) => ({ ...rule, key: index }))
      : [{ key: -1, current_url: "", redirect_url: "", redirect_type: "301" }],
  );
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);

  const update = (key: number, change: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await saveRedirectsAction(
      rows.map(({ current_url, redirect_url, redirect_type }) => ({
        current_url,
        redirect_url,
        redirect_type,
      })),
    ).catch(() => ({
      ok: false,
      message: "The server could not be reached. Try again.",
      errors: undefined,
    }));
    setSaving(false);
    // Errors come back by position in the list that was sent.
    const byKey: Record<number, string> = {};
    for (const [index, message] of Object.entries(result.errors ?? {})) {
      const row = rows[Number(index)];
      if (row) byKey[row.key] = message;
    }
    setErrors(byKey);
    if (result.ok) toast("success", result.message);
    else
      void Swal.fire({
        icon: "error",
        title: "Not saved",
        text: result.message,
        confirmButtonColor: "#1c4179",
      });
  }

  return (
    <>
      <h3 className="mb-3">URL Redirects</h3>
      <form onSubmit={submit} noValidate>
        <div className="card">
          <div className="card-header card-header-dark d-flex align-items-center justify-content-between">
            <span className="fw-semibold">Redirect Rules</span>
            {!readOnly ? (
              <button
                type="button"
                className="btn btn-sm btn-light"
                onClick={() => setRows((current) => [...current, blank()])}
              >
                + Add Redirect
              </button>
            ) : null}
          </div>
          <div className="card-body">
            <div className="table-responsive">
              <table className="table table-bordered align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th style={{ width: "38%" }}>Current URL</th>
                    <th style={{ width: "38%" }}>Redirect URL</th>
                    <th style={{ width: "14%" }}>Type</th>
                    <th style={{ width: "10%" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.key}>
                      <td>
                        <input
                          className={`form-control form-control-sm ${errors[row.key] ? "is-invalid" : ""}`}
                          placeholder="/old-page"
                          aria-label="Current URL"
                          value={row.current_url}
                          readOnly={readOnly}
                          onChange={(event) => update(row.key, { current_url: event.target.value })}
                        />
                        {errors[row.key] ? (
                          <div className="invalid-feedback d-block">{errors[row.key]}</div>
                        ) : null}
                      </td>
                      <td>
                        <input
                          className={`form-control form-control-sm ${errors[row.key] ? "is-invalid" : ""}`}
                          placeholder="/new-page"
                          aria-label="Redirect URL"
                          value={row.redirect_url}
                          readOnly={readOnly}
                          onChange={(event) =>
                            update(row.key, { redirect_url: event.target.value })
                          }
                        />
                      </td>
                      <td>
                        <select
                          className="form-select form-select-sm"
                          aria-label="Redirect type"
                          value={row.redirect_type}
                          disabled={readOnly}
                          onChange={(event) =>
                            update(row.key, {
                              redirect_type: event.target.value === "302" ? "302" : "301",
                            })
                          }
                        >
                          <option value="301">301 (Permanent)</option>
                          <option value="302">302 (Temporary)</option>
                        </select>
                      </td>
                      <td>
                        {!readOnly ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() =>
                              setRows((current) => current.filter((item) => item.key !== row.key))
                            }
                          >
                            Remove
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center text-body-secondary">
                        No redirects. Click &quot;+ Add Redirect&quot;.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <div className="form-text mt-2">
              Use 301 when a page has moved for good, so search engines move its ranking to the new
              address. Use 302 for a short time only.
            </div>
          </div>
          {!readOnly ? (
            <div className="card-footer bg-white">
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? (
                  <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                ) : null}
                Save Redirects
              </button>
            </div>
          ) : null}
        </div>
      </form>
    </>
  );
}
