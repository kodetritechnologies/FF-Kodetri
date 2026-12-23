"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  ATTACHMENT_TYPES,
  FIELD_PALETTE,
  INPUT_TYPES,
  MAX_SIZES_KB,
  MIME_CHOICES,
  PREDEFINED_SOURCES,
  RESERVED_NAMES,
  fieldNameFrom,
  isSearchable,
  type AttachmentType,
  type ModuleField,
  type ModuleOption,
  type RegionLevel,
} from "@/lib/modules/fields";

const NAME_PATTERN = /^[a-z][a-z0-9_]{0,49}$/;

/** Checks a field the way the server does, with the reference's messages. */
export function fieldProblems(field: ModuleField, otherNames: string[]): Record<string, string> {
  const errors: Record<string, string> = {};
  if (field.type === "button") {
    if (!field.label.trim()) errors.label = "Button text is required";
    if (field.button_type === "link" && !/^(https?:\/\/|\/|#|mailto:|tel:)/i.test(field.link ?? ""))
      errors.link = "Custom link is required for link type (https://…, /page or #id)";
    return errors;
  }
  if (!field.label.trim()) errors.label = "Enter Placeholder Value";
  if (!field.name) errors.name = "Enter Name";
  else if (field.name === "slug") errors.name = "Slug is not allowed";
  else if (!NAME_PATTERN.test(field.name)) errors.name = "Use lowercase letters, numbers and _ (start with a letter)";
  else if (RESERVED_NAMES.includes(field.name)) errors.name = `"${field.name}" is used by the system`;
  else if (otherNames.includes(field.name)) errors.name = "Another field already uses this Name";
  if (field.type === "input" && field.input_type === "number" && !(Number(field.max_digits) >= 1 && Number(field.max_digits) <= 50))
    errors.max_digits = "Max digits is required for number type";
  if (field.type === "dropdown") {
    if (field.dropdown_type === "custom" && !(field.options ?? []).length) errors.options = "Add at least one option";
    if (field.dropdown_type === "predefined" && field.source === "module" && !field.source_module) errors.source = "Select any Collection";
  }
  if ((field.type === "radio" || field.type === "checkbox") && !(field.options ?? []).length) errors.options = "Add at least one option";
  if (field.type === "attachment" && !(field.mime_types ?? []).length) errors.mime_types = "Select at least one type";
  if (field.type === "category" && !field.category_type) errors.category_type = "Select the Category Options";
  if (field.type === "region" && !(field.region_levels ?? []).length) errors.region_levels = "Tick at least Country";
  return errors;
}

function Row({ children }: { children: ReactNode }) {
  return <div className="row g-3">{children}</div>;
}

function Field({
  label,
  required,
  error,
  hint,
  half = true,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  half?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={half ? "col-md-6" : "col-12"}>
      <label className="form-label">
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </label>
      {children}
      {error ? <div className="invalid-feedback d-block">{error}</div> : hint ? <div className="form-text">{hint}</div> : null}
    </div>
  );
}

function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (value: boolean) => void; hint?: string }) {
  return (
    <div className="form-check form-switch">
      <label className="form-check-label">
        <input type="checkbox" className="form-check-input" checked={checked} onChange={(event) => onChange(event.target.checked)} />
        {label}
      </label>
      {hint ? <div className="form-text mt-0">{hint}</div> : null}
    </div>
  );
}

