"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { FilePickerModal } from "@/components/admin/image-field";
import { LINK_TYPES, type LinkType } from "@/lib/mobile-app/widgets";
import { searchProductsAction } from "./actions";
import type { EditorData, Option } from "./editor-data";

export type Content = Record<string, unknown>;
export type Patch = (changes: Content) => void;
export interface PickedImage {
  id: string;
  url: string;
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`mb-3 ${className}`}>
      <label className="form-label fw-semibold small mb-1">{label}</label>
      {children}
      {hint ? <div className="form-text">{hint}</div> : null}
    </div>
  );
}

/** A round colour swatch beside its hex code; both edit the same value. */
export function ColorField({ label, value, onChange, id }: { label: string; value: string; onChange: (value: string) => void; id?: string }) {
  // What is typed stays until it is a full colour; a new value from outside replaces it.
  const [typed, setTyped] = useState({ from: value, text: value });
  const draft = typed.from === value ? typed.text : value;
  const setDraft = (text: string) => setTyped({ from: value, text });
  return (
    <div className="mb-3">
      <label className="form-label small fw-semibold mb-1" htmlFor={id}>
        {label}
      </label>
      <div className="d-flex align-items-center gap-2">
        <span className="mab-swatch" style={{ background: value || "#ffffff" }}>
          <input type="color" aria-label={`${label} colour`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"} onChange={(event) => onChange(event.target.value.toUpperCase())} />
        </span>
        <input
          id={id}
          className="form-control form-control-sm mab-hex"
          maxLength={7}
          value={draft}
          placeholder="#RRGGBB"
          onChange={(event) => {
            let next = event.target.value.trim();
            if (next && !next.startsWith("#")) next = `#${next}`;
            if (/^#[0-9a-f]{6}$/i.test(next) || next === "") {
              setTyped({ from: next.toUpperCase(), text: next.toUpperCase() });
              onChange(next.toUpperCase());
            } else setDraft(next.toUpperCase());
          }}
        />
      </div>
    </div>
  );
}

/** Pill buttons that pick one value. */
export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: Record<T, string> | Array<{ value: T; label: string; icon?: string }>; onChange: (value: T) => void; label: string }) {
  const list = Array.isArray(options) ? options : (Object.entries(options) as Array<[T, string]>).map(([key, text]) => ({ value: key, label: text, icon: undefined as string | undefined }));
  return (
    <div className="mab-choice" role="group" aria-label={label}>
      {list.map((item) => (
        <button key={item.value} type="button" className={`btn btn-sm btn-outline-secondary ${value === item.value ? "active" : ""}`} aria-pressed={value === item.value} onClick={() => onChange(item.value)} title={item.label}>
          {item.icon ? <i className={`bi bi-${item.icon}${item.label ? " me-1" : ""}`} aria-hidden="true" /> : null}
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function Range({ label, value, min, max, step = 1, unit = "px", onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <div className="mb-3">
      <label htmlFor={id} className="form-label small fw-semibold mb-1 d-flex justify-content-between">
        <span>{label}</span>
        <span className="text-body-secondary fw-normal">
          {value}
          {unit}
        </span>
      </label>
      <input id={id} type="range" className="form-range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

export function TextInput({ label, value, onChange, placeholder, hint, type = "text", maxLength = 200 }: { label: string; value: string | number; onChange: (value: string) => void; placeholder?: string; hint?: string; type?: string; maxLength?: number }) {
  const id = useId();
  return (
    <div className="mb-3">
      <label htmlFor={id} className="form-label small fw-semibold mb-1">
        {label}
      </label>
      <input id={id} type={type} className="form-control" value={value} placeholder={placeholder} maxLength={maxLength} onChange={(event) => onChange(event.target.value)} />
      {hint ? <div className="form-text">{hint}</div> : null}
    </div>
  );
}

export function SelectInput({ label, value, onChange, options, empty, hint }: { label: string; value: string; onChange: (value: string) => void; options: Option[]; empty?: string; hint?: string }) {
  const id = useId();
  return (
    <div className="mb-3">
      <label htmlFor={id} className="form-label small fw-semibold mb-1">
        {label}
      </label>
      <select id={id} className="form-select" value={value} onChange={(event) => onChange(event.target.value)}>
        {empty !== undefined ? <option value="">{empty}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint ? <div className="form-text">{hint}</div> : null}
    </div>
  );
}

/** Several choices as a checkbox list (searchable when long). */
export function MultiPick({ label, value, onChange, options, emptyText }: { label: string; value: string[]; onChange: (value: string[]) => void; options: Option[]; emptyText: string }) {
  const [filter, setFilter] = useState("");
  const shown = options.filter((option) => option.label.toLowerCase().includes(filter.toLowerCase()));
  return (
    <div className="mb-3">
      <div className="form-label small fw-semibold mb-1">
        {label} {value.length ? <span className="badge bg-secondary-subtle text-secondary-emphasis">{value.length} chosen</span> : null}
      </div>
      {options.length > 8 ? <input className="form-control form-control-sm mb-2" placeholder="Filter..." value={filter} onChange={(event) => setFilter(event.target.value)} /> : null}
      <div className="border rounded p-2" style={{ maxHeight: 180, overflowY: "auto" }}>
        {options.length === 0 ? <div className="small text-body-secondary">{emptyText}</div> : null}
        {shown.map((option) => (
          <div className="form-check" key={option.value}>
            <input className="form-check-input" type="checkbox" id={`mp-${label}-${option.value}`} checked={value.includes(option.value)} onChange={(event) => onChange(event.target.checked ? [...value, option.value] : value.filter((item) => item !== option.value))} />
            <label className="form-check-label small" htmlFor={`mp-${label}-${option.value}`}>
              {option.label}
            </label>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  const id = useId();
  return (
    <div className="form-check form-switch mb-3">
      <input id={id} className="form-check-input" type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <label className="form-check-label" htmlFor={id}>
        {label}
      </label>
    </div>
  );
}

/** One image from the File Manager. */
export function ImagePick({ label, value, onChange, access }: { label: string; value: PickedImage | null; onChange: (value: PickedImage | null) => void; access: EditorData["fileAccess"] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-3">
      <div className="form-label small fw-semibold mb-1">{label}</div>
      <div className="d-flex align-items-center gap-2">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- uploaded file
          <img src={value.url} alt="" className="mab-thumb" />
        ) : (
          <span className="mab-thumb">
            <i className="bi bi-image" aria-hidden="true" />
          </span>
        )}
        <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setOpen(true)}>
          <i className="bi bi-folder2-open me-1" aria-hidden="true" />
          {value ? "Change" : "Choose image"}
        </button>
        {value ? (
          <button type="button" className="btn btn-sm btn-link text-danger" onClick={() => onChange(null)}>
            Remove
          </button>
        ) : null}
      </div>
      {open ? (
        <FilePickerModal
          multiple={false}
          imagesOnly
          access={access}
          onClose={() => setOpen(false)}
          onPick={(files) => {
            setOpen(false);
            if (files[0]) onChange({ id: files[0].id, url: `/media/${files[0].path}` });
          }}
        />
      ) : null}
    </div>
  );
}

/** Type-ahead search for one product. */
function ProductSearch({ value, onChange, initial }: { value: { value: string; label: string } | null; onChange: (value: { value: string; label: string } | null) => void; initial: Option[] }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Option[]>([]);
  useEffect(() => {
    if (!query.trim()) return;
    const timer = setTimeout(() => void searchProductsAction(query).then(setResults), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const found = query.trim() ? results : initial;
  return (
    <div className="mb-3">
      <label className="form-label small fw-semibold mb-1">Select Product</label>
      {value ? (
        <div className="d-flex align-items-center gap-2 mb-2">
          <span className="badge text-bg-light border">{value.label || value.value}</span>
          <button type="button" className="btn btn-sm btn-link p-0" onClick={() => onChange(null)}>
            Change
          </button>
        </div>
      ) : (
        <>
          <input className="form-control" placeholder="Search for a product..." value={query} onChange={(event) => setQuery(event.target.value)} />
          <div className="list-group mt-1" style={{ maxHeight: 180, overflowY: "auto" }}>
            {found.map((item) => (
              <button key={item.value} type="button" className="list-group-item list-group-item-action small py-1" onClick={() => onChange(item)}>
                {item.label}
              </button>
            ))}
            {found.length === 0 ? <div className="small text-body-secondary p-2">No products found.</div> : null}
          </div>
          <div className="form-text">Type to search for more products</div>
        </>
      )}
    </div>
  );
}

/** Where a banner, icon button or card goes when tapped. */
export function LinkPick({ value, onChange, data }: { value: { link_type: string; link: { value: string; label: string } | null }; onChange: (value: { link_type: string; link: { value: string; label: string } | null }) => void; data: EditorData }) {
  const types = (Object.keys(LINK_TYPES) as LinkType[]).filter((type) => data.store || (type !== "product" && type !== "category"));
  const target = value.link;
  const pickFrom = (options: Option[], label: string) => (
    <SelectInput label={label} value={target?.value ?? ""} empty={`${label}...`} options={options} onChange={(slug) => onChange({ ...value, link: slug ? { value: slug, label: options.find((item) => item.value === slug)?.label ?? slug } : null })} />
  );
  return (
    <div className="row g-2">
      <div className="col-md-5">
        <SelectInput label="Link Type" value={value.link_type} empty="No link" options={types.map((type) => ({ value: type, label: LINK_TYPES[type] }))} onChange={(type) => onChange({ link_type: type, link: null })} />
      </div>
      <div className="col-md-7">
        {value.link_type === "product" ? <ProductSearch value={target} onChange={(link) => onChange({ ...value, link })} initial={data.options.products} /> : null}
        {value.link_type === "category" ? pickFrom(data.options.productCategories, "Select Category") : null}
        {value.link_type === "mobile_page" ? pickFrom(data.screens.map((screen) => ({ value: screen.slug, label: screen.name })), "Select Mobile Page") : null}
        {value.link_type === "url" ? <TextInput label="Web address" value={target?.value ?? ""} placeholder="https://..." maxLength={500} onChange={(url) => onChange({ ...value, link: url ? { value: url, label: url } : null })} /> : null}
      </div>
    </div>
  );
}
