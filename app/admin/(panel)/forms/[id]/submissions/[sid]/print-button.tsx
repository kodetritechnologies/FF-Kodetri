"use client";

/** Opens the browser's print window, where the submission can be saved as a PDF. */
export function PrintButton() {
  return (
    <button type="button" className="btn btn-primary" onClick={() => window.print()}>
      <i className="bi bi-file-earmark-pdf me-1" aria-hidden="true" />
      Download PDF
    </button>
  );
}
