"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { superDeleteThemeAction } from "@/app/super-admin/(panel)/actions";
import { ThemeZipDropzone } from "@/components/theme/theme-zip-dropzone";

export function ThemeUploadCard({
  categories = [],
}: {
  categories?: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [overwrite, setOverwrite] = useState(true);
  const [categoryId, setCategoryId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(null), 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const handleUpload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (files.length === 0) {
      setStatus({ ok: false, message: "Drop or choose one or more .zip theme archives to upload." });
      return;
    }
    if (!categoryId) {
      setStatus({ ok: false, message: "Please select a theme category before uploading." });
      return;
    }

    const body = new FormData();
    for (const file of files) {
      body.append("themes", file);
    }
    if (overwrite) body.set("overwrite", "true");
    body.append("categoryIds", categoryId);

    setUploading(true);
    setStatus(null);
    try {
      const response = await fetch("/api/super-admin/themes/upload", { method: "POST", body });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        errors?: string[];
      };
      if (data.ok || response.ok) {
        setStatus({ ok: true, message: data.message || "Theme(s) uploaded." });
        setFiles([]);
        setCategoryId("");
        router.refresh();
      } else {
        setStatus({
          ok: false,
          message: data.message || data.errors?.join(" ") || "Theme upload failed.",
        });
      }
    } catch {
      setStatus({ ok: false, message: "Upload request failed." });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="card mb-4">
      <div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
        <span className="fw-semibold">Upload Themes (.zip)</span>
      </div>
      <form onSubmit={handleUpload} className="card-body">
        <div className="row g-3 align-items-stretch">
          <div className="col-lg-6">
            <label htmlFor="super-theme-zip" className="form-label small fw-semibold mb-1">
              Theme Package (.zip — Drag &amp; Drop single or multiple)
            </label>
            <ThemeZipDropzone
              id="super-theme-zip"
              files={files}
              onFilesChange={setFiles}
              disabled={uploading}
              uploading={uploading}
            />
          </div>

          <div className="col-lg-6 d-flex flex-column justify-content-between gap-3">
            <div>
              <div className="d-flex justify-content-between align-items-center mb-1">
                <label htmlFor="super-theme-category" className="form-label small fw-semibold mb-0">
                  Category <span className="text-danger">*</span>
                </label>
                <Link href="/super-admin/categories?type=theme" className="small text-decoration-none">
                  + Add Category
                </Link>
              </div>
              <div className="input-group">
                <span className="input-group-text bg-white text-body-secondary">
                  <i className="bi bi-tag" aria-hidden="true" />
                </span>
                <select
                  id="super-theme-category"
                  className="form-select"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  disabled={uploading || categories.length === 0}
                  required
                >
                  <option value="">
                    {categories.length === 0 ? "No categories yet — add one first" : "Select Category"}
                  </option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-text small mb-0">
                Required so this theme appears under the matching category during website registration.
              </div>
            </div>

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-1">
              <div className="form-check m-0">
                <input
                  id="super-theme-overwrite"
                  type="checkbox"
                  className="form-check-input"
                  checked={overwrite}
                  onChange={(e) => setOverwrite(e.target.checked)}
                  disabled={uploading}
                />
                <label htmlFor="super-theme-overwrite" className="form-check-label small">
                  Overwrite existing
                </label>
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-sm px-3"
                disabled={uploading || files.length === 0}
              >
                {uploading ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <i className="bi bi-cloud-upload me-1" aria-hidden="true" />
                    Upload Theme{files.length > 1 ? `s (${files.length})` : ""}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
        {status ? (
          <div
            className={`alert ${status.ok ? "alert-success" : "alert-danger"} py-2 px-3 small mt-3 mb-0`}
            role={status.ok ? "status" : "alert"}
          >
            {status.message}
          </div>
        ) : null}
      </form>
    </div>
  );
}

export function ThemeDeleteButton({
  themeId,
  activeCount,
}: {
  themeId: string;
  activeCount: number;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button
        type="button"
        className="btn btn-outline-danger btn-sm"
        onClick={() => setConfirming(true)}
        disabled={pending}
      >
        Delete
      </button>
    );
  }

  return (
    <div className="d-flex flex-wrap align-items-center gap-2">
      <button
        type="button"
        className="btn btn-danger btn-sm"
        disabled={pending}
        onClick={() => {
          const fd = new FormData();
          fd.set("themeId", themeId);
          startTransition(async () => {
            await superDeleteThemeAction(fd);
            setConfirming(false);
          });
        }}
      >
        {pending ? "Deleting..." : activeCount > 0 ? "Confirm Delete" : "Confirm"}
      </button>
      <button
        type="button"
        className="btn btn-outline-secondary btn-sm"
        disabled={pending}
        onClick={() => setConfirming(false)}
      >
        Cancel
      </button>
    </div>
  );
}
