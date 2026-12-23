"use client";

import { useState } from "react";
import { FilePickerModal } from "@/components/admin/image-field";
import type { ListItem, PropValue } from "@/lib/builder/types";
import { hrefKey, type ThemeField } from "@/lib/theme/types";
import { themeUrl } from "@/lib/theme/url";

export interface FileAccess {
  canUpload: boolean;
  canDelete: boolean;
  siteUrl: string;
}

interface Props {
  fields: ThemeField[];
  values: Record<string, PropValue>;
  onChange: (name: string, value: PropValue) => void;
  idPrefix: string;
  access: FileAccess;
  readOnly?: boolean;
  /** Sliders from CMS → Slider, for slider fields. */
  sliders?: Array<{ slug: string; name: string }>;
  /** Forms from Form Builder, for form fields. */
  forms?: Array<{ slug: string; name: string }>;
}

/** An image or background field with a File Manager button. */
function ImagePicker({
  id,
  label,
  value,
  onChange,
  access,
  readOnly,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  access: FileAccess;
  readOnly?: boolean;
}) {
  const [picking, setPicking] = useState(false);
  return (
    <div>
      <div className="form-label small fw-semibold mb-1">{label}</div>
      <div className="d-flex align-items-center gap-2">
        {value ? (
          <div className="picker-thumb">
            {/* eslint-disable-next-line @next/next/no-img-element -- media library or theme file */}
            <img src={themeUrl(value)} alt="" style={{ width: 64, height: 64 }} />
            {!readOnly ? (
              <button
                type="button"
                className="picker-remove"
                aria-label="Remove image"
                onClick={() => onChange("")}
              >
                &times;
              </button>
            ) : null}
          </div>
        ) : null}
        {!readOnly ? (
          <button
            id={id}
            type="button"
            className="btn btn-sm btn-secondary text-white flex-grow-1"
            onClick={() => setPicking(true)}
          >
            <i className="bi bi-folder me-2" aria-hidden="true" />{" "}
            {value ? "Change image" : "Open File Manager"}
          </button>
        ) : null}
      </div>
      {picking ? (
        <FilePickerModal
          multiple={false}
          imagesOnly
          access={access}
          onClose={() => setPicking(false)}
          onPick={(files) => {
            setPicking(false);
            if (files[0]) onChange(files[0].url);
          }}
        />
      ) : null}
    </div>
  );
}

type FieldProps = Omit<Props, "fields"> & { field: ThemeField };

