"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import { RichText } from "@/components/admin/rich-text";
import type { PopupSettings } from "@/lib/site-settings";
import { savePopupAction } from "../actions";

type Values = Omit<PopupSettings, "duration" | "height" | "width" | "version"> & {
  duration: string;
  height: string;
  width: string;
};

export function PopupForm({
  initial,
  pages,
  readOnly,
}: {
  initial: PopupSettings;
  pages: Array<{ slug: string; name: string }>;
  readOnly: boolean;
}) {
  const [values, setValues] = useState<Values>({
    isActive: initial.isActive,
    content: initial.content,
    showEveryTime: initial.showEveryTime,
    page: initial.page,
    duration: initial.version ? String(initial.duration) : "",
    height: initial.version ? String(initial.height) : "",
    width: initial.version ? String(initial.width) : "",
  });
  const [pageError, setPageError] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (change: Partial<Values>) => setValues((current) => ({ ...current, ...change }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!values.page) {
      setPageError(true);
      return;
    }
    setSaving(true);
    const result = await savePopupAction(values).catch(() => ({
      ok: false,
      message: "The server could not be reached. Try again.",
    }));
    setSaving(false);
    if (result.ok)
      void Swal.fire({
        icon: "success",
        title: "Saved!",
        text: result.message || "Popup settings saved successfully!",
        timer: 2000,
      });
    else
      void Swal.fire({
        icon: "error",
        title: "Save Failed",
        text: result.message || "Failed to save popup settings.",
      });
  }

  const width = Number(values.width) || 600;
  const height = Number(values.height) || 400;

  return (
    <div className="row g-4">
      <div className="col-lg-6">
        <form onSubmit={submit} noValidate>
          <div className="card">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span className="fw-semibold">Popup Content Settings</span>
              <div className="form-check form-switch form-check-reverse mb-0">
                <input
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  id="popup-active"
                  checked={values.isActive}
                  disabled={readOnly}
                  onChange={(event) => set({ isActive: event.target.checked })}
                />
                <label className="form-check-label" htmlFor="popup-active">
                  Active
                </label>
              </div>
            </div>
            <div className="card-body">
              <div className="mb-3">
                <div className="form-label">Popup Content</div>
                <RichText
                  defaultValue={initial.content}
                  ariaLabel="Popup content"
                  onChange={(html) => set({ content: html })}
                />
              </div>
              <div className="mb-3">
                <label htmlFor="popup-duration" className="form-label">
                  Duration after page load (seconds)
                </label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  className="form-control"
                  id="popup-duration"
                  value={values.duration}
                  readOnly={readOnly}
                  onChange={(event) => set({ duration: event.target.value })}
                />
              </div>
              <div className="form-check mb-3">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="popup-every-time"
                  checked={values.showEveryTime}
                  disabled={readOnly}
                  onChange={(event) => set({ showEveryTime: event.target.checked })}
                />
                <label className="form-check-label" htmlFor="popup-every-time">
                  Show every time page loads
                </label>
                <div className="form-text mt-0">
                  Off: a visitor who closes the popup does not see it again (until you save new
                  settings).
                </div>
              </div>
              <div className="mb-3">
                <label htmlFor="popup-page" className="form-label">
                  Select Page <span className="text-danger">*</span>
                </label>
                <select
                  id="popup-page"
                  className={`form-select ${pageError ? "is-invalid" : ""}`}
                  value={values.page}
                  disabled={readOnly}
                  onChange={(event) => {
                    set({ page: event.target.value });
                    setPageError(false);
                  }}
                >
                  <option value="">Select Page</option>
                  <option value="*">All pages</option>
                  {pages.map((page) => (
                    <option key={page.slug} value={page.slug}>
                      {page.name}
                    </option>
                  ))}
                </select>
                {pageError ? <div className="invalid-feedback">Please select a page.</div> : null}
              </div>
              <div className="row mb-4">
                <div className="col-md-6">
                  <label htmlFor="popup-height" className="form-label">
                    Height (px)
                  </label>
                  <input
                    type="number"
                    min={100}
                    max={2000}
                    className="form-control"
                    id="popup-height"
                    placeholder="400"
                    value={values.height}
                    readOnly={readOnly}
                    onChange={(event) => set({ height: event.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label htmlFor="popup-width" className="form-label">
                    Width (px)
                  </label>
                  <input
                    type="number"
                    min={200}
                    max={2000}
                    className="form-control"
                    id="popup-width"
                    placeholder="600"
                    value={values.width}
                    readOnly={readOnly}
                    onChange={(event) => set({ width: event.target.value })}
                  />
                </div>
              </div>
              {!readOnly ? (
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? (
                    <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                  ) : null}
                  Submit
                </button>
              ) : null}
            </div>
          </div>
        </form>
      </div>

      <div className="col-lg-6">
        {values.isActive ? (
          <div className="card">
            <div className="card-body">
              <h6 className="card-title">Popup Preview</h6>
              <div className="popup-preview-stage">
                <div
                  className="popup-preview-box"
                  style={{ width: Math.min(width, 520), height: Math.min(height, 420) }}
                >
                  <span className="popup-preview-close" aria-hidden="true">
                    &times;
                  </span>
                  {/* Shown as the editor produced it; it is cleaned on the server when saved. */}
                  <div
                    className="site-prose"
                    dangerouslySetInnerHTML={{
                      __html:
                        values.content ||
                        "<p class='text-body-secondary'>Your popup content shows here.</p>",
                    }}
                  />
                </div>
              </div>
              <div className="small text-body-secondary mt-2">
                {width} × {height} px · after {Number(values.duration) || 0} s ·{" "}
                {values.showEveryTime ? "every visit" : "once per visitor"}
              </div>
            </div>
          </div>
        ) : (
          <div className="card">
            <div className="card-body text-body-secondary small">
              The popup is off. Switch on “Active” to see a preview.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
