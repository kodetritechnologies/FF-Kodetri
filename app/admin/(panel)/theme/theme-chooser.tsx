"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ThemeZipDropzone } from "@/components/theme/theme-zip-dropzone";
import { confirmDialog, toast } from "@/lib/confirm";
import { activateThemeAction, deleteThemeAction, importThemeSampleAction } from "./actions";

export interface ThemeCard {
  id: string;
  name: string;
  version: string;
  author: string;
  sections: number;
  uploaded?: boolean;
  starter?: boolean;
  approvalStatus?: "pending" | "approved" | "rejected";
  categories?: string[];
  locationLabel?: string;
  /** What "Import sample content" adds; null when the theme has no sample.json. */
  sample: { pages: string[]; menus: string[] } | null;
}

/** Theme Setting → Installed Themes: upload ZIP packages, activate a theme or built-in design, import sample content, or remove uploaded themes. */
export function ThemeChooser({
  themes,
  categories = [],
  active,
  readOnly,
  canImport,
  uploadFolderHint,
}: {
  themes: ThemeCard[];
  categories?: Array<{ id: string; name: string }>;
  active: string | null;
  readOnly: boolean;
  canImport: boolean;
  uploadFolderHint?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [overwrite, setOverwrite] = useState(false);

  const run = async (key: string, task: () => Promise<{ ok: boolean; message: string }>) => {
    setBusy(key);
    const result = await task().catch(() => ({ ok: false, message: "Something went wrong. Please try again." }));
    setBusy("");
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) router.refresh();
  };

  const activate = async (theme: ThemeCard | null) => {
    const sure = await confirmDialog({
      title: theme ? `Activate "${theme.name}"?` : "Use the built-in design?",
      text: "The website changes its look at once. Pages, menus, products and settings are kept.",
      confirmText: "Yes, activate",
    });
    if (sure) await run(theme ? `a:${theme.id}` : "a:", () => activateThemeAction(theme?.id ?? ""));
  };

  const importSample = async (theme: ThemeCard) => {
    const sample = theme.sample!;
    const sure = await confirmDialog({
      title: `Import the sample content of "${theme.name}"?`,
      text: `Adds the pages ${sample.pages.join(", ") || "(none)"} and the menus ${sample.menus.join(", ") || "(none)"}. Pages whose address is taken and menus that exist already are left as they are.`,
      confirmText: "Yes, import",
    });
    if (sure) await run(`s:${theme.id}`, () => importThemeSampleAction(theme.id));
  };

  const removeTheme = async (theme: ThemeCard) => {
    const sure = await confirmDialog({
      title: `Remove "${theme.name}"?`,
      text:
        active === theme.id && !theme.starter
          ? "This uploaded theme is active right now. Removing it will switch the site back to the built-in design."
          : "This removes the website's uploaded theme folder permanently.",
      confirmText: "Yes, remove",
      danger: true,
    });
    if (sure) await run(`d:${theme.id}`, () => deleteThemeAction(theme.id));
  };

  const handleUpload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (files.length === 0) {
      toast("error", "Drop or choose one or more .zip theme archives to upload.");
      return;
    }
    if (!categoryId) {
      toast("error", "Please select a theme category before uploading.");
      return;
    }

    const body = new FormData();
    for (const file of files) {
      body.append("themes", file);
    }
    body.append("categoryIds", categoryId);
    if (overwrite) body.set("overwrite", "true");

    setUploading(true);
    try {
      const response = await fetch("/api/admin/themes/upload", { method: "POST", body });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        errors?: string[];
      };
      if (data.ok || response.ok) {
        toast("success", data.message || "Theme(s) uploaded.");
        setFiles([]);
        setCategoryId("");
        router.refresh();
      } else {
        toast("error", data.message || data.errors?.join(" ") || "Theme upload failed.");
      }
    } catch {
      toast("error", "Upload request failed.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="card mb-4" data-testid="theme-chooser">
      <div className="card-header card-header-dark d-flex flex-wrap justify-content-between align-items-center gap-2">
        <span className="fw-semibold">Installed Themes</span>
        {uploadFolderHint ? (
          <code className="small bg-dark bg-opacity-25 text-white px-2 py-1 rounded">
            {uploadFolderHint}/&lt;theme&gt;
          </code>
        ) : null}
      </div>

      {!readOnly ? (
        <form onSubmit={handleUpload} className="p-3 bg-light border-bottom">
          <div className="row g-3 align-items-end">
            <div className="col-md-6">
              <label htmlFor="theme-zip-input" className="form-label small fw-semibold mb-1">
                Upload Themes (.zip — Drag &amp; Drop single or multiple)
              </label>
              <ThemeZipDropzone
                id="theme-zip-input"
                files={files}
                onFilesChange={setFiles}
                disabled={uploading}
                uploading={uploading}
              />
            </div>
            <div className="col-md-6 d-flex flex-column justify-content-between gap-2">
              <div>
                <label htmlFor="theme-category-input" className="form-label small fw-semibold mb-1">
                  Category <span className="text-danger">*</span>
                </label>
                <div className="input-group">
                  <span className="input-group-text bg-white text-body-secondary">
                    <i className="bi bi-tag" aria-hidden="true" />
                  </span>
                  <select
                    id="theme-category-input"
                    className="form-select"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    disabled={uploading || categories.length === 0}
                    required
                  >
                    <option value="">
                      {categories.length === 0 ? "No categories available yet" : "Select Category"}
                    </option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-text small mb-0">
                  Uploaded themes require Super Admin approval before activation.
                </div>
              </div>
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div className="form-check m-0">
                  <input
                    id="theme-overwrite"
                    type="checkbox"
                    className="form-check-input"
                    checked={overwrite}
                    onChange={(e) => setOverwrite(e.target.checked)}
                    disabled={uploading}
                  />
                  <label htmlFor="theme-overwrite" className="form-check-label small">
                    Overwrite existing
                  </label>
                </div>
                <button
                  type="submit"
                  className="btn btn-sm btn-primary px-3"
                  disabled={uploading || files.length === 0}
                >
                  {uploading ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <i className="bi bi-upload me-1" aria-hidden="true" />
                      Upload{files.length > 1 ? ` (${files.length})` : ""}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
          <div className="form-text mt-1 mb-0">
            Each ZIP must contain <code>theme.json</code> (at its root or inside one top-level folder) and is extracted to{" "}
            <code>{uploadFolderHint || "public/uploads/theme/<adminId>/<websiteId>"}/&lt;theme-name&gt;</code>.
          </div>
        </form>
      ) : null}

      <ul className="list-group list-group-flush">
        <li className="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2" data-testid="theme-builtin">
          <div>
            <div className="fw-semibold">
              Built-in design {active === null ? <span className="badge bg-success ms-1">Active</span> : null}
            </div>
            <div className="small text-body-secondary">The website&apos;s own look, made with the visual page editor.</div>
          </div>
          {active !== null && !readOnly ? (
            <button type="button" className="btn btn-sm btn-outline-primary" disabled={busy !== ""} onClick={() => activate(null)}>
              {busy === "a:" ? "Switching..." : "Use built-in design"}
            </button>
          ) : null}
        </li>
        {themes.map((theme) => {
          const status = theme.approvalStatus ?? "approved";
          const isApproved = status === "approved";
          return (
            <li key={theme.id} className="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2" data-testid={`theme-${theme.id}`}>
              <div>
                <div className="fw-semibold d-flex flex-wrap align-items-center gap-1">
                  <span>{theme.name}</span>
                  <span className="small text-body-secondary fw-normal">v{theme.version}</span>
                  {active === theme.id ? <span className="badge bg-success">Active</span> : null}
                  {theme.uploaded ? <span className="badge bg-info text-dark">Uploaded</span> : null}
                  {status === "pending" ? (
                    <span className="badge bg-warning text-dark">Pending Approval</span>
                  ) : status === "rejected" ? (
                    <span className="badge bg-danger">Rejected</span>
                  ) : null}
                  {(theme.categories ?? []).map((catName) => (
                    <span key={catName} className="badge bg-light text-dark border">
                      {catName}
                    </span>
                  ))}
                </div>
                <div className="small text-body-secondary">
                  <code>{theme.locationLabel ?? `themes/${theme.id}`}</code> · {theme.sections} section{theme.sections === 1 ? "" : "s"}
                  {theme.author ? ` · by ${theme.author}` : ""}
                  {status === "pending" ? " · Awaiting Super Admin approval" : status === "rejected" ? " · Rejected by Super Admin" : ""}
                </div>
              </div>
              <div className="d-flex flex-wrap gap-2">
                {isApproved && theme.sample && canImport ? (
                  <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy !== ""} onClick={() => importSample(theme)}>
                    {busy === `s:${theme.id}` ? "Importing..." : "Import sample content"}
                  </button>
                ) : null}
                {isApproved && active !== theme.id && !readOnly ? (
                  <button type="button" className="btn btn-sm btn-primary" disabled={busy !== ""} onClick={() => activate(theme)}>
                    {busy === `a:${theme.id}` ? "Activating..." : "Activate"}
                  </button>
                ) : null}
                {theme.uploaded && !readOnly ? (
                  <button type="button" className="btn btn-sm btn-outline-danger" disabled={busy !== ""} onClick={() => removeTheme(theme)}>
                    {busy === `d:${theme.id}` ? "Removing..." : "Delete"}
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
        {!themes.length ? (
          <li className="list-group-item small text-body-secondary">
            No theme folders found. Upload a theme ZIP above to get started.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