/** Key / Value rows for dropdown, radio and checkbox options. */
function OptionsEditor({ options, onChange, error }: { options: ModuleOption[]; onChange: (options: ModuleOption[]) => void; error?: string }) {
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState("");

  function add() {
    const cleanKey = key.trim();
    const cleanValue = value.trim() || cleanKey;
    if (!cleanKey) return setProblem("Enter a Key");
    if (options.some((option) => option.key === cleanKey)) return setProblem("This Key is already in the list");
    onChange([...options, { key: cleanKey, value: cleanValue }]);
    setKey("");
    setValue("");
    setProblem("");
  }

  return (
    <div className="col-12">
      <label className="form-label">
        Options<span className="text-danger"> *</span>
      </label>
      <div className="mb-options">
        {options.length > 0 ? (
          <table className="table table-sm align-middle mb-2">
            <thead>
              <tr>
                <th style={{ width: "40%" }}>Key</th>
                <th>Value (shown)</th>
                <th style={{ width: 96 }} />
              </tr>
            </thead>
            <tbody>
              {options.map((option, index) => (
                <tr key={option.key}>
                  <td>
                    <code>{option.key}</code>
                  </td>
                  <td>
                    <input
                      className="form-control form-control-sm"
                      value={option.value}
                      aria-label={`Value of ${option.key}`}
                      onChange={(event) => onChange(options.map((item, at) => (at === index ? { ...item, value: event.target.value } : item)))}
                    />
                  </td>
                  <td className="text-end text-nowrap">
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost-secondary"
                      title="Move up"
                      aria-label="Move up"
                      disabled={index === 0}
                      onClick={() => {
                        const next = [...options];
                        [next[index - 1], next[index]] = [next[index], next[index - 1]];
                        onChange(next);
                      }}
                    >
                      <i className="bi bi-arrow-up" aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-sm btn-ghost-danger" title="Remove" aria-label={`Remove ${option.key}`} onClick={() => onChange(options.filter((_, at) => at !== index))}>
                      <i className="bi bi-trash" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <div className="d-flex gap-2">
          <input
            className="form-control"
            placeholder="Key"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                add();
              }
            }}
          />
          <input
            className="form-control"
            placeholder="Value"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                add();
              }
            }}
          />
          <button type="button" className="btn btn-primary text-nowrap" onClick={add}>
            <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Add
          </button>
        </div>
      </div>
      {problem || error ? <div className="invalid-feedback d-block">{problem || error}</div> : <div className="form-text">The Key is saved; the Value is what people see.</div>}
    </div>
  );
}

