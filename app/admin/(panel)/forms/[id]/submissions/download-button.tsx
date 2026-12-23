"use client";

import { useState } from "react";

/** "Download" with a choice of all submissions or a date range, as on the reference screen. */
export function DownloadButton({ formId }: { formId: string }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"all" | "range">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");

  function download() {
    if (mode === "range") {
      if (!from || !to) return setError("Please select both start and end dates.");
      if (to < from) return setError("End date cannot be before the start date.");
    }
    const params = new URLSearchParams(mode === "range" ? { from, to } : {});
    // A file download from the API, not a page: a temporary link starts it.
    const link = document.createElement("a");
    link.href = `/api/admin/forms/${formId}/export?${params}`;
    link.download = "";
    link.click();
    setOpen(false);
  }

  return (
    <>
      <button type="button" className="btn btn-success text-white" onClick={() => setOpen(true)}>
        <i className="bi bi-file-earmark-spreadsheet me-1" aria-hidden="true" />
        Download
      </button>
      {open ? (
        <div
          className="modal-backdrop-lite"
          role="dialog"
          aria-modal="true"
          aria-label="Download Submissions"
          onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
        >
          <div className="modal-dialog w-100" style={{ maxWidth: 460, margin: 0 }}>
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">Download Submissions</h5>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close"
                  onClick={() => setOpen(false)}
                />
              </div>
              <div className="modal-body">
                <div className="form-check">
                  <input
                    id="dl-all"
                    className="form-check-input"
                    type="radio"
                    checked={mode === "all"}
                    onChange={() => setMode("all")}
                  />
                  <label className="form-check-label" htmlFor="dl-all">
                    Full Export (Default)
                  </label>
                </div>
                <div className="form-check mb-2">
                  <input
                    id="dl-range"
                    className="form-check-input"
                    type="radio"
                    checked={mode === "range"}
                    onChange={() => setMode("range")}
                  />
                  <label className="form-check-label" htmlFor="dl-range">
                    Date Range
                  </label>
                </div>
                {mode === "range" ? (
                  <div className="row g-2">
                    <div className="col-6">
                      <label className="form-label small" htmlFor="dl-from">
                        Start Date
                      </label>
                      <input
                        id="dl-from"
                        type="date"
                        className="form-control"
                        value={from}
                        onChange={(event) => setFrom(event.target.value)}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small" htmlFor="dl-to">
                        End Date
                      </label>
                      <input
                        id="dl-to"
                        type="date"
                        className="form-control"
                        value={to}
                        onChange={(event) => setTo(event.target.value)}
                      />
                    </div>
                  </div>
                ) : null}
                {error ? <div className="text-danger small mt-2">{error}</div> : null}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary" onClick={download}>
                  Download
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