function Field({
  field,
  values,
  onChange,
  idPrefix,
  access,
  readOnly,
  sliders = [],
  forms = [],
}: FieldProps) {
  const id = `${idPrefix}-${field.name}`;
  const value = values[field.name];
  const text = typeof value === "string" ? value : "";
  switch (field.kind) {
    case "text":
      return (
        <div>
          <label htmlFor={id} className="form-label small fw-semibold mb-1">
            {field.label}
          </label>
          {text.length > 80 ? (
            <textarea
              id={id}
              className="form-control form-control-sm"
              rows={3}
              value={text}
              readOnly={readOnly}
              onChange={(event) => onChange(field.name, event.target.value)}
            />
          ) : (
            <input
              id={id}
              className="form-control form-control-sm"
              value={text}
              readOnly={readOnly}
              onChange={(event) => onChange(field.name, event.target.value)}
            />
          )}
        </div>
      );
    case "rich":
      return (
        <div>
          <label htmlFor={id} className="form-label small fw-semibold mb-1">
            {field.label}
          </label>
          <textarea
            id={id}
            className="form-control form-control-sm font-monospace"
            rows={5}
            value={text}
            readOnly={readOnly}
            onChange={(event) => onChange(field.name, event.target.value)}
          />
          <div className="form-text">
            HTML. You can also click the text on the page and type; Ctrl+B and Ctrl+I format it.
          </div>
        </div>
      );
    case "image":
    case "bg":
      return (
        <ImagePicker
          id={id}
          label={field.label}
          value={text}
          access={access}
          readOnly={readOnly}
          onChange={(next) => onChange(field.name, next)}
        />
      );
    case "link": {
      const href = values[hrefKey(field.name)];
      return (
        <div>
          <label htmlFor={id} className="form-label small fw-semibold mb-1">
            {field.label}
          </label>
          <div className="input-group input-group-sm">
            <input
              id={id}
              className="form-control"
              placeholder="Text"
              value={text}
              readOnly={readOnly}
              onChange={(event) => onChange(field.name, event.target.value)}
            />
            <input
              className="form-control"
              aria-label={`${field.label} address`}
              placeholder="/about or https://…"
              value={typeof href === "string" ? href : ""}
              readOnly={readOnly}
              onChange={(event) => onChange(hrefKey(field.name), event.target.value)}
            />
          </div>
        </div>
      );
    }
    case "class":
      return (
        <div>
          <label htmlFor={id} className="form-label small fw-semibold mb-1">
            {field.label}
          </label>
          <input
            id={id}
            className="form-control form-control-sm font-monospace"
            value={text}
            readOnly={readOnly}
            onChange={(event) => onChange(field.name, event.target.value)}
          />
          <div className="form-text">CSS classes from the theme.</div>
        </div>
      );
    case "optional":
      return (
        <div className="form-check form-switch">
          <input
            id={id}
            type="checkbox"
            role="switch"
            className="form-check-input"
            checked={value !== false}
            disabled={readOnly}
            onChange={(event) => onChange(field.name, event.target.checked)}
          />
          <label htmlFor={id} className="form-check-label small">
            Show {field.label.toLowerCase()}
          </label>
        </div>
      );
    case "slider":
      return (
        <div>
          <label htmlFor={id} className="form-label small fw-semibold mb-1">
            {field.label}
          </label>
          <select
            id={id}
            className="form-select form-select-sm"
            value={text}
            disabled={readOnly}
            onChange={(event) => onChange(field.name, event.target.value)}
          >
            <option value="">— Choose a slider —</option>
            {sliders.map((slider) => (
              <option key={slider.slug} value={slider.slug}>
                {slider.name}
              </option>
            ))}
          </select>
          <div className="form-text">
            {sliders.length === 0
              ? "No sliders yet. Create one under CMS → Slider."
              : "The slides come from CMS → Slider, shown with the theme's slider design."}
          </div>
        </div>
      );
    case "form":
      return (
        <div>
          <label htmlFor={id} className="form-label small fw-semibold mb-1">
            {field.label}
          </label>
          <select
            id={id}
            className="form-select form-select-sm"
            value={text}
            disabled={readOnly}
            onChange={(event) => onChange(field.name, event.target.value)}
          >
            <option value="">— Choose a form —</option>
            {forms.map((form) => (
              <option key={form.slug} value={form.slug}>
                {form.name}
              </option>
            ))}
          </select>
          <div className="form-text">
            {forms.length === 0
              ? "No forms yet. Create one under Form Builder."
              : "Fields and submissions come from Form Builder."}
          </div>
        </div>
      );
    case "list":
      return (
        <ListField
          field={field}
          values={values}
          onChange={onChange}
          idPrefix={idPrefix}
          access={access}
          readOnly={readOnly}
        />
      );
  }
}