/** The settings window of one field. */
export function FieldSettings({
  field: initial,
  isNew,
  otherNames,
  categoryTypes,
  modules,
  onSave,
  onCancel,
}: {
  field: ModuleField;
  isNew: boolean;
  /** Names used by the module's other fields. */
  otherNames: string[];
  categoryTypes: string[];
  /** Other modules, for "Records of another module". */
  modules: Array<{ slug: string; name: string }>;
  onSave: (field: ModuleField) => void;
  onCancel: () => void;
}) {
  const [field, setField] = useState<ModuleField>(initial);
  const [nameTouched, setNameTouched] = useState(Boolean(initial.name));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<ModuleField>) => setField((current) => ({ ...current, ...patch }));
  const palette = FIELD_PALETTE.find((item) => item.type === field.type);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  function save() {
    const problems = fieldProblems(field, otherNames);
    setErrors(problems);
    if (Object.keys(problems).length === 0) onSave(field);
  }

  const control = (name: string) => `form-control${errors[name] ? " is-invalid" : ""}`;
  const select = (name: string) => `form-select${errors[name] ? " is-invalid" : ""}`;
  const isButton = field.type === "button";
  const options = field.options ?? [];

  const defaultInput = (() => {
    switch (field.type) {
      case "input":
        if (field.input_type === "password") return null;
        return (
          <Field label="Default">
            <input className="form-control" type={field.input_type === "number" ? "number" : "text"} value={field.default_value} onChange={(event) => set({ default_value: event.target.value })} />
          </Field>
        );
      case "textarea":
      case "ckeditor":
        return (
          <Field label={field.type === "ckeditor" ? "Default Value" : "Default"} half={false}>
            <textarea className="form-control" rows={2} value={field.default_value} onChange={(event) => set({ default_value: event.target.value })} />
          </Field>
        );
      case "radio":
      case "dropdown":
        if (field.type === "dropdown" && (field.dropdown_type === "predefined" || field.multiple)) return null;
        return (
          <Field label="Default">
            <select className="form-select" value={field.default_value} onChange={(event) => set({ default_value: event.target.value })}>
              <option value="">No default</option>
              {options.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.value}
                </option>
              ))}
            </select>
          </Field>
        );
      case "checkbox":
        return (
          <Field label="Default" hint="Ticked for new records.">
            <select className="form-select" value={field.default_value} onChange={(event) => set({ default_value: event.target.value })}>
              <option value="">Nothing ticked</option>
              {options.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.value}
                </option>
              ))}
            </select>
          </Field>
        );
      case "datepicker":
        return (
          <Field label="Default">
            <select className="form-select" value={field.default_value === "today" ? "today" : ""} onChange={(event) => set({ default_value: event.target.value })}>
              <option value="">Empty</option>
              <option value="today">Today</option>
            </select>
          </Field>
        );
      case "switch":
        return (
          <Field label="Default">
            <select className="form-select" value={field.default_value} onChange={(event) => set({ default_value: event.target.value })}>
              <option value="">Off (No)</option>
              <option value="yes">On (Yes)</option>
            </select>
          </Field>
        );
      default:
        return null;
    }
  })();

  return (
    <div
      className="modal-backdrop-lite"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div className="card shadow w-100 mb-settings" role="dialog" aria-modal="true" aria-label={`${palette?.label} settings`}>
        <div className="card-header bg-white d-flex align-items-center justify-content-between">
          <span className="fw-semibold fs-6">
            <i className={`bi bi-${palette?.icon} me-2`} aria-hidden="true" />
            {isNew ? "Add" : "Edit"} {palette?.label}
          </span>
          <button type="button" className="btn-close" aria-label="Close" onClick={onCancel} />
        </div>
        <div className="card-body mb-settings-body">
          <Row>
            <Field label={isButton ? "Button Text/Placeholder" : "Title/Placeholder"} required error={errors.label}>
              <input
                className={control("label")}
                value={field.label}
                autoFocus
                onChange={(event) =>
                  set({
                    label: event.target.value,
                    ...(nameTouched || isButton ? {} : { name: fieldNameFrom(event.target.value) }),
                  })
                }
              />
            </Field>
            {isButton ? (
              <Field label="Type" required>
                <select className="form-select" value={field.button_type} onChange={(event) => set({ button_type: event.target.value as ModuleField["button_type"] })}>
                  <option value="link">Link</option>
                  <option value="default">Default</option>
                </select>
              </Field>
            ) : (
              <Field label={field.type === "attachment" ? "Attachment Name" : "Name"} required error={errors.name} hint="Saved under this key. Lowercase letters, numbers and _.">
                <input
                  className={control("name")}
                  value={field.name}
                  onChange={(event) => {
                    setNameTouched(true);
                    set({ name: event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 50) });
                  }}
                />
              </Field>
            )}

            {isButton && field.button_type === "link" ? (
              <Field label="Custom Link" required error={errors.link} half={false}>
                <input className={control("link")} value={field.link ?? ""} placeholder="https://… or /contact" onChange={(event) => set({ link: event.target.value })} />
              </Field>
            ) : null}

            {field.type === "input" ? (
              <>
                <Field label="Type" required>
                  <select className="form-select" value={field.input_type} onChange={(event) => set({ input_type: event.target.value as ModuleField["input_type"] })}>
                    {INPUT_TYPES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </Field>
                {field.input_type === "number" ? (
                  <>
                    <Field label="Max Digits (up to 50)" required error={errors.max_digits}>
                      <input className={control("max_digits")} type="number" min={1} max={50} value={field.max_digits ?? ""} onChange={(event) => set({ max_digits: Number(event.target.value) })} />
                    </Field>
                    <div className="col-md-6 d-flex align-items-end">
                      <Check label="Enable Negative Values?" checked={field.allow_negative === true} onChange={(value) => set({ allow_negative: value })} />
                    </div>
                  </>
                ) : null}
                {field.input_type === "password" ? (
                  <div className="col-12">
                    <div className="alert alert-info small mb-0">Passwords are saved encrypted (hashed) and never shown again, not in the list, the API or the website.</div>
                  </div>
                ) : null}
              </>
            ) : null}

            {field.type === "dropdown" ? (
              <>
                <Field label="Dropdown Type" required>
                  <select className="form-select" value={field.dropdown_type} onChange={(event) => set({ dropdown_type: event.target.value as ModuleField["dropdown_type"], default_value: "" })}>
                    <option value="custom">Custom</option>
                    <option value="predefined">Predefined</option>
                  </select>
                </Field>
                <Field label="Dropdown Selection" required>
                  <select className="form-select" value={field.multiple ? "multiple" : "single"} onChange={(event) => set({ multiple: event.target.value === "multiple", default_value: "" })}>
                    <option value="single">Single</option>
                    <option value="multiple">Multiple</option>
                  </select>
                </Field>
                {field.dropdown_type === "predefined" ? (
                  <>
                    <Field label="Predefined Types" required>
                      <select className="form-select" value={field.source ?? "statuses"} onChange={(event) => set({ source: event.target.value as ModuleField["source"] })}>
                        {PREDEFINED_SOURCES.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {field.source === "module" ? (
                      <Field label="Module" required error={errors.source}>
                        <select className={select("source")} value={field.source_module ?? ""} onChange={(event) => set({ source_module: event.target.value })}>
                          <option value="">Select a module</option>
                          {modules.map((item) => (
                            <option key={item.slug} value={item.slug}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </Field>
                    ) : null}
                  </>
                ) : (
                  <OptionsEditor options={options} error={errors.options} onChange={(next) => set({ options: next })} />
                )}
              </>
            ) : null}

            {field.type === "radio" || field.type === "checkbox" ? <OptionsEditor options={options} error={errors.options} onChange={(next) => set({ options: next })} /> : null}

            {field.type === "attachment" ? (
              <>
                <Field label="Attachment Type" required>
                  <select
                    className="form-select"
                    value={field.attachment_type}
                    onChange={(event) => {
                      const type = event.target.value as AttachmentType;
                      set({ attachment_type: type, mime_types: [...MIME_CHOICES[type]] });
                    }}
                  >
                    {ATTACHMENT_TYPES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Max Size (in KB)" required>
                  <select className="form-select" value={field.max_size_kb} onChange={(event) => set({ max_size_kb: Number(event.target.value) })}>
                    {MAX_SIZES_KB.map((kb) => (
                      <option key={kb} value={kb}>
                        {kb >= 1024 ? `${kb} KB (${kb / 1024} MB)` : `${kb} KB`}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="col-12">
                  <div className="d-flex align-items-center justify-content-between">
                    <label className="form-label mb-1">
                      Allowed Types (MIME Types)<span className="text-danger"> *</span>
                    </label>
                    <div className="form-check mb-1">
                      <label className="form-check-label small">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={(field.mime_types ?? []).length === MIME_CHOICES[field.attachment_type ?? "image"].length}
                          onChange={(event) => set({ mime_types: event.target.checked ? [...MIME_CHOICES[field.attachment_type ?? "image"]] : [] })}
                        />
                        Select All
                      </label>
                    </div>
                  </div>
                  <div className="mb-mime-grid">
                    {MIME_CHOICES[field.attachment_type ?? "image"].map((mime) => (
                      <label key={mime} className="form-check-label small">
                        <input
                          type="checkbox"
                          className="form-check-input me-1"
                          checked={(field.mime_types ?? []).includes(mime)}
                          onChange={(event) =>
                            set({
                              mime_types: event.target.checked ? [...(field.mime_types ?? []), mime] : (field.mime_types ?? []).filter((item) => item !== mime),
                            })
                          }
                        />
                        {mime}
                      </label>
                    ))}
                  </div>
                  {errors.mime_types ? <div className="invalid-feedback d-block">{errors.mime_types}</div> : null}
                </div>
              </>
            ) : null}

            {field.type === "category" ? (
              <>
                <Field label="Category Options" required error={errors.category_type} hint={categoryTypes.length ? "Which categories from Master → Category." : "Add categories under Master → Category first."}>
                  <select className={select("category_type")} value={field.category_type ?? ""} onChange={(event) => set({ category_type: event.target.value })}>
                    <option value="">Select category type</option>
                    {categoryTypes.map((type) => (
                      <option key={type} value={type}>
                        {type[0].toUpperCase() + type.slice(1)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Category Type">
                  <select className="form-select" value={field.display} onChange={(event) => set({ display: event.target.value as ModuleField["display"] })}>
                    <option value="tree">Tree</option>
                    <option value="tag">Tag</option>
                  </select>
                </Field>
                <Field label="Category Selection">
                  <select className="form-select" value={field.multiple ? "multiple" : "single"} onChange={(event) => set({ multiple: event.target.value === "multiple" })}>
                    <option value="single">Single</option>
                    <option value="multiple">Multiple</option>
                  </select>
                </Field>
              </>
            ) : null}

            {field.type === "region" ? (
              <>
                <Field label="Selection Type" required>
                  <select className="form-select" value={field.display} onChange={(event) => set({ display: event.target.value as ModuleField["display"] })}>
                    <option value="tag">Tag</option>
                    <option value="tree">Tree</option>
                  </select>
                </Field>
                <Field label="Selection Mode" required>
                  <select className="form-select" value={field.multiple ? "multiple" : "single"} onChange={(event) => set({ multiple: event.target.value === "multiple" })}>
                    <option value="single">Single Select</option>
                    <option value="multiple">Multiple Select</option>
                  </select>
                </Field>
                <div className="col-12">
                  <label className="form-label d-block">Options Needed:</label>
                  <div className="d-flex gap-4">
                    {(
                      [
                        ["country", "Country"],
                        ["state", "State / County"],
                        ["city", "City"],
                      ] as Array<[RegionLevel, string]>
                    ).map(([level, label], index) => {
                      const levels = field.region_levels ?? [];
                      return (
                        <label key={level} className="form-check-label">
                          <input
                            type="checkbox"
                            className="form-check-input me-1"
                            checked={levels.includes(level)}
                            onChange={(event) => {
                              const order: RegionLevel[] = ["country", "state", "city"];
                              // Levels go top-down: ticking City ticks State and Country, unticking Country unticks the rest.
                              set({ region_levels: event.target.checked ? order.slice(0, index + 1) : order.slice(0, index) });
                            }}
                          />
                          {label}
                        </label>
                      );
                    })}
                  </div>
                  {errors.region_levels ? <div className="invalid-feedback d-block">{errors.region_levels}</div> : null}
                </div>
              </>
            ) : null}

            {defaultInput}

            <Field label="Description" half={false}>
              <input className="form-control" value={field.description} placeholder="Help text shown under the field" onChange={(event) => set({ description: event.target.value })} />
            </Field>
            <Field label="Class">
              <input className="form-control" value={field.class_name} placeholder="CSS class" onChange={(event) => set({ class_name: event.target.value })} />
            </Field>
            <Field label="Id">
              <input className="form-control" value={field.html_id} placeholder="HTML id" onChange={(event) => set({ html_id: event.target.value })} />
            </Field>

            {field.type === "datepicker" ? (
              <div className="col-md-6">
                <Check label="Disable Past Dates" checked={field.disable_past === true} onChange={(value) => set({ disable_past: value })} />
              </div>
            ) : null}
          </Row>

          {!isButton ? (
            <div className="d-flex flex-wrap gap-4 mt-3 pt-3 border-top">
              {field.type !== "switch" ? <Check label="Is required?" checked={field.required} onChange={(value) => set({ required: value })} /> : null}
              {!(field.type === "input" && field.input_type === "password") ? (
                <Check label="Show Column" checked={field.show_column} onChange={(value) => set({ show_column: value })} hint="A column in the record list" />
              ) : null}
              {isSearchable(field) ? <Check label="Enable Search" checked={field.enable_search} onChange={(value) => set({ enable_search: value })} hint="Found by the list's search box" /> : null}
            </div>
          ) : null}
        </div>
        <div className="card-footer bg-white d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-secondary text-white" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            {isNew ? "Add Field" : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
