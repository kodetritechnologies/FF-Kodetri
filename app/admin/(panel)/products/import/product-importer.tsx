"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { confirmDialog } from "@/lib/confirm";
import { EXPORT_HEADERS, IMPORT_MODES, MATCH_OPTIONS, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, sampleCsv, type ImportMode, type MatchBy } from "@/lib/store/product-import-columns";

type Problem = { level: "error" | "warning" | "note"; message: string };
type PreviewRow = { line: number; action: "create" | "update" | "skip"; failed: boolean; name: string; problems: Problem[] };
type Check = {
  source: string;
  rowCount: number;
  notices: string[];
  warehouses: string[];
  images: number;
  summary: { products: number; create: number; update: number; skip: number; failed: number; warnings: number };
  rows: PreviewRow[];
};
type Progress = {
  id: string;
  fileName: string;
  status: "queued" | "running" | "done" | "failed";
  total: number;
  processed: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  errors: number;
  warnings: number;
  error: string;
};

const PAGE = 100;
const ACTION_BADGE: Record<string, [string, string]> = { create: ["Create", "bg-success"], update: ["Update", "bg-primary"], skip: ["Skip", "bg-secondary"] };
const LEVEL_CLASS: Record<string, string> = { error: "text-danger", warning: "text-warning-emphasis", note: "text-body-secondary" };
const LEVEL_ICON: Record<string, string> = { error: "x-circle", warning: "exclamation-triangle", note: "info-circle" };

export type ImportFormat = "standalone" | "shopify";