function ListField({ field, values, onChange, idPrefix, access, readOnly }: FieldProps) {
  const [open, setOpen] = useState<number | null>(null);
  const rows = Array.isArray(values[field.name])
    ? (values[field.name] as unknown[]).filter(
        (row): row is ListItem => typeof row === "object" && row !== null,
      )
    : [];
  const sub = field.fields ?? [];
  const set = (next: ListItem[]) => onChange(field.name, next);
  const titleOf = (row: ListItem, index: number) => {
    const first = sub.find((item) => item.kind === "text" || item.kind === "link");
    const text = first ? String(row[first.name] ?? "") : "";
    return text.trim() ? text.slice(0, 40) : `Item ${index + 1}`;
  };
  const blank = (): ListItem => {
    const template = (field.defaultValue as ListItem[])[0] ?? {};
    const row: ListItem = {};
    for (const item of sub) {
      if (item.kind === "image" || item.kind === "bg")
        row[item.name] = String(template[item.name] ?? "");
      else if (item.kind === "optional") row[item.name] = true;
      else row[item.name] = item.kind === "rich" ? "<p>New text</p>" : "New text";
      if (item.kind === "link") row[hrefKey(item.name)] = "#";
    }
    return row;
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    const [row] = next.splice(from, 1);
    next.splice(to, 0, row);
    set(next);
    setOpen(to);
  };

  return (
    <div>
      <div className="d-flex align-items-center justify-content-between mb-1">
        <span className="form-label small fw-semibold mb-0">
          {field.label} <span className="text-body-secondary fw-normal">({rows.length})</span>
        </span>
        {!readOnly ? (
          <button
            type="button"
            className="btn btn-link btn-sm p-0"
            disabled={rows.length >= 50}
            onClick={() => {
              set([...rows, blank()]);
              setOpen(rows.length);
            }}
          >
            <i className="bi bi-plus-lg me-1" aria-hidden="true" />
            Add
          </button>
        ) : null}
      </div>
      <div className="vb-list-items">
        {rows.map((row, index) => (
          <div key={index} className={`vb-list-item ${open === index ? "is-open" : ""}`}>
            <div className="vb-list-head">
              <button
                type="button"
                className="vb-list-toggle"
                aria-expanded={open === index}
                onClick={() => setOpen(open === index ? null : index)}
              >
                <i
                  className={`bi bi-chevron-${open === index ? "down" : "right"}`}
                  aria-hidden="true"
                />{" "}
                {titleOf(row, index)}
              </button>
              {!readOnly ? (
                <span className="vb-list-tools">
                  <button
                    type="button"
                    title="Move up"
                    aria-label="Move up"
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                  >
                    <i className="bi bi-arrow-up" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    title="Move down"
                    aria-label="Move down"
                    disabled={index === rows.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <i className="bi bi-arrow-down" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    title="Duplicate"
                    aria-label="Duplicate"
                    disabled={rows.length >= 50}
                    onClick={() => {
                      const next = [...rows];
                      next.splice(index + 1, 0, { ...row });
                      set(next);
                      setOpen(index + 1);
                    }}
                  >
                    <i className="bi bi-copy" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="is-danger"
                    title="Remove"
                    aria-label="Remove"
                    onClick={() => {
                      set(rows.filter((_, position) => position !== index));
                      setOpen(null);
                    }}
                  >
                    <i className="bi bi-trash" aria-hidden="true" />
                  </button>
                </span>
              ) : null}
            </div>
            {open === index ? (
              <div className="vb-list-body u-stack">
                <ThemeFields
                  fields={sub}
                  values={row}
                  idPrefix={`${idPrefix}-${field.name}-${index}`}
                  access={access}
                  readOnly={readOnly}
                  onChange={(name, value) => {
                    const next = [...rows];
                    next[index] = { ...row, [name]: value as string | boolean };
                    set(next);
                  }}
                />
              </div>
            ) : null}
          </div>
        ))}
        {rows.length === 0 ? (
          <div className="small text-body-secondary">No items. Click Add.</div>
        ) : null}
      </div>
    </div>
  );
}

/** Form controls for a theme section's (or the layout's) fields. */
export function ThemeFields(props: Props) {
  return (
    <>
      {props.fields.map((field) => (
        <Field
          key={field.name}
          values={props.values}
          onChange={props.onChange}
          idPrefix={props.idPrefix}
          access={props.access}
          readOnly={props.readOnly}
          sliders={props.sliders}
          forms={props.forms}
          field={field}
        />
      ))}
    </>
  );
}
