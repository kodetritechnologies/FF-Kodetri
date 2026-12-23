"use client";

import { useRef, useState } from "react";
import { CancelButton } from "@/components/admin/cancel-button";
import { FieldNote, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { Modal } from "@/components/admin/modal";
import { uploadImageAction } from "@/lib/cms/upload-action";
import { confirmDialog, toast } from "@/lib/confirm";
import { saveSliderAction } from "./actions";

export interface Slide {
  image: string;
  url: string;
  name: string;
  size: number;
  heading: string;
  description: string;
  link: string;
  alt_text: string;
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function SliderForm({
  slider,
}: {
  slider?: { id: string; name: string; view: string; slides: Slide[] };
}) {
  const [state, action] = useFormAction(saveSliderAction);
  const [name, setName] = useState(slider?.name ?? "");
  const [view, setView] = useState(slider?.view ?? "both");
  const [slides, setSlides] = useState<Slide[]>(slider?.slides ?? []);
  const [uploading, setUploading] = useState(0);
  const [over, setOver] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState({ heading: "", description: "", link: "", alt_text: "" });
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  async function addFiles(list: FileList | File[] | null) {
    const files = Array.from(list ?? []).filter((file) => file.type.startsWith("image/"));
    if (files.length === 0) return;
    setUploading((count) => count + files.length);
    for (const file of files) {
      const data = new FormData();
      data.set("file", file);
      const result = await uploadImageAction(data).catch(() => ({ ok: false, error: "Upload failed." }) as const);
      setUploading((count) => count - 1);
      if (!result.ok || !("file" in result) || !result.file) {
        toast("error", `${file.name}: ${result.error ?? "Upload failed."}`);
        continue;
      }
      const saved = result.file;
      setSlides((current) => [
        ...current,
        { image: saved.id, url: saved.url, name: saved.name, size: saved.size, heading: "", description: "", link: "", alt_text: "" },
      ]);
    }
    if (picker.current) picker.current.value = "";
  }

  function move(from: number, to: number) {
    if (from === to) return;
    setSlides((current) => {
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }

  function openEditor(index: number) {
    const slide = slides[index];
    setDraft({ heading: slide.heading, description: slide.description, link: slide.link, alt_text: slide.alt_text });
    setEditing(index);
  }

  const totalSize = slides.reduce((sum, slide) => sum + slide.size, 0);

  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {slider ? <input type="hidden" name="id" value={slider.id} /> : null}
      <input
        type="hidden"
        name="content"
        value={JSON.stringify(slides.map(({ image, heading, description, link, alt_text }) => ({ image, heading, description, link, alt_text })))}
      />

      <div className="card mb-3">
        <div className="card-body">
          <div className="row g-3">
            <div className="col-md-6">
              <label htmlFor="name" className="form-label">
                Name <span className="text-danger">*</span>
              </label>
              <input id="name" name="name" className={`form-control ${state.fieldErrors?.name ? "is-invalid" : ""}`} placeholder="Slider Name" maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
              <FieldNote state={state} name="name" />
            </div>
            <div className="col-md-6">
              <label htmlFor="view" className="form-label">
                View <span className="text-danger">*</span>
              </label>
              <select id="view" name="view" className="form-select" value={view} onChange={(event) => setView(event.target.value)}>
                <option value="desktop">Desktop</option>
                <option value="mobile">Mobile</option>
                <option value="both">Both</option>
              </select>
              <FieldNote state={state} name="view" />
            </div>
          </div>
        </div>
      </div>

      <div
        className={`dropzone mb-3 ${over ? "is-over" : ""}`}
        role="button"
        tabIndex={0}
        onClick={() => picker.current?.click()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            picker.current?.click();
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          void addFiles(event.dataTransfer.files);
        }}
      >
        <i className="bi bi-cloud-arrow-up fs-1 d-block" aria-hidden="true" />
        {uploading > 0 ? `Uploading ${uploading} image${uploading === 1 ? "" : "s"}...` : "Drag & drop files here or click to upload"}
        <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple className="d-none" onChange={(event) => void addFiles(event.target.files)} />
      </div>

      {slides.length > 0 ? (
        <div className="card mb-3">
          <div className="card-header card-header-dark d-flex flex-wrap align-items-center justify-content-between gap-2">
            <span>Slider Images</span>
            <span className="d-flex gap-2">
              <span className="badge bg-light text-dark">Count: {slides.length}</span>
              <span className="badge bg-light text-dark">Total Size: {formatSize(totalSize)}</span>
            </span>
          </div>
          <div className="card-body">
            {slides.map((slide, index) => (
              <div
                key={slide.image}
                className={`sort-row ${dragIndex === index ? "is-dragging" : ""} ${dropIndex === index && dragIndex !== index ? "is-target" : ""}`}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  setDragIndex(index);
                }}
                onDragOver={(event) => {
                  if (dragIndex === null) return;
                  event.preventDefault();
                  setDropIndex(index);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragIndex !== null) move(dragIndex, index);
                  setDragIndex(null);
                  setDropIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDropIndex(null);
                }}
              >
                <span className="order-dot">{index + 1}</span>
                <i className="bi bi-grip-vertical drag-handle" aria-hidden="true" />
                {/* eslint-disable-next-line @next/next/no-img-element -- uploaded files are served as-is */}
                <img src={slide.url} alt={slide.alt_text} width={50} height={50} className="rounded border" style={{ objectFit: "cover" }} />
                <div className="flex-fill" style={{ minWidth: 0 }}>
                  <div className="fw-semibold text-truncate">{slide.heading || "No heading yet"}</div>
                  <div className="text-body-secondary small text-truncate">
                    Size: {formatSize(slide.size)} · {slide.name}
                  </div>
                </div>
                <div className="d-flex gap-1">
                  <button type="button" className="btn btn-sm btn-ghost-secondary" title="Move up" aria-label="Move up" disabled={index === 0} onClick={() => move(index, index - 1)}>
                    <i className="bi bi-arrow-up" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn btn-sm btn-ghost-secondary" title="Move down" aria-label="Move down" disabled={index === slides.length - 1} onClick={() => move(index, index + 1)}>
                    <i className="bi bi-arrow-down" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn btn-sm btn-ghost-primary" title="Edit" aria-label="Edit" onClick={() => openEditor(index)}>
                    <i className="bi bi-pencil" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost-danger"
                    title="Delete"
                    aria-label="Delete"
                    onClick={async () => {
                      if (await confirmDialog({ title: "Are you sure?", text: "This slide will be removed.", confirmText: "Yes, delete it!", danger: true })) {
                        setSlides((current) => current.filter((_, position) => position !== index));
                      }
                    }}
                  >
                    <i className="bi bi-trash" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="card">
        <div className="card-body d-flex gap-2">
          <SubmitButton>
            <i className="bi bi-check-lg me-1" aria-hidden="true" />
            {slider ? "Update Slider" : "Create Slider"}
          </SubmitButton>
          <CancelButton href="/admin/sliders" />
        </div>
      </div>

      {editing !== null ? (
        <Modal
          title="Edit Slide Content"
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary text-white" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setSlides((current) => current.map((slide, index) => (index === editing ? { ...slide, ...draft } : slide)));
                  setEditing(null);
                }}
              >
                Save
              </button>
            </>
          }
        >
          <div>
            <label htmlFor="slide-heading" className="form-label">
              Heading
            </label>
            <input id="slide-heading" className="form-control" maxLength={200} value={draft.heading} onChange={(event) => setDraft({ ...draft, heading: event.target.value })} />
          </div>
          <div>
            <label htmlFor="slide-description" className="form-label">
              Description
            </label>
            <textarea id="slide-description" className="form-control" rows={3} maxLength={1000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
          </div>
          <div>
            <label htmlFor="slide-link" className="form-label">
              Link
            </label>
            <input id="slide-link" className="form-control" maxLength={500} placeholder="/page or https://..." value={draft.link} onChange={(event) => setDraft({ ...draft, link: event.target.value })} />
          </div>
          <div>
            <label htmlFor="slide-alt" className="form-label">
              Alt Text
            </label>
            <input id="slide-alt" className="form-control" maxLength={200} value={draft.alt_text} onChange={(event) => setDraft({ ...draft, alt_text: event.target.value })} />
          </div>
        </Modal>
      ) : null}
    </form>
  );
}
