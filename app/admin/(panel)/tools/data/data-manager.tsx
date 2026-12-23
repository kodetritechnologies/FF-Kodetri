"use client";

import { useRef, useState } from "react";
import Swal from "sweetalert2";

type Item = { id: string; name: string; records?: number };
type Mode = "off" | "all" | "pick";

/** Export the website's content as one .zip, or bring such a .zip back in. */
export function DataManager({
  sections,
  inventory,
  canImport,
}: {
  sections: Array<{ key: string; label: string; icon: string; store?: boolean; unit?: string }>;
  inventory: Record<string, Item[]>;
  canImport: boolean;
}) {
  const [modes, setModes] = useState<Record<string, Mode>>({});
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [records, setRecords] = useState<string[]>([]);
  const [search, setSearch] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [duplicates, setDuplicates] = useState("skip");
  const [upload, setUpload] = useState<{ percent: number; text: string } | null>(null);
  const [result, setResult] = useState<{
    ok: boolean;
    message: string;
    errors: string[];
    bySection: Record<string, { created: number; skipped: number; failed: number }>;
  } | null>(null);

  const hasStore = sections.some((section) => section.store);
  const firstStore = sections.find((section) => section.store)?.key;
  const toggleMode = (key: string, mode: Mode) =>
    setModes((current) => ({ ...current, [key]: current[key] === mode ? "off" : mode }));

  async function exportData() {
    const chosen: Record<string, "all" | string[]> = {};
    for (const section of sections) {
      if (modes[section.key] === "all") chosen[section.key] = "all";
      else if (modes[section.key] === "pick" && picked[section.key]?.length)
        chosen[section.key] = picked[section.key];
    }
    if (Object.keys(chosen).length === 0) {
      await Swal.fire({
        icon: "info",
        title: "Nothing Selected",
        text: "Enable at least one section.",
        confirmButtonColor: "#1c4179",
      });
      return;
    }
    setExporting(true);
    try {
      const response = await fetch("/api/admin/tools/backup/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sections: chosen, moduleRecords: records }),
      });
      if (!response.ok)
        throw new Error((await response.json().catch(() => ({}))).error ?? "Failed to export data");
      const blob = await response.blob();
      const name =
        response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ??
        "backup.zip";
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = name;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      await Swal.fire({
        icon: "error",
        title: "Failed",
        text: (error as Error).message,
        confirmButtonColor: "#1c4179",
      });
    }
    setExporting(false);
  }

  function importData() {
    if (!file) return;
    setResult(null);
    const body = new FormData();
    body.set("file", file);
    body.set("duplicates", duplicates);
    const request = new XMLHttpRequest();
    request.open("POST", "/api/admin/tools/backup/import");
    request.upload.onprogress = (event) =>
      event.lengthComputable &&
      setUpload({
        percent: Math.round((event.loaded / event.total) * 100),
        text: `Uploading… ${Math.round((event.loaded / event.total) * 100)}%`,
      });
    request.upload.onload = () => setUpload({ percent: 100, text: "Upload complete! Importing…" });
    request.onload = () => {
      setUpload(null);
      let data: {
        ok?: boolean;
        message?: string;
        error?: string;
        summary?: {
          errors: string[];
          bySection: Record<string, { created: number; skipped: number; failed: number }>;
        };
      } = {};
      try {
        data = JSON.parse(request.responseText);
      } catch {
        data = { error: "Upload failed." };
      }
      if (request.status !== 200)
        setResult({
          ok: false,
          message: data.error ?? "Upload failed.",
          errors: [],
          bySection: {},
        });
      else
        setResult({
          ok: data.ok === true,
          message: data.message ?? "",
          errors: data.summary?.errors ?? [],
          bySection: data.summary?.bySection ?? {},
        });
    };
    request.onerror = () => {
      setUpload(null);
      void Swal.fire({
        icon: "error",
        title: "Upload failed.",
        text: "Network error during upload.",
        confirmButtonColor: "#1c4179",
      });
    };
    setUpload({ percent: 0, text: "Uploading… 0%" });
    request.send(body);
  }

  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">Data Management</h1>
          <div className="text-body-secondary small">
            Export, import, and manage your website data in one place.
          </div>
        </div>
      </div>
      <div className="row g-3">
        <div className="col-lg-7">
          <div className="card h-100">
            <div className="card-header bg-white">
              <div className="fw-semibold">
                <i className="bi bi-box-arrow-up me-2 text-primary" aria-hidden="true" />
                Export Data
              </div>
              <div className="small text-body-secondary">
                Toggle each section to &quot;All&quot; or &quot;Selected&quot; to choose what gets
                exported. Images and files they use go along.
              </div>
              {hasStore ? (
                <div className="small text-body-secondary mt-1">
                  Products bring their variants, warehouse stock, warehouses, brands and categories.
                  Customers used by the chosen orders, wallets and wishlists go along. Customer
                  passwords and sign-in codes are never exported.
                </div>
              ) : null}
            </div>
            <div className="card-body">
              {sections.map((section) => {
                const items = inventory[section.key] ?? [];
                const mode = modes[section.key] ?? "off";
                const term = (search[section.key] ?? "").toLowerCase();
                const shown = items.filter(
                  (item) => !term || item.name.toLowerCase().includes(term),
                );
                return (
                  <div key={section.key}>
                    {section.key === firstStore ? (
                      <div className="small fw-semibold text-uppercase text-body-secondary mt-3 mb-2">
                        <i className="bi bi-shop me-1" aria-hidden="true" />
                        Store
                      </div>
                    ) : null}
                    <div className="border rounded p-2 mb-2">
                      <div className="d-flex align-items-center gap-2">
                        <i className={`bi bi-${section.icon} text-primary`} aria-hidden="true" />
                        <span className="fw-semibold">{section.label}</span>
                        <span className="badge text-bg-light border">{items.length}</span>
                        <span
                          className="ms-auto btn-group btn-group-sm"
                          role="group"
                          aria-label={`${section.label} export`}
                        >
                          <button
                            type="button"
                            className={`btn ${mode === "all" ? "btn-primary" : "btn-outline-primary"}`}
                            disabled={items.length === 0}
                            onClick={() => toggleMode(section.key, "all")}
                          >
                            Export All
                          </button>
                          <button
                            type="button"
                            className={`btn ${mode === "pick" ? "btn-primary" : "btn-outline-primary"}`}
                            disabled={items.length === 0}
                            onClick={() => toggleMode(section.key, "pick")}
                          >
                            Pick Items
                          </button>
                        </span>
                      </div>
                      {items.length === 0 ? (
                        <div className="small text-body-secondary mt-1">
                          No {section.label.toLowerCase()} found
                        </div>
                      ) : null}
                      {mode === "pick" || (section.key === "modules" && mode !== "off") ? (
                        <div className="mt-2">
                          {items.length > 10 && mode === "pick" ? (
                            <input
                              className="form-control form-control-sm mb-2"
                              placeholder={`Search ${section.label.toLowerCase()}…`}
                              value={search[section.key] ?? ""}
                              onChange={(event) =>
                                setSearch((current) => ({
                                  ...current,
                                  [section.key]: event.target.value,
                                }))
                              }
                            />
                          ) : null}
                          <div className="dm-pick">
                            {(mode === "pick" ? shown : items).map((item) => (
                              <div key={item.id} className="d-flex align-items-center gap-2 py-1">
                                {mode === "pick" ? (
                                  <input
                                    type="checkbox"
                                    className="form-check-input m-0"
                                    aria-label={`Export ${item.name}`}
                                    checked={picked[section.key]?.includes(item.id) ?? false}
                                    onChange={(event) =>
                                      setPicked((current) => ({
                                        ...current,
                                        [section.key]: event.target.checked
                                          ? [...(current[section.key] ?? []), item.id]
                                          : (current[section.key] ?? []).filter(
                                              (id) => id !== item.id,
                                            ),
                                      }))
                                    }
                                  />
                                ) : null}
                                <span className="small text-truncate">{item.name}</span>
                                {section.key === "modules" ? (
                                  <label className="ms-auto small form-check-label text-nowrap">
                                    <input
                                      type="checkbox"
                                      className="form-check-input me-1"
                                      checked={records.includes(item.id)}
                                      onChange={(event) =>
                                        setRecords((current) =>
                                          event.target.checked
                                            ? [...current, item.id]
                                            : current.filter((id) => id !== item.id),
                                        )
                                      }
                                    />
                                    Include Records ({item.records ?? 0})
                                  </label>
                                ) : section.unit && item.records !== undefined ? (
                                  <span className="ms-auto small text-body-secondary text-nowrap">
                                    {item.records} {section.unit}
                                  </span>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="card-footer bg-white">
              <button
                type="button"
                className="btn btn-primary"
                disabled={exporting}
                onClick={exportData}
              >
                {exporting ? (
                  <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                ) : (
                  <i className="bi bi-cloud-download me-1" aria-hidden="true" />
                )}
                Export Data
              </button>
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card h-100">
            <div className="card-header bg-white">
              <div className="fw-semibold">
                <i className="bi bi-box-arrow-in-down me-2 text-primary" aria-hidden="true" />
                Import Data
              </div>
              <div className="small text-body-secondary">
                Upload a previously exported data package (.zip).
              </div>
            </div>
            <div className="card-body">
              {canImport ? (
                <>
                  <div
                    className="imp-drop"
                    role="button"
                    tabIndex={0}
                    onClick={() => input.current?.click()}
                    onKeyDown={(event) =>
                      (event.key === "Enter" || event.key === " ") && input.current?.click()
                    }
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      const chosen = event.dataTransfer.files[0];
                      if (chosen) setFile(chosen);
                    }}
                  >
                    <i className="bi bi-file-earmark-zip fs-1" aria-hidden="true" />
                    {file ? (
                      <>
                        <div className="fw-semibold">File selected</div>
                        <div className="small">{file.name}</div>
                      </>
                    ) : (
                      <>
                        <div className="fw-semibold">Drop your file here or click to browse</div>
                        <div className="small text-body-secondary">
                          Accepts .zip export files only
                        </div>
                      </>
                    )}
                    <input
                      ref={input}
                      type="file"
                      accept=".zip,application/zip"
                      hidden
                      aria-label="Backup file"
                      onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                    />
                  </div>
                  <label className="form-label mt-3" htmlFor="dm-duplicates">
                    {hasStore ? (
                      "When an item already exists (same slug, SKU or coupon code)"
                    ) : (
                      <>When an item&apos;s slug already exists</>
                    )}
                  </label>
                  <select
                    id="dm-duplicates"
                    className="form-select"
                    value={duplicates}
                    onChange={(event) => setDuplicates(event.target.value)}
                  >
                    <option value="skip">Skip it (keep what is here)</option>
                    <option value="copy">
                      Import it as a copy with a new slug{hasStore ? " or code" : ""}
                    </option>
                  </select>
                  {hasStore ? (
                    <div className="form-text">
                      Store data: an order whose number is already used is always skipped, and a
                      customer whose email is already here is matched, never duplicated. Wallet
                      lines are only added for new customers, and stock totals are recounted from
                      the warehouse stock.
                    </div>
                  ) : null}
                  {upload ? (
                    <div className="mt-3">
                      <div className="small mb-1">{upload.text}</div>
                      <div
                        className="progress"
                        role="progressbar"
                        aria-label="Upload progress"
                        aria-valuenow={upload.percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="progress-bar progress-bar-striped progress-bar-animated"
                          style={{ width: `${upload.percent}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                  {result ? (
                    <div
                      className={`alert mt-3 ${result.ok ? (result.errors.length ? "alert-warning" : "alert-success") : "alert-danger"}`}
                      role="status"
                    >
                      <div className="fw-semibold">{result.message}</div>
                      {Object.entries(result.bySection).map(([key, row]) => (
                        <div key={key} className="small text-capitalize">
                          {key}: {row.created} new{row.skipped ? `, ${row.skipped} skipped` : ""}
                          {row.failed ? `, ${row.failed} failed` : ""}
                        </div>
                      ))}
                      {result.errors.length ? (
                        <ul className="small mb-0 mt-1">
                          {result.errors.slice(0, 20).map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="text-body-secondary">
                  You can export, but importing needs the Import permission.
                </div>
              )}
            </div>
            {canImport ? (
              <div className="card-footer bg-white">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!file || upload !== null}
                  onClick={importData}
                >
                  <i className="bi bi-cloud-upload me-1" aria-hidden="true" /> Import Data
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}
