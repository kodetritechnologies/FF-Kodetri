"use client";

import { useRef, useState } from "react";

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 1024 * 1024 ? 1 : 2)} MB`;
}

function UploadWindowIllustration({ uploading }: { uploading: boolean }) {
  return (
    <svg
      viewBox="0 0 180 120"
      className="tz-illus"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="tz-cloud-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#eef2f6" />
        </linearGradient>
        <linearGradient id="tz-arrow-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
        <clipPath id="tz-bar-clip">
          <rect x="14" y="24" width="152" height="3" />
        </clipPath>
        <clipPath id="tz-cloud-stage">
          <rect x="38" y="34" width="104" height="58" rx="8" />
        </clipPath>
      </defs>

      <g className="tz-window">
        {/* Soft card shadow */}
        <rect x="16" y="14" width="152" height="96" rx="7" fill="rgba(15, 23, 42, 0.05)" />
        {/* Browser window card */}
        <rect x="14" y="10" width="152" height="96" rx="7" fill="#ffffff" stroke="#64748b" strokeWidth="1.5" />
        {/* Browser top chrome bar */}
        <path
          d="M14 17a7 7 0 0 1 7-7h138a7 7 0 0 1 7 7v9H14v-9z"
          fill="#edf1f5"
          stroke="#64748b"
          strokeWidth="1.5"
        />
        {/* Subtle progress shimmer on chrome edge when uploading */}
        <g clipPath="url(#tz-bar-clip)">
          <rect className="tz-bar" x="14" y="24" width="60" height="3" fill="#3b82f6" />
        </g>

        {/* Cloud + animated upward arrow */}
        <g clipPath="url(#tz-cloud-stage)">
          <g className="tz-cloud">
            <path
              d="M62 84h55c9.6 0 17.5-7.4 17.5-16.4 0-8.2-6.2-15-14.4-16.1C119.2 40.3 109.7 32 98.2 32c-9.7 0-17.9 6-20.9 14.5-1.5-.6-3.2-.9-4.9-.9-7.8 0-14.2 6.2-14.2 13.8 0 .6 0 1.2.1 1.7-7.4 1.4-12.8 7.5-12.8 14.7C45.5 80.5 52.8 84 62 84z"
              fill="url(#tz-cloud-fill)"
              stroke="#94a3b8"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>

          <g className="tz-arrow">
            <path
              d="M90 50l14 15h-8.5v18h-11V65H76l14-15z"
              fill={uploading ? "#2563eb" : "url(#tz-arrow-fill)"}
            />
          </g>
        </g>
      </g>
    </svg>
  );
}

export function ThemeZipDropzone({
  id = "theme-zip-dropzone",
  files,
  onFilesChange,
  disabled = false,
  uploading = false,
  multiple = true,
}: {
  id?: string;
  files: File[];
  onFilesChange: (next: File[]) => void;
  disabled?: boolean;
  uploading?: boolean;
  multiple?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [warn, setWarn] = useState("");

  const isLocked = disabled || uploading;

  const addFileList = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const incoming = Array.from(list);
    const zips = incoming.filter((f) => f.name.toLowerCase().endsWith(".zip"));
    const skipped = incoming.length - zips.length;
    setWarn(skipped > 0 ? "Only .zip theme archives are supported." : "");
    if (zips.length === 0) return;

    if (!multiple) {
      onFilesChange([zips[0]]);
      return;
    }

    const byKey = new Map<string, File>();
    for (const existing of files) {
      byKey.set(`${existing.name}:${existing.size}`, existing);
    }
    for (const file of zips) {
      byKey.set(`${file.name}:${file.size}`, file);
    }
    onFilesChange([...byKey.values()].slice(0, 10));
  };

  const removeAt = (idx: number) => {
    onFilesChange(files.filter((_, i) => i !== idx));
    if (inputRef.current) inputRef.current.value = "";
  };

  const zoneClasses = [
    "tz-dropzone",
    dragActive ? "is-dragging" : "",
    uploading ? "is-uploading" : "",
    isLocked ? "is-disabled" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <div
        role="button"
        tabIndex={isLocked ? -1 : 0}
        aria-label="Drag and drop theme ZIP files or click to browse"
        onClick={() => {
          if (!isLocked) inputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if (!isLocked && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          if (!isLocked) setDragActive(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isLocked && !dragActive) setDragActive(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setDragActive(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (!isLocked) addFileList(e.dataTransfer?.files ?? null);
        }}
        className={zoneClasses}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept=".zip,application/zip"
          multiple={multiple}
          disabled={isLocked}
          className="visually-hidden"
          onChange={(e) => {
            addFileList(e.target.files);
            e.target.value = "";
          }}
        />
        <UploadWindowIllustration uploading={uploading} />
        <div className="fw-semibold small text-body">
          {uploading
            ? "Uploading theme archive..."
            : dragActive
              ? "Drop .zip theme package here"
              : "Browse file to upload"}
        </div>
        <div className="text-body-secondary mt-1" style={{ fontSize: "0.78rem" }}>
          {uploading ? (
            <span>Unpacking &amp; validating theme files</span>
          ) : (
            <>
              Drag &amp; drop or{" "}
              <span className="text-primary text-decoration-underline">browse</span> · single or multiple
              .zip (max 50 MB)
            </>
          )}
        </div>
      </div>

      {warn ? <div className="small text-danger mt-1">{warn}</div> : null}

      {files.length > 0 ? (
        <div className="d-flex flex-wrap gap-2 mt-2">
          {files.map((file, idx) => (
            <span
              key={`${file.name}:${file.size}`}
              className="badge bg-white text-dark border d-inline-flex align-items-center gap-2 py-1 px-2 fw-normal"
            >
              <i className="bi bi-file-earmark-zip text-primary" aria-hidden="true" />
              <span className="fw-medium">{file.name}</span>
              <span className="text-body-secondary">{formatMb(file.size)}</span>
              {!isLocked ? (
                <button
                  type="button"
                  className="btn-close"
                  style={{ fontSize: "0.6rem" }}
                  aria-label={`Remove ${file.name}`}
                  onClick={() => removeAt(idx)}
                />
              ) : null}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