/** Products → Import Products: upload a CSV / Excel file (or a Shopify export), check it, then import in the background. */
export function ProductImporter({ canCreate, canUpdate, resumeId, initialFormat = "standalone" }: { canCreate: boolean; canUpdate: boolean; resumeId: string; initialFormat?: ImportFormat }) {
  const input = useRef<HTMLInputElement>(null);
  const [format, setFormat] = useState<ImportFormat>(initialFormat);
  const [downloadImages, setDownloadImages] = useState(true);
  const [createMissing, setCreateMissing] = useState(true);
  const shopify = format === "shopify";
  const pagePath = shopify ? "/admin/products/import?source=shopify" : "/admin/products/import";
  const modes = IMPORT_MODES.filter((item) => (item.value === "create_update" ? canCreate && canUpdate : item.value === "create_only" ? canCreate : canUpdate));
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState<ImportMode>(modes[0]?.value ?? "update_only");
  const [matchBy, setMatchBy] = useState<MatchBy>("auto");
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);

  function reset() {
    setFile(null);
    setCheck(null);
    setError("");
    setProgress(null);
    setPage(0);
    window.history.replaceState(null, "", pagePath);
  }

  function switchFormat(next: ImportFormat) {
    if (next === format) return;
    setFormat(next);
    setFile(null);
    setCheck(null);
    setError("");
    setPage(0);
    window.history.replaceState(null, "", next === "shopify" ? "/admin/products/import?source=shopify" : "/admin/products/import");
  }

  function choose(chosen: File) {
    setCheck(null);
    setProgress(null);
    setError("");
    setPage(0);
    if (shopify && !/\.csv$/i.test(chosen.name)) {
      setFile(null);
      return setError("Choose the .csv file Shopify made (Products → Export).");
    }
    if (!/\.(csv|xlsx)$/i.test(chosen.name)) {
      setFile(null);
      return setError("Choose a .csv or .xlsx file (an old .xls workbook must be saved as .xlsx or CSV first).");
    }
    if (chosen.size > MAX_IMPORT_BYTES) {
      setFile(null);
      return setError("Max file size: 10MB");
    }
    setFile(chosen);
  }

  function body(step: "check" | "import") {
    const data = new FormData();
    data.set("file", file!);
    data.set("mode", mode);
    data.set("match_by", matchBy);
    data.set("step", step);
    if (shopify) {
      data.set("format", "shopify");
      data.set("download_images", downloadImages ? "1" : "0");
      data.set("create_missing", createMissing ? "1" : "0");
    }
    return data;
  }

  async function runCheck() {
    if (!file) return;
    setChecking(true);
    setError("");
    setCheck(null);
    setPage(0);
    try {
      const response = await fetch("/api/admin/products/import", { method: "POST", body: body("check") });
      const data = await response.json().catch(() => ({ error: "The file could not be checked." }));
      if (!response.ok) setError(data.error ?? "The file could not be checked.");
      else setCheck(data);
    } catch {
      setError("The file could not be checked. Try again.");
    }
    setChecking(false);
  }

  async function start() {
    if (!file || !check) return;
    const count = check.summary.create + check.summary.update;
    const ok = await confirmDialog({
      title: "Import products?",
      text: `${check.summary.create} product(s) will be created and ${check.summary.update} updated.${check.summary.failed ? ` ${check.summary.failed} with problems will be skipped.` : ""}`,
      confirmText: "Yes, import",
    });
    if (!ok || !count) return;
    setStarting(true);
    setError("");
    try {
      const response = await fetch("/api/admin/products/import", { method: "POST", body: body("import") });
      const data = await response.json().catch(() => ({ error: "The import could not be started." }));
      if (!response.ok) {
        setError(data.error ?? "The import could not be started.");
        if (data.id) follow(data.id);
      } else follow(data.id);
    } catch {
      setError("The import could not be started. Try again.");
    }
    setStarting(false);
  }

  const poll = useCallback(async (id: string) => {
    try {
      const response = await fetch(`/api/admin/products/import?id=${id}`, { cache: "no-store" });
      if (!response.ok) return null;
      const data = (await response.json()) as Progress;
      setProgress(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  const [following, setFollowing] = useState(resumeId);
  function follow(id: string) {
    window.history.replaceState(null, "", `/admin/products/import?${shopify ? "source=shopify&" : ""}id=${id}`);
    setFollowing(id);
  }

  useEffect(() => {
    if (!following) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const data = await poll(following);
      if (stop) return;
      if (!data || data.status === "queued" || data.status === "running") timer = setTimeout(tick, 1500);
    };
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [following, poll]);

  function downloadSample() {
    const url = URL.createObjectURL(new Blob([sampleCsv()], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "products-sample.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const rows = check ? (onlyProblems ? check.rows.filter((row) => row.problems.some((problem) => problem.level !== "note")) : check.rows) : [];
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);
  const percent = progress ? (progress.total ? Math.round((progress.processed / progress.total) * 100) : progress.status === "done" ? 100 : 0) : 0;
  const finished = progress && (progress.status === "done" || progress.status === "failed");
  const busy = checking || starting || (!!progress && !finished);

  return (
    <div className="card">
      <div className="card-header bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h1 className="h5 mb-0">Import Products</h1>
          <div className="small text-body-secondary">
            {shopify ? "Move products from Shopify: upload the CSV that Shopify makes under Products → Export." : "Create or update products from a CSV or Excel file. A file made by Export can be edited and imported again."}
          </div>
        </div>
        <div className={`d-flex gap-2 ${shopify ? "d-none" : ""}`}>
          <button type="button" className="btn btn-outline-primary" onClick={downloadSample}>
            <i className="bi bi-filetype-csv me-1" aria-hidden="true" /> Sample CSV
          </button>
          <a className="btn btn-outline-secondary" href="/api/admin/products/export" download>
            <i className="bi bi-download me-1" aria-hidden="true" /> Export Products
          </a>
        </div>
      </div>
      <div className="card-body">
        <h2 className="h6 fw-semibold">1. File Format</h2>
        <div className="row g-3 mb-4" role="radiogroup" aria-label="File format">
          {(
            [
              ["standalone", "bi-filetype-csv", "Standalone file", "CSV or Excel with the Export columns"],
              ["shopify", "bi-bag", "Shopify product export", "The CSV from Shopify → Products → Export, with images"],
            ] as const
          ).map(([value, icon, title, text]) => (
            <div className="col-md-6" key={value}>
              <button
                type="button"
                role="radio"
                aria-checked={format === value}
                disabled={busy}
                className={`imp-source w-100 text-start ${format === value ? "is-active" : ""}`}
                data-testid={`format-${value}`}
                onClick={() => switchFormat(value)}
              >
                {format === value ? <span className="imp-check">✓</span> : null}
                <i className={`bi ${icon} fs-2`} aria-hidden="true" />
                <div>
                  <div className="fw-semibold">{title}</div>
                  <div className="small text-body-secondary">{text}</div>
                </div>
              </button>
            </div>
          ))}
        </div>

        <h2 className="h6 fw-semibold">2. Upload File</h2>
        <div
          className={`imp-drop ${dragging ? "is-drag" : ""}`}
          role="button"
          tabIndex={0}
          aria-disabled={busy}
          onClick={() => !busy && input.current?.click()}
          onKeyDown={(event) => !busy && (event.key === "Enter" || event.key === " ") && input.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const chosen = event.dataTransfer.files[0];
            if (chosen && !busy) choose(chosen);
          }}
        >
          <i className="bi bi-cloud-arrow-up fs-1" aria-hidden="true" />
          <div className="fw-semibold">{shopify ? "Choose the Shopify products CSV or drag it here" : "Choose a CSV or Excel (.xlsx) file or drag it here"}</div>
          <div className="small text-body-secondary">
            Max file size: 10MB · up to {MAX_IMPORT_ROWS.toLocaleString("en-US")} rows{shopify ? "" : " · the first sheet of a workbook is read"}
          </div>
          {file ? (
            <div className="mt-2">
              Selected: <span className="fw-semibold imp-accent">{file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
            </div>
          ) : null}
          <input
            ref={input}
            type="file"
            accept={shopify ? ".csv,text/csv" : ".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
            hidden
            aria-label="Product file"
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              if (chosen) choose(chosen);
              event.target.value = "";
            }}
          />
        </div>
        {shopify ? (
          <details className="mt-2 small">
            <summary className="text-body-secondary">What is brought over</summary>
            <ul className="mt-2 mb-0">
              <li>Each Handle becomes one product (its slug). Options 1 to 3 become variants with their SKU, barcode, weight and stock; a product with only &quot;Default Title&quot; becomes a simple product.</li>
              <li>Price: Shopify&apos;s Compare-at price becomes the Price (MRP) and its Price the Sale Price; without a Compare-at price, Price is the MRP.</li>
              <li>Body HTML becomes the long description (cleaned) and its first sentences the short description. SEO title and description, Tags, Vendor (brand) and Type (category; else the last part of Product Category) come along.</li>
              <li>Status: Active and published becomes Published, otherwise Draft; Archived stays Archived. Untracked inventory becomes Unlimited.</li>
              <li>Images are downloaded into the media library (first image = featured image, the rest the gallery, variant images on their variant). An image fetched before is used again.</li>
            </ul>
          </details>
        ) : null}
        <details className={`mt-2 small ${shopify ? "d-none" : ""}`}>
          <summary className="text-body-secondary">Columns</summary>
          <div className="mt-2">
            <p className="mb-1">
              The same columns as Export: <code>{EXPORT_HEADERS.join(", ")}</code>. A variable product has one row per variant with the same No. (or Title / Slug).
            </p>
            <ul className="mb-0">
              <li>Optional extra columns: <code>ID</code> (to match by ID) and <code>Stock: Warehouse name</code> to set the stock of each warehouse.</li>
              <li>A column that is left out stays unchanged on existing products. Category, Brand and Tags take names or slugs, separated by &quot;;&quot;; categories and brands must exist already.</li>
              <li>Status: Draft, Published, Coming Soon or Archived. Type: Simple or Variable. Options: &quot;Color: Red; Size: M&quot;. Quantity: a number or Unlimited.</li>
              <li>Image: the address of an image already in the media library (images are not downloaded).</li>
            </ul>
          </div>
        </details>

        <h2 className="h6 fw-semibold mt-4">3. Options</h2>
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label fw-semibold" htmlFor="import-mode">
              Mode
            </label>
            <select
              id="import-mode"
              className="form-select"
              value={mode}
              disabled={busy}
              onChange={(event) => {
                setMode(event.target.value as ImportMode);
                setCheck(null);
              }}
            >
              {modes.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <div className="form-text">Create and update: new products are added and matching ones changed.</div>
          </div>
          <div className="col-md-6">
            <label className="form-label fw-semibold" htmlFor="import-match">
              Match by
            </label>
            <select
              id="import-match"
              className="form-select"
              value={matchBy}
              disabled={busy}
              onChange={(event) => {
                setMatchBy(event.target.value as MatchBy);
                setCheck(null);
              }}
            >
              {MATCH_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <div className="form-text">How a row finds the product it updates. SKU is a variant&apos;s SKU.{shopify ? " The Shopify Handle is the slug." : ""}</div>
          </div>
          {shopify ? (
            <div className="col-12 d-flex flex-wrap gap-4">
              <div className="form-check">
                <input className="form-check-input" type="checkbox" id="import-images" checked={downloadImages} disabled={busy} onChange={(event) => setDownloadImages(event.target.checked)} />
                <label className="form-check-label" htmlFor="import-images">
                  Download the product images
                </label>
              </div>
              <div className="form-check">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="import-create-missing"
                  checked={createMissing}
                  disabled={busy}
                  onChange={(event) => {
                    setCreateMissing(event.target.checked);
                    setCheck(null);
                  }}
                />
                <label className="form-check-label" htmlFor="import-create-missing">
                  Create missing categories and brands
                </label>
              </div>
            </div>
          ) : null}
        </div>

        {checking ? (
          <div className="mt-3 text-body-secondary">
            <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> Checking file...
          </div>
        ) : null}

        {error ? (
          <div className="alert alert-danger mt-3" role="alert">
            {error}
          </div>
        ) : null}

        {check && !progress ? (
          <div className="mt-4" data-testid="import-preview">
            <h2 className="h6 fw-semibold">
              4. Check Results <span className="small fw-normal text-body-secondary">· {check.source}, {check.rowCount} row(s), {check.summary.products} product(s)</span>
            </h2>
            <div className="row g-2 mb-3">
              {[
                { label: "To create", value: check.summary.create, tone: "success" },
                { label: "To update", value: check.summary.update, tone: "primary" },
                { label: "Skipped", value: check.summary.skip, tone: "secondary" },
                { label: "With errors", value: check.summary.failed, tone: "danger" },
                { label: "With warnings", value: check.summary.warnings, tone: "warning" },
              ].map((card) => (
                <div key={card.label} className="col-6 col-md">
                  <div className={`border rounded p-2 text-center border-${card.tone}-subtle`}>
                    <div className={`fs-4 fw-bold text-${card.tone === "warning" ? "warning-emphasis" : card.tone}`}>{card.value}</div>
                    <div className="small text-body-secondary">{card.label}</div>
                  </div>
                </div>
              ))}
            </div>
            {check.warehouses.length ? <div className="small mb-2">Warehouse stock columns: {check.warehouses.join(", ")}</div> : null}
            {shopify ? (
              <div className="small mb-2" data-testid="shopify-images">
                {downloadImages ? `${check.images} product image(s) will be downloaded while importing.` : "Images are not downloaded (switched off)."}
              </div>
            ) : null}
            {check.notices.length ? (
              <div className="alert alert-warning small py-2">
                {check.notices.map((notice) => (
                  <div key={notice}>{notice}</div>
                ))}
              </div>
            ) : null}
            <div className="d-flex justify-content-between align-items-center mb-2">
              <label className="form-check-label small">
                <input
                  type="checkbox"
                  className="form-check-input me-2"
                  checked={onlyProblems}
                  onChange={(event) => {
                    setOnlyProblems(event.target.checked);
                    setPage(0);
                  }}
                />
                Only rows with problems
              </label>
              {pages > 1 ? (
                <div className="btn-group btn-group-sm">
                  <button type="button" className="btn btn-outline-secondary" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Previous page">
                    <i className="bi bi-chevron-left" aria-hidden="true" />
                  </button>
                  <span className="btn btn-outline-secondary disabled">
                    {page + 1} / {pages}
                  </span>
                  <button type="button" className="btn btn-outline-secondary" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Next page">
                    <i className="bi bi-chevron-right" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>
            <div className="table-responsive">
              <table className="table table-sm table-bordered align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th style={{ width: "8%" }}>Row</th>
                    <th style={{ width: "10%" }}>Action</th>
                    <th style={{ width: "30%" }}>Product</th>
                    <th>Problems</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((row) => {
                    const [label, badge] = row.failed ? ["Error", "bg-danger"] : ACTION_BADGE[row.action];
                    return (
                      <tr key={row.line}>
                        <td>{row.line}</td>
                        <td>
                          <span className={`badge ${badge}`}>{label}</span>
                        </td>
                        <td className="text-break">{row.name}</td>
                        <td className="small">
                          {row.problems.length
                            ? row.problems.map((problem, index) => (
                                <div key={index} className={LEVEL_CLASS[problem.level]}>
                                  <i className={`bi bi-${LEVEL_ICON[problem.level]} me-1`} aria-hidden="true" />
                                  {problem.message}
                                </div>
                              ))
                            : <span className="text-success">OK</span>}
                        </td>
                      </tr>
                    );
                  })}
                  {!shown.length ? (
                    <tr>
                      <td colSpan={4} className="text-center text-body-secondary">
                        No rows to show.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {progress ? (
          <div className="card mt-4" data-testid="import-progress">
            <div className="card-body">
              <div className="d-flex justify-content-between mb-1">
                <span className="fw-semibold">
                  {progress.status === "queued" ? "Waiting to start..." : progress.status === "running" ? `Importing ${progress.fileName}...` : progress.status === "failed" ? "Import stopped" : "Import finished"}
                </span>
                <span className="badge text-bg-primary">{percent}%</span>
              </div>
              <div className="progress" role="progressbar" aria-label="Import progress" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                <div className={`progress-bar ${progress.status === "failed" ? "bg-danger" : finished ? "bg-success" : "progress-bar-striped progress-bar-animated"}`} style={{ width: `${percent}%` }} />
              </div>
              <div className="d-flex flex-wrap gap-3 mt-2 small">
                <span>
                  Processed: <strong>{progress.processed}</strong> / {progress.total}
                </span>
                <span className="text-success">
                  Created: <strong>{progress.created}</strong>
                </span>
                <span className="text-primary">
                  Updated: <strong>{progress.updated}</strong>
                </span>
                <span className="text-body-secondary">
                  Skipped: <strong>{progress.skipped}</strong>
                </span>
                <span className="text-danger">
                  Failed: <strong>{progress.failed}</strong>
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {finished ? (
          <div className={`alert ${progress.status === "failed" ? "alert-danger" : progress.failed || progress.warnings ? "alert-warning" : "alert-success"} mt-3`} role="status">
            <div className="fw-semibold">{progress.status === "failed" ? "The import stopped before the end." : progress.failed || progress.warnings ? "Import Completed with Notices" : "Import Completed Successfully!"}</div>
            {progress.error ? <div>{progress.error}</div> : null}
            <div>
              {progress.created} created, {progress.updated} updated, {progress.skipped} skipped, {progress.failed} failed.
              {progress.warnings ? ` ${progress.warnings} warning(s).` : ""}
            </div>
            <div className="mt-2 small d-flex flex-wrap gap-3">
              {progress.errors || progress.warnings || progress.skipped ? (
                <a href={`/api/admin/products/import/errors?id=${progress.id}`} download>
                  <i className="bi bi-download me-1" aria-hidden="true" />
                  Download error report
                </a>
              ) : null}
              <Link href="/admin/products">All Products</Link>
              <Link href="/admin/logs/import-export">Import-Export Logs</Link>
            </div>
          </div>
        ) : null}
      </div>
      <div className="card-footer bg-white d-flex justify-content-end gap-2">
        <button type="button" className="btn btn-secondary text-white" disabled={checking || starting || (!!progress && !finished)} onClick={reset}>
          {finished ? "Import another file" : "Cancel"}
        </button>
        {!progress ? (
          <>
            <button type="button" className="btn btn-outline-primary" disabled={!file || busy || !modes.length} onClick={runCheck}>
              {checking ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : <i className="bi bi-search me-1" aria-hidden="true" />}
              Check file
            </button>
            <button type="button" className="btn btn-primary" disabled={!check || busy || check.summary.create + check.summary.update === 0} onClick={start} title={!check ? "Check the file first" : undefined}>
              {starting ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : <i className="bi bi-database-up me-1" aria-hidden="true" />}
              {starting ? "Starting..." : "Import"}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
