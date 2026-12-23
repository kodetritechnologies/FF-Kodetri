"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { confirmDialog, toast } from "@/lib/confirm";
import { deleteFilesAction, listFilesAction } from "@/lib/files-actions";

// Kept in step with lib/files.ts, which does the real check on the server.
const ACCEPT =
  "image/jpeg,image/png,image/gif,image/webp,application/pdf,text/plain,text/csv,.doc,.docx,.xls,.xlsx,video/mp4,video/webm,audio/mpeg,audio/wav,audio/ogg";
const ACCEPTED = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
]);
const MAX_FILES = 11;
const MAX_BYTES = 25 * 1024 * 1024;

export interface PickedFile {
  id: string;
  name: string;
  path: string;
  url: string;
  mime: string;
  kind: "image" | "video" | "audio" | "document";
  size: number;
  createdAt: string;
}

interface Folder {
  name: string;
  path: string;
  count: number;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function todayFolder(): string {
  const now = new Date();
  return `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${String(now.getDate()).padStart(2, "0")}`;
}

const isDateFolder = (folder: string) => /^\d{4}\/\d{2}\/\d{2}$/.test(folder);

function fileIcon(file: PickedFile): string {
  if (file.kind === "video") return "file-earmark-play";
  if (file.kind === "audio") return "file-earmark-music";
  if (file.mime === "application/pdf") return "file-earmark-pdf";
  if (/sheet|excel|csv/.test(file.mime)) return "file-earmark-spreadsheet";
  if (/word/.test(file.mime)) return "file-earmark-word";
  return "file-earmark-text";
}

function Thumb({ file }: { file: PickedFile }) {
  return file.kind === "image" ? (
    // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
    <img src={file.url} alt="" className="fm-thumb" loading="lazy" />
  ) : (
    <i className={`bi bi-${fileIcon(file)} fm-icon d-block`} aria-hidden="true" />
  );
}

/**
 * The media library: browse date folders, search, upload, preview, copy link and delete.
 * In "picker" mode it is used inside a popup to choose files for a form field.
 */
export function FileManager({
  mode,
  multiple = mode === "manage",
  imagesOnly = false,
  canUpload,
  canDelete,
  siteUrl,
  onSelect,
}: {
  mode: "manage" | "picker";
  multiple?: boolean;
  /** Picker only: files that are not images cannot be chosen. */
  imagesOnly?: boolean;
  canUpload: boolean;
  canDelete: boolean;
  /** Public address of the site, used by "Copy Link". */
  siteUrl: string;
  onSelect?: (files: PickedFile[]) => void;
}) {
  const [folder, setFolder] = useState("");
  const [folders, setFolders] = useState<Folder[]>([]);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"list" | "grid">("grid");
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<PickedFile | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [copied, setCopied] = useState("");
  const ticket = useRef(0);

  const load = useCallback(async (nextFolder: string, nextPage: number, term: string) => {
    const mine = ++ticket.current;
    setLoading(true);
    setError("");
    const result = await listFilesAction({ folder: nextFolder, page: nextPage, search: term }).catch(() => null);
    // A newer request has started; drop this answer.
    if (mine !== ticket.current) return;
    setLoading(false);
    if (!result || !result.ok) {
      setError(result?.error || "Failed to fetch data.");
      return;
    }
    const listing = result.listing;
    setPage(listing.page);
    setHasMore(listing.hasMore);
    if (nextPage === 1) {
      setFolders(listing.folders);
      setFiles(listing.files);
    } else {
      setFiles((current) => [...current, ...listing.files.filter((file) => !current.some((item) => item.id === file.id))]);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restores the saved view after hydration
    if (localStorage.getItem("fileManagerView") === "list") setView("list");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the listing for the current folder/search
    void load(folder, 1, search);
  }, [folder, search, load]);

  // Search after a pause in typing, from two characters on.
  useEffect(() => {
    const term = searchText.trim();
    const timer = window.setTimeout(() => setSearch(term.length >= 2 ? term : ""), 400);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  function open(path: string) {
    setSelected([]);
    setSearchText("");
    setSearch("");
    setFolder(path);
  }

  function toggleView() {
    const next = view === "grid" ? "list" : "grid";
    setView(next);
    try {
      localStorage.setItem("fileManagerView", next);
    } catch {}
  }

  const selectable = (file: PickedFile) => !(mode === "picker" && imagesOnly && file.kind !== "image");

  function toggle(file: PickedFile) {
    if (!selectable(file)) return;
    setSelected((current) => {
      if (current.includes(file.id)) return current.filter((id) => id !== file.id);
      return multiple ? [...current, file.id] : [file.id];
    });
  }

  function confirmSelection(ids = selected) {
    const chosen = files.filter((file) => ids.includes(file.id) && selectable(file));
    if (chosen.length > 0) onSelect?.(chosen);
  }

  async function remove(ids: string[]) {
    const names = files.filter((file) => ids.includes(file.id));
    const yes = await confirmDialog({
      title: "Delete Item(s)",
      text: `Are you sure you want to delete ${names.length === 1 ? `"${names[0].name}"` : `${names.length} items`}? This action cannot be undone.`,
      confirmText: "Delete",
      danger: true,
    });
    if (!yes) return;
    const result = await deleteFilesAction(ids).catch(() => null);
    if (!result?.ok || !result.outcome) {
      toast("error", result?.error || "The files could not be deleted.");
      return;
    }
    const { deleted, failed } = result.outcome;
    setFiles((current) => current.filter((file) => !deleted.includes(file.id)));
    setSelected((current) => current.filter((id) => !deleted.includes(id)));
    if (failed.length > 0) {
      toast("error", `Could not delete ${failed.length} item(s): ${failed.map((item) => `${item.name} (${item.reason})`).join(", ")}`);
    } else {
      toast("success", `${deleted.length} item(s) deleted.`);
    }
  }

  async function copyLink(file: PickedFile) {
    try {
      await navigator.clipboard.writeText(`${siteUrl}${file.url}`);
      setCopied(file.id);
      window.setTimeout(() => setCopied(""), 1500);
    } catch {
      toast("error", "The link could not be copied.");
    }
  }

  const crumbs = folder ? folder.split("/") : [];
  const inDateFolder = isDateFolder(folder);
  const today = todayFolder();
  const allSelected = files.length > 0 && files.every((file) => selected.includes(file.id));
  const showChecks = mode === "manage" && canDelete;

  const actions = (file: PickedFile) => (
    <>
      {file.kind !== "document" || file.mime === "application/pdf" ? (
        <button type="button" className="fm-icon-btn" title="Preview" aria-label={`Preview ${file.name}`} onClick={(event) => { event.stopPropagation(); setPreview(file); }}>
          <i className="bi bi-eye" aria-hidden="true" />
        </button>
      ) : null}
      <button type="button" className="fm-icon-btn" title={copied === file.id ? "Copied!" : "Copy Link"} aria-label={`Copy link of ${file.name}`} onClick={(event) => { event.stopPropagation(); void copyLink(file); }}>
        <i className={`bi bi-${copied === file.id ? "check-lg" : "copy"}`} aria-hidden="true" />
      </button>
      {mode === "manage" ? (
        <a className="fm-icon-btn d-inline-flex align-items-center justify-content-center" title="Download" aria-label={`Download ${file.name}`} href={file.url} download={file.name} onClick={(event) => event.stopPropagation()}>
          <i className="bi bi-download" aria-hidden="true" />
        </a>
      ) : null}
      {canDelete ? (
        <button type="button" className="fm-icon-btn text-danger" title="Delete" aria-label={`Delete ${file.name}`} onClick={(event) => { event.stopPropagation(); void remove([file.id]); }}>
          <i className="bi bi-trash" aria-hidden="true" />
        </button>
      ) : null}
    </>
  );

  return (
    <div className={`fm ${mode === "manage" ? "fm-page" : ""}`}>
      <div className="fm-head">
        <span className="fm-title">
          <i className="bi bi-arrows-move me-2" aria-hidden="true" />
          Media Library / File Manager
        </span>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <button type="button" className="btn btn-sm btn-light" title={view === "grid" ? "List view" : "Grid view"} aria-label={view === "grid" ? "Switch to list view" : "Switch to grid view"} onClick={toggleView}>
            <i className={`bi bi-${view === "grid" ? "list-ul" : "grid-3x3-gap"}`} aria-hidden="true" />
          </button>
          {!inDateFolder && canUpload ? (
            <button type="button" className="btn btn-sm btn-success text-white" title="Navigate to today's folder to upload files" onClick={() => open(today)}>
              <i className="bi bi-calendar-event me-1" aria-hidden="true" /> Today&apos;s Folder
            </button>
          ) : null}
          {canUpload ? (
            <button
              type="button"
              className="btn btn-sm btn-warning"
              disabled={!inDateFolder}
              title={inDateFolder ? "Upload files to this folder" : `Uploads only allowed in date folders (YYYY/MM/DD). Navigate to: ${today}`}
              onClick={() => setUploadOpen(true)}
            >
              <i className="bi bi-upload me-1" aria-hidden="true" /> Upload
            </button>
          ) : null}
          {mode === "picker" && selected.length > 0 ? (
            <button type="button" className="btn btn-sm btn-primary border-white" onClick={() => confirmSelection()}>
              Select
            </button>
          ) : null}
        </div>
      </div>

      <div className="fm-bar">
        <nav className="fm-crumbs" aria-label="Folder">
          {search ? (
            <span>
              <i className="bi bi-search me-1" aria-hidden="true" /> Search results for &quot;{search}&quot;
            </span>
          ) : (
            <>
              {crumbs.length === 0 ? <span>Home</span> : <button type="button" onClick={() => open("")}>Home</button>}
              {crumbs.map((part, index) => {
                const path = crumbs.slice(0, index + 1).join("/");
                return (
                  <span key={path}>
                    {" / "}
                    {index === crumbs.length - 1 ? <span>{part}</span> : <button type="button" onClick={() => open(path)}>{part}</button>}
                  </span>
                );
              })}
            </>
          )}
        </nav>
        <input
          type="search"
          className="form-control form-control-sm"
          style={{ width: 240 }}
          placeholder="Search files..."
          aria-label="Search files"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
        />
      </div>

      {showChecks && selected.length > 0 ? (
        <div className="fm-bar">
          <label className="d-flex align-items-center gap-2 mb-0">
            <input type="checkbox" className="form-check-input mt-0" checked={allSelected} onChange={() => setSelected(allSelected ? [] : files.map((file) => file.id))} />
            <span>{selected.length} items selected</span>
          </label>
          <button type="button" className="btn btn-sm btn-danger text-white" onClick={() => remove(selected)}>
            <i className="bi bi-trash me-1" aria-hidden="true" /> Delete Selected
          </button>
        </div>
      ) : null}

      <div className="fm-body" aria-busy={loading}>
        {error ? (
          <div className="alert alert-danger" role="alert">
            Error: {error}
          </div>
        ) : null}

        {!error && !loading && folders.length === 0 && files.length === 0 ? (
          <div className="text-center text-body-secondary py-5">
            <i className="bi bi-file-earmark-plus d-block mb-2" style={{ fontSize: "2.5rem" }} aria-hidden="true" />
            {search ? `No files match "${search}".` : "This folder is empty."}
          </div>
        ) : null}

        {view === "grid" ? (
          <div className="fm-grid">
            {folders.map((item) => (
              <button type="button" key={item.path} className="fm-card" onClick={() => open(item.path)} title={`${item.count} file(s)`}>
                <i className="bi bi-folder-fill fm-icon d-block text-warning" aria-hidden="true" />
                <span className="fm-name">{item.name}</span>
              </button>
            ))}
            {files.map((file) => {
              const isSelected = selected.includes(file.id);
              return (
                <div
                  key={file.id}
                  className={`fm-card ${isSelected ? "is-selected" : ""} ${selectable(file) ? "" : "is-disabled"}`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  title={selectable(file) ? file.name : "Only images can be chosen here"}
                  onClick={() => toggle(file)}
                  onDoubleClick={() => mode === "picker" && selectable(file) && confirmSelection([file.id])}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      toggle(file);
                    }
                  }}
                >
                  {showChecks ? <input type="checkbox" className="form-check-input fm-check" checked={isSelected} readOnly tabIndex={-1} aria-hidden="true" /> : null}
                  <div className="fm-actions">{actions(file)}</div>
                  <Thumb file={file} />
                  <span className="fm-name">{file.name}</span>
                  <span className="d-block text-body-secondary" style={{ fontSize: "0.72rem" }}>
                    {formatSize(file.size)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div>
            {folders.map((item) => (
              <div key={item.path} className="fm-row" role="button" tabIndex={0} onClick={() => open(item.path)} onKeyDown={(event) => event.key === "Enter" && open(item.path)}>
                <i className="bi bi-folder-fill fm-icon text-warning" aria-hidden="true" />
                <div className="flex-grow-1">
                  <div className="fw-medium">{item.name}</div>
                  <div className="text-body-secondary small">{item.count} file(s)</div>
                </div>
              </div>
            ))}
            {files.map((file) => {
              const isSelected = selected.includes(file.id);
              return (
                <div
                  key={file.id}
                  className={`fm-row ${isSelected ? "is-selected" : ""} ${selectable(file) ? "" : "is-disabled"}`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  onClick={() => toggle(file)}
                  onDoubleClick={() => mode === "picker" && selectable(file) && confirmSelection([file.id])}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      toggle(file);
                    }
                  }}
                >
                  {showChecks ? <input type="checkbox" className="form-check-input mt-0" checked={isSelected} readOnly tabIndex={-1} aria-hidden="true" /> : null}
                  <Thumb file={file} />
                  <div className="flex-grow-1" style={{ minWidth: 0 }}>
                    <div className="fw-medium text-truncate">{file.name}</div>
                    <div className="text-body-secondary small">{formatSize(file.size)}</div>
                  </div>
                  <div className="text-body-secondary small d-none d-md-block text-nowrap">
                    {new Date(file.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </div>
                  <div className="d-flex gap-1">{actions(file)}</div>
                </div>
              );
            })}
          </div>
        )}

        {loading ? (
          <div className="text-center py-3">
            <span className="spinner-border text-primary" role="status" aria-label="Loading" />
          </div>
        ) : null}
        {hasMore && !loading ? (
          <div className="text-center mt-3">
            <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => load(folder, page + 1, search)}>
              Load More
            </button>
          </div>
        ) : null}
      </div>

      {preview ? (
        <div className="fm-overlay" role="dialog" aria-modal="true" aria-label={`Preview of ${preview.name}`} onClick={() => setPreview(null)}>
          <div className="fm-panel" onClick={(event) => event.stopPropagation()}>
            <div className="d-flex justify-content-between align-items-center border-bottom px-3 py-2">
              <span className="fw-semibold text-truncate">{preview.name}</span>
              <button type="button" className="btn-close" aria-label="Close" onClick={() => setPreview(null)} />
            </div>
            <div className="p-3 text-center">
              {preview.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
                <img src={preview.url} alt={preview.name} className="img-fluid rounded" />
              ) : preview.kind === "video" ? (
                <video src={preview.url} controls className="w-100" />
              ) : preview.kind === "audio" ? (
                <audio src={preview.url} controls className="w-100" />
              ) : preview.mime === "application/pdf" ? (
                <iframe src={preview.url} title={preview.name} style={{ width: "100%", height: "60vh", border: 0 }} />
              ) : (
                <p className="text-body-secondary mb-0">Preview for this file type is not supported.</p>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {uploadOpen ? (
        <UploadPanel
          folder={folder}
          onClose={() => setUploadOpen(false)}
          onDone={() => {
            setUploadOpen(false);
            void load(folder, 1, "");
          }}
        />
      ) : null}
    </div>
  );
}

function UploadPanel({ folder, onClose, onDone }: { folder: string; onClose: () => void; onDone: () => void }) {
  const [chosen, setChosen] = useState<File[]>([]);
  const [refused, setRefused] = useState<string[]>([]);
  const [serverRefused, setServerRefused] = useState<Array<{ name: string; reason: string }>>([]);
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  function add(list: FileList | null) {
    if (!list) return;
    const good: File[] = [];
    const bad: string[] = [];
    for (const file of Array.from(list)) {
      if (!ACCEPTED.has(file.type)) bad.push(`${file.name} (disallowed file type)`);
      else if (file.size > MAX_BYTES) bad.push(`${file.name} (larger than 25 MB)`);
      else good.push(file);
    }
    setChosen((current) => {
      const merged = [...current];
      for (const file of good) {
        if (!merged.some((item) => item.name === file.name && item.size === file.size)) merged.push(file);
      }
      if (merged.length > MAX_FILES) bad.push(`Only the first ${MAX_FILES} files are kept`);
      return merged.slice(0, MAX_FILES);
    });
    setRefused(bad);
    setServerRefused([]);
    setError("");
  }

  function upload() {
    const data = new FormData();
    data.set("folder", folder);
    for (const file of chosen) data.append("files", file);

    const request = new XMLHttpRequest();
    request.open("POST", "/api/admin/files");
    request.responseType = "json";
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => {
      setProgress(null);
      setError("The upload failed. Check your connection and try again.");
    };
    request.onload = () => {
      setProgress(null);
      const body = request.response as { ok?: boolean; data?: { uploaded: unknown[]; rejected: Array<{ name: string; reason: string }> }; error?: { message?: string } } | null;
      if (!body?.ok || !body.data) {
        setError(body?.error?.message || "The upload failed.");
        return;
      }
      if (body.data.rejected.length > 0) {
        // Keep the panel open so the person can see what was refused.
        setServerRefused(body.data.rejected);
        setChosen([]);
        if (body.data.uploaded.length > 0) toast("success", `${body.data.uploaded.length} file(s) uploaded.`);
        return;
      }
      toast("success", `${body.data.uploaded.length} file(s) uploaded.`);
      onDone();
    };
    setProgress(0);
    setError("");
    request.send(data);
  }

  const total = chosen.reduce((sum, file) => sum + file.size, 0);
  const busy = progress !== null;

  return (
    <div className="fm-overlay" role="dialog" aria-modal="true" aria-label="Upload Files">
      <div className="fm-panel">
        <div className="d-flex justify-content-between align-items-center border-bottom px-3 py-2">
          <span className="fw-semibold">Upload Files</span>
          <button type="button" className="btn-close" aria-label="Close" disabled={busy} onClick={serverRefused.length > 0 ? onDone : onClose} />
        </div>
        <div className="p-3">
          <div
            className={`fm-drop ${over ? "is-over" : ""}`}
            role="button"
            tabIndex={0}
            onClick={() => picker.current?.click()}
            onKeyDown={(event) => event.key === "Enter" && picker.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setOver(false);
              add(event.dataTransfer.files);
            }}
          >
            <i className="bi bi-cloud-arrow-up d-block" style={{ fontSize: "2rem" }} aria-hidden="true" />
            <div>
              <strong>Click to select files</strong> or drag and drop
            </div>
            <div className="text-body-secondary small">Images, PDF, CSV, text, Word and Excel files, MP4/WebM video and MP3/WAV/OGG audio. Up to 25 MB each.</div>
            <input ref={picker} type="file" multiple accept={ACCEPT} className="visually-hidden" aria-label="Choose files" onChange={(event) => { add(event.target.files); event.target.value = ""; }} />
          </div>

          {chosen.length > 0 ? (
            <div className="mt-3">
              <ul className="list-unstyled small mb-1" style={{ maxHeight: 128, overflowY: "auto" }}>
                {chosen.map((file) => (
                  <li key={file.name + file.size} className="d-flex justify-content-between gap-2">
                    <span className="text-truncate">{file.name}</span>
                    <span className="text-body-secondary text-nowrap">({formatSize(file.size)})</span>
                  </li>
                ))}
              </ul>
              <div className="fw-semibold small">Total to Upload: {formatSize(total)}</div>
            </div>
          ) : null}

          {refused.length > 0 ? (
            <div className="alert alert-warning small mt-3 mb-0" role="alert">
              Some files were rejected:
              <ul className="mb-0 ps-3">
                {refused.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {serverRefused.length > 0 ? (
            <div className="alert alert-danger small mt-3 mb-0" role="alert">
              Some files were rejected by the server:
              <ul className="mb-0 ps-3">
                {serverRefused.map((item) => (
                  <li key={item.name}>
                    {item.name} ({item.reason})
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {error ? (
            <div className="alert alert-danger small mt-3 mb-0" role="alert">
              Error: {error}
            </div>
          ) : null}
          {busy ? (
            <div className="progress mt-3" role="progressbar" aria-label="Upload progress" aria-valuenow={progress ?? 0} aria-valuemin={0} aria-valuemax={100}>
              <div className="progress-bar progress-bar-striped progress-bar-animated" style={{ width: `${Math.max(progress ?? 0, 5)}%` }}>
                {progress}%
              </div>
            </div>
          ) : null}
        </div>
        <div className="d-flex justify-content-end gap-2 border-top px-3 py-2">
          <button type="button" className="btn btn-secondary text-white" disabled={busy} onClick={serverRefused.length > 0 ? onDone : onClose}>
            {serverRefused.length > 0 ? "Close" : "Cancel"}
          </button>
          <button type="button" className="btn btn-primary" disabled={busy || chosen.length === 0} onClick={upload}>
            Upload
          </button>
        </div>
      </div>
    </div>
  );
}
