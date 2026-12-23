"use client";

import Link from "next/link";
import { useRef, useState } from "react";

type Counts = Record<string, number>;
type Result = {
  counts: Record<string, { created: number; skipped: number; failed: number }>;
  duplicateBlogs: string[];
  duplicatePages: string[];
  errors: Record<string, string[]>;
};

const LABELS: Record<string, string> = { attachments: "Attachments", blogCategories: "Blog Categories", categories: "Blog Categories", tags: "Tags", blogs: "Blogs", pages: "Pages", productCategories: "Product Categories", products: "Products", variations: "Variations" };
const ERROR_LABELS: Record<string, string> = { categories: "Category Errors", tags: "Tag Errors", attachments: "Attachment Errors", blogs: "Blog Errors", pages: "Page Errors", productCategories: "Product Category Errors", products: "Product Errors" };

/** Tools → Import: bring posts, pages, media, categories and tags over from WordPress. */
export function Importer({ shopify = false }: { shopify?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [siteUrl, setSiteUrl] = useState("");
  const [error, setError] = useState("");
  const [options, setOptions] = useState({ blogs: true, pages: true, media: true, keep_status: true, products: true });
  const [progress, setProgress] = useState<{ message: string; percent: number } | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function analyze(chosen: File) {
    setFile(chosen);
    setCounts(null);
    setResult(null);
    setError("");
    setProgress(null);
    if (!/\.xml$/i.test(chosen.name)) return setError("Choose the .xml file WordPress made (Tools → Export → All content).");
    if (chosen.size > 50 * 1024 * 1024) return setError("Max file size: 50MB");
    setAnalyzing(true);
    const body = new FormData();
    body.set("file", chosen);
    body.set("mode", "analyze");
    try {
      const response = await fetch("/api/admin/tools/wordpress", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) setError(data.error ?? "Analysis failed");
      else {
        setCounts(data.counts);
        setSiteUrl(data.siteUrl ?? "");
      }
    } catch {
      setError("Error analyzing file");
    }
    setAnalyzing(false);
  }

  async function start() {
    if (!file) return;
    setRunning(true);
    setResult(null);
    setError("");
    setProgress({ message: "Preparing Import...", percent: 0 });
    const body = new FormData();
    body.set("file", file);
    body.set("mode", "import");
    for (const [key, value] of Object.entries(options)) if (value) body.set(key, "on");
    try {
      const response = await fetch("/api/admin/tools/wordpress", { method: "POST", body });
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? "Import Failed");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const message = JSON.parse(line);
          if (message.done) {
            if (message.error) setError(message.error);
            else setResult(message.result);
          } else setProgress({ message: message.message, percent: message.percent });
        }
      }
    } catch (failure) {
      setError(`Import Failed: ${(failure as Error).message}`);
    }
    setRunning(false);
  }

  const created = result ? Object.values(result.counts).reduce((sum, row) => sum + row.created, 0) : 0;
  const hasNotices = result ? result.duplicateBlogs.length > 0 || result.duplicatePages.length > 0 || Object.keys(result.errors).length > 0 : false;

  return (
    <div className="card">
      <div className="card-header bg-white">
        <h1 className="h5 mb-0">Data Importer</h1>
        <div className="small text-body-secondary">Seamlessly migrate your data from other platforms directly into your website.</div>
      </div>
      <div className="card-body">
        <h2 className="h6 fw-semibold">1. Select Source Platform</h2>
        <div className="row g-3 mb-4">
          <div className={shopify ? "col-md-4" : "col-md-6"}>
            <div className="imp-source is-active" aria-current="true">
              <span className="imp-check">✓</span>
              <i className="bi bi-wordpress fs-2" aria-hidden="true" />
              <div>
                <div className="fw-semibold">WordPress</div>
                <div className="small text-body-secondary">Import posts, pages, media, categories, tags &amp; WooCommerce products from XML</div>
              </div>
            </div>
          </div>
          {shopify ? (
            <div className="col-md-4">
              <Link href="/admin/products/import?source=shopify" className="imp-source text-decoration-none text-body" data-testid="source-shopify">
                <i className="bi bi-bag fs-2" aria-hidden="true" />
                <div>
                  <div className="fw-semibold">Shopify</div>
                  <div className="small text-body-secondary">Import products, variants and images from the Shopify products CSV</div>
                </div>
              </Link>
            </div>
          ) : null}
          <div className={shopify ? "col-md-4" : "col-md-6"}>
            <Link href="/admin/tools/data" className="imp-source text-decoration-none text-body">
              <i className="bi bi-box-seam fs-2" aria-hidden="true" />
              <div>
                <div className="fw-semibold">Standalone backup</div>
                <div className="small text-body-secondary">A .zip made by Data Management → Export Data</div>
              </div>
            </Link>
          </div>
        </div>

        <h2 className="h6 fw-semibold">2. Upload Data File</h2>
        <div
          className={`imp-drop ${dragging ? "is-drag" : ""}`}
          role="button"
          tabIndex={0}
          onClick={() => input.current?.click()}
          onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && input.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const chosen = event.dataTransfer.files[0];
            if (chosen) void analyze(chosen);
          }}
        >
          <i className="bi bi-cloud-arrow-up fs-1" aria-hidden="true" />
          <div className="fw-semibold">Choose an XML file or drag it here</div>
          <div className="small text-body-secondary">In WordPress: Tools → Export → All content. Max file size: 50MB</div>
          {file ? (
            <div className="mt-2">
              Ready to import: <span className="fw-semibold imp-accent">{file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
            </div>
          ) : null}
          <input
            ref={input}
            type="file"
            accept=".xml,text/xml,application/xml"
            hidden
            aria-label="WordPress export file"
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              if (chosen) void analyze(chosen);
              event.target.value = "";
            }}
          />
        </div>

        {analyzing ? (
          <div className="mt-3 text-body-secondary">
            <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> Analyzing file...
          </div>
        ) : null}

        {counts ? (
          <div className="mt-4">
            <h2 className="h6 fw-semibold">File Analysis Results{siteUrl ? <span className="small fw-normal text-body-secondary"> · from {siteUrl}</span> : null}</h2>
            <div className="row g-2 mb-3">
              {Object.entries(counts)
                .filter(([, value]) => value > 0)
                .map(([key, value]) => (
                  <div key={key} className="col-6 col-md-2">
                    <div className="border rounded p-2 text-center">
                      <div className="fs-4 fw-bold">{value}</div>
                      <div className="small text-body-secondary">{LABELS[key] ?? key}</div>
                    </div>
                  </div>
                ))}
              {Object.values(counts).every((value) => value === 0) ? <div className="col-12 text-body-secondary">Nothing to import was found in this file.</div> : null}
            </div>
            <div className="d-flex flex-wrap gap-4">
              {(
                [
                  ["blogs", "Blogs, with their categories and tags"],
                  ["pages", "Pages"],
                  ...(counts.products ? ([["products", "WooCommerce products, with their categories, brands, images and variations"]] as const) : []),
                  ["media", "Download the images and files they use"],
                  ["keep_status", "Keep published items published (otherwise all come in as drafts)"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="form-check-label">
                  <input type="checkbox" className="form-check-input me-2" checked={options[key]} onChange={(event) => setOptions((current) => ({ ...current, [key]: event.target.checked }))} />
                  {label}
                </label>
              ))}
            </div>
            <div className="form-text">Items whose address (slug) already exists here are skipped, never overwritten.</div>
          </div>
        ) : null}

        {progress ? (
          <div className="card mt-4">
            <div className="card-body">
              <div className="d-flex justify-content-between mb-1">
                <span className="fw-semibold">{progress.message}</span>
                <span className="badge text-bg-primary">{progress.percent}%</span>
              </div>
              <div className="progress" role="progressbar" aria-label="Import progress" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
                <div className={`progress-bar ${progress.percent >= 100 ? "bg-success" : "progress-bar-striped progress-bar-animated"}`} style={{ width: `${progress.percent}%` }} />
              </div>
              {progress.percent === 0 ? <div className="small text-body-secondary mt-1">Waiting for server response...</div> : null}
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="alert alert-danger mt-3" role="alert">
            {error}
          </div>
        ) : null}

        {result ? (
          <div className={`alert ${hasNotices ? "alert-warning" : "alert-success"} mt-3`} role="status">
            <div className="fw-semibold">{hasNotices ? "Import Completed with Notices" : "Import Completed Successfully!"}</div>
            <div className="mb-2">
              {created} item(s) created.{" "}
              {Object.entries(result.counts)
                .map(([key, row]) => `${LABELS[key] ?? key}: ${row.created} new${row.skipped ? `, ${row.skipped} already here` : ""}${row.failed ? `, ${row.failed} failed` : ""}`)
                .join(" · ")}
            </div>
            {!hasNotices ? <div>All items were processed without any issues.</div> : null}
            {result.duplicateBlogs.length ? (
              <div className="mt-2">
                <div className="fw-semibold">⚠️ Skipped Duplicate Blogs:</div>
                <div className="small">{result.duplicateBlogs.join(", ")}</div>
              </div>
            ) : null}
            {result.duplicatePages.length ? (
              <div className="mt-2">
                <div className="fw-semibold">⚠️ Skipped Duplicate Pages:</div>
                <div className="small">{result.duplicatePages.join(", ")}</div>
              </div>
            ) : null}
            {Object.keys(result.errors).length ? (
              <div className="mt-2">
                <div className="fw-semibold">❌ Processing Errors:</div>
                {Object.entries(result.errors).map(([key, lines]) => (
                  <div key={key} className="small">
                    <strong>{ERROR_LABELS[key] ?? key}:</strong>
                    <ul className="mb-1">
                      {lines.slice(0, 20).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="mt-2 small">
              <Link href="/admin/logs/import-export">Import-Export Logs</Link> · <Link href="/admin/blogs">Blogs</Link> · <Link href="/admin/pages">Pages</Link>
            </div>
          </div>
        ) : null}
      </div>
      <div className="card-footer bg-white d-flex justify-content-end gap-2">
        <button
          type="button"
          className="btn btn-secondary text-white"
          disabled={running}
          onClick={() => {
            setFile(null);
            setCounts(null);
            setResult(null);
            setProgress(null);
            setError("");
          }}
        >
          Cancel
        </button>
        <button type="button" className="btn btn-primary" disabled={!counts || running || (!options.blogs && !options.pages && !(options.products && counts.products))} onClick={start}>
          {running ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : <i className="bi bi-database-up me-1" aria-hidden="true" />}
          {running ? "Processing..." : "Start Import"}
        </button>
      </div>
    </div>
  );
}
