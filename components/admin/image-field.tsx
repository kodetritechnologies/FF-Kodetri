"use client";

import { useState } from "react";
import { FileManager, type PickedFile } from "./file-manager";

export interface FieldFile {
  id: string;
  url: string;
  name?: string;
  /** False for files that are not images; they show as a file tile. */
  isImage?: boolean;
}

interface Access {
  canUpload: boolean;
  canDelete: boolean;
  siteUrl: string;
}

/** The media library in a popup, for choosing files. */
export function FilePickerModal({
  multiple,
  imagesOnly,
  access,
  onPick,
  onClose,
}: {
  multiple: boolean;
  imagesOnly: boolean;
  access: Access;
  onPick: (files: PickedFile[]) => void;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop-lite" role="dialog" aria-modal="true" aria-label="File Manager" onKeyDown={(event) => event.key === "Escape" && onClose()}>
      <div className="modal-dialog modal-lg w-100" style={{ maxWidth: 820, margin: 0 }}>
        <div className="modal-content">
          <div className="modal-body p-0">
            <FileManager mode="picker" multiple={multiple} imagesOnly={imagesOnly} canUpload={access.canUpload} canDelete={access.canDelete} siteUrl={access.siteUrl} onSelect={onPick} />
          </div>
          <div className="modal-footer">
            <span className="text-body-secondary small me-auto">Click a file to choose it, double-click to choose and close.</span>
            <button type="button" className="btn btn-secondary text-white" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Form field that picks files from the media library ("Open File Manager").
 * The chosen file ids are submitted in one hidden input named `name`, comma-separated;
 * the value is empty when nothing is chosen.
 */
export function ImageField({
  name,
  initial = [],
  multiple = false,
  imagesOnly = true,
  access,
  buttonLabel = "Open File Manager",
  onChange,
}: {
  name: string;
  initial?: FieldFile[];
  multiple?: boolean;
  imagesOnly?: boolean;
  access: Access;
  buttonLabel?: string;
  /** Told about every change, for forms that keep their own state. */
  onChange?: (files: FieldFile[]) => void;
}) {
  const [files, setFileList] = useState<FieldFile[]>(initial);
  const setFiles = (change: (current: FieldFile[]) => FieldFile[]) => {
    const next = change(files);
    setFileList(next);
    onChange?.(next);
  };
  const [open, setOpen] = useState(false);

  function pick(picked: PickedFile[]) {
    const incoming = picked.map((file) => ({ id: file.id, url: file.url, name: file.name, isImage: file.kind === "image" }));
    setFiles((current) => {
      if (!multiple) return incoming.slice(0, 1);
      return [...current, ...incoming.filter((file) => !current.some((item) => item.id === file.id))];
    });
    setOpen(false);
  }

  return (
    <div>
      <input type="hidden" name={name} value={files.map((file) => file.id).join(",")} />
      {files.length > 0 ? (
        <div className="d-flex flex-wrap gap-3 mb-3">
          {files.map((file) => (
            <div key={file.id} className="picker-thumb">
              {file.isImage === false ? (
                <div className="picker-file">
                  <i className="bi bi-file-earmark fs-3" aria-hidden="true" />
                  {file.name}
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
                <img src={file.url} alt={file.name ?? "Selected image"} />
              )}
              <button type="button" className="picker-remove" aria-label={`Remove ${file.name ?? "image"}`} title="Remove" onClick={() => setFiles((current) => current.filter((item) => item.id !== file.id))}>
                &times;
              </button>
            </div>
          ))}
        </div>
      ) : null}
      <button type="button" className="btn btn-secondary text-white w-100" onClick={() => setOpen(true)}>
        <i className="bi bi-folder me-2" aria-hidden="true" /> {buttonLabel}
      </button>
      <div className="form-text">
        {imagesOnly ? "Supported formats: JPG, PNG, WebP, GIF." : "Choose from the media library."} {multiple ? "(Multiple files allowed)" : ""}
      </div>
      {open ? <FilePickerModal multiple={multiple} imagesOnly={imagesOnly} access={access} onPick={pick} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
