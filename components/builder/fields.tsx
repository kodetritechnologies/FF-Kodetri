"use client";

import { useState } from "react";
import { FilePickerModal } from "@/components/admin/image-field";
import type { FieldDef } from "@/lib/builder/blocks";
import type { PropValue } from "@/lib/builder/types";
import { useBuilder } from "./context";

const POPULAR_ICONS = [
  "star",
  "lightning-charge",
  "shield-check",
  "heart",
  "check-circle",
  "headset",
  "rocket-takeoff",
  "graph-up-arrow",
  "people",
  "gear",
  "globe",
  "trophy",
  "clock",
  "geo-alt",
  "envelope",
  "telephone",
  "cart",
  "truck",
  "award",
  "lightbulb",
  "camera",
  "chat-dots",
  "arrow-right",
  "box-seam",
];

function Label({ field, htmlFor }: { field: FieldDef; htmlFor: string }) {
  return (
    <label htmlFor={htmlFor} className="form-label small fw-semibold mb-1">
      {field.label}
    </label>
  );
}

/** One control in the Properties panel, chosen by the field type. */
export function FieldControl({
  field,
  value,
  onChange,
  idPrefix,
}: {
  field: FieldDef;
  value: PropValue | undefined;
  onChange: (value: PropValue) => void;
  idPrefix: string;
}) {
  const { data } = useBuilder();
  const [picking, setPicking] = useState(false);
  const id = `${idPrefix}-${field.name}`;
  const help = field.help ? <div className="form-text">{field.help}</div> : null;
  const text = value === undefined || value === null ? "" : String(value);

  switch (field.type) {
    case "checkbox":
      return (
        <div className="form-check form-switch">
          <input
            id={id}
            type="checkbox"
            role="switch"
            className="form-check-input"
            checked={value === true}
            onChange={(event) => onChange(event.target.checked)}
          />
          <label htmlFor={id} className="form-check-label small">
            {field.label}
          </label>
          {help}
        </div>
      );
    case "textarea":
      return (
        <div>
          <Label field={field} htmlFor={id} />
          <textarea
            id={id}
            className="form-control form-control-sm"
            rows={4}
            value={text}
            onChange={(event) => onChange(event.target.value)}
          />
          {help}
        </div>
      );
    case "select":
      return (
        <div>
          <Label field={field} htmlFor={id} />
          <select
            id={id}
            className="form-select form-select-sm"
            value={text}
            onChange={(event) => onChange(event.target.value)}
          >
            {field.options?.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {help}
        </div>
      );
    case "number":
      return (
        <div>
          <Label field={field} htmlFor={id} />
          <input
            id={id}
            type="number"
            className="form-control form-control-sm"
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            placeholder={field.placeholder}
            value={text === "0" && field.placeholder ? "" : text}
            onChange={(event) =>
              onChange(event.target.value === "" ? "" : Number(event.target.value))
            }
          />
          {help}
        </div>
      );
    case "range":
      return (
        <div>
          <div className="d-flex justify-content-between">
            <Label field={field} htmlFor={id} />
            <span className="small text-body-secondary">{text}</span>
          </div>
          <input
            id={id}
            type="range"
            className="form-range"
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            value={Number(value) || 0}
            onChange={(event) => onChange(Number(event.target.value))}
          />
          {help}
        </div>
      );
    case "color":
      return (
        <div>
          <Label field={field} htmlFor={id} />
          <div className="input-group input-group-sm">
            <input
              type="color"
              className="form-control form-control-color"
              aria-label={`${field.label} picker`}
              value={/^#[0-9a-f]{6}$/i.test(text) ? text : "#ffffff"}
              onChange={(event) => onChange(event.target.value)}
            />
            <input
              id={id}
              className="form-control"
              placeholder="None"
              value={text}
              onChange={(event) => onChange(event.target.value)}
            />
            {text ? (
              <button
                type="button"
                className="btn btn-outline-secondary"
                title="Clear"
                aria-label={`Clear ${field.label}`}
                onClick={() => onChange("")}
              >
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          {help}
        </div>
      );
    case "align":
      return (
        <div>
          <div className="form-label small fw-semibold mb-1">{field.label}</div>
          <div className="btn-group btn-group-sm w-100" role="group" aria-label={field.label}>
            {(["left", "center", "right"] as const).map((option) => (
              <button
                key={option}
                type="button"
                className={`btn ${text === option ? "btn-primary" : "btn-outline-secondary"}`}
                aria-pressed={text === option}
                title={option}
                onClick={() => onChange(option)}
              >
                <i
                  className={`bi bi-text-${option === "center" ? "center" : option}`}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </div>
      );
    case "icon":
      return (
        <div>
          <Label field={field} htmlFor={id} />
          <div className="input-group input-group-sm">
            <span className="input-group-text">
              {/^[a-z0-9-]+$/.test(text) ? (
                <i className={`bi bi-${text}`} aria-hidden="true" />
              ) : (
                <i className="bi bi-question" aria-hidden="true" />
              )}
            </span>
            <input
              id={id}
              className="form-control"
              value={text}
              placeholder="e.g. star"
              onChange={(event) => onChange(event.target.value.trim().replace(/^bi-/, ""))}
            />
          </div>
          <div className="vb-icon-grid mt-2">
            {POPULAR_ICONS.map((icon) => (
              <button
                key={icon}
                type="button"
                className={text === icon ? "is-active" : ""}
                title={icon}
                aria-label={icon}
                onClick={() => onChange(icon)}
              >
                <i className={`bi bi-${icon}`} aria-hidden="true" />
              </button>
            ))}
          </div>
          {help ?? (
            <div className="form-text">
              Any Bootstrap icon name works.{" "}
              <a href="https://icons.getbootstrap.com/" target="_blank" rel="noreferrer">
                Browse icons
              </a>
            </div>
          )}
        </div>
      );
    case "image":
    case "images": {
      const list =
        field.type === "images"
          ? Array.isArray(value)
            ? value.filter((item): item is string => typeof item === "string")
            : []
          : text
            ? [text]
            : [];
      return (
        <div>
          <div className="form-label small fw-semibold mb-1">{field.label}</div>
          {list.length > 0 ? (
            <div className="d-flex flex-wrap gap-2 mb-2">
              {list.map((src, index) => (
                <div key={src + index} className="picker-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element -- media library files */}
                  <img src={src} alt="" style={{ width: 64, height: 64 }} />
                  <button
                    type="button"
                    className="picker-remove"
                    aria-label="Remove image"
                    onClick={() =>
                      onChange(
                        field.type === "images"
                          ? list.filter((_, position) => position !== index)
                          : "",
                      )
                    }
                  >
                    &times;
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          <button
            type="button"
            className="btn btn-sm btn-secondary text-white w-100"
            onClick={() => setPicking(true)}
          >
            <i className="bi bi-folder me-2" aria-hidden="true" />{" "}
            {list.length > 0 && field.type === "image" ? "Change image" : "Open File Manager"}
          </button>
          {help}
          {picking ? (
            <FilePickerModal
              multiple={field.type === "images"}
              imagesOnly
              access={data.fileAccess}
              onClose={() => setPicking(false)}
              onPick={(files) => {
                setPicking(false);
                if (field.type === "images")
                  onChange([
                    ...list,
                    ...files.map((file) => file.url).filter((url) => !list.includes(url)),
                  ]);
                else if (files[0]) onChange(files[0].url);
              }}
            />
          ) : null}
        </div>
      );
    }
    case "slider":
    case "faq":
    case "form": {
      const options =
        field.type === "slider"
          ? data.sliders.map((item) => ({ value: item.slug, label: item.name }))
          : field.type === "form"
            ? data.forms.map((item) => ({ value: item.slug, label: item.name }))
            : data.faqs.map((item) => ({ value: item.slug, label: item.title }));
      return (
        <div>
          <Label field={field} htmlFor={id} />
          <select
            id={id}
            className="form-select form-select-sm"
            value={text}
            onChange={(event) => onChange(event.target.value)}
          >
            <option value="">— Choose —</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {options.length === 0 ? (
            <div className="form-text">
              Nothing yet. Create one under{" "}
              {field.type === "slider"
                ? "CMS → Slider"
                : field.type === "form"
                  ? "Builders → Form Builder"
                  : "CMS → FAQ"}{" "}
              first.
            </div>
          ) : (
            help
          )}
        </div>
      );
    }
    default:
      return (
        <div>
          <Label field={field} htmlFor={id} />
          <input
            id={id}
            type="text"
            className="form-control form-control-sm"
            placeholder={field.placeholder}
            value={text}
            onChange={(event) => onChange(event.target.value)}
          />
          {help}
        </div>
      );
  }
}
