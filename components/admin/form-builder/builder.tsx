"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import Swal from "sweetalert2";
import { saveFormAction } from "@/app/admin/(panel)/forms/actions";
import { AiGenerateButton } from "@/components/admin/ai-generate";
import { generateFormFieldsAction } from "@/lib/ai-generate";
import { CONFIRM_COLOUR, toast } from "@/lib/confirm";
import {
  FIELD_PALETTE,
  formId,
  newField,
  newRow,
  type FormField,
  type FormFieldType,
  type FormRow,
} from "@/lib/forms/fields";
import { FieldPreview } from "./field-preview";
import { FieldSettings } from "./field-settings";

export interface FormSettings {
  id: string;
  name: string;
  slug: string;
  emails: string;
  send_email_to_visitor: boolean;
  hide_label: boolean;
  form_id: string;
  form_class: string;
  success_message: string;
}

type Drag =
  | { kind: "palette"; type: FormFieldType | "row-layout" }
  | { kind: "field"; id: string }
  | { kind: "row"; id: string }
  | null;

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

function cloneField(field: FormField): FormField {
  return {
    ...structuredClone(field),
    id: formId("field"),
    name: field.name ? `${field.name}_copy` : "",
  };
}

/** Removes a field from wherever it is and returns it with the new rows. */
function takeField(rows: FormRow[], id: string): { rows: FormRow[]; field: FormField | null } {
  let taken: FormField | null = null;
  const next = rows.map((row) => ({
    ...row,
    columns: row.columns.map((column) => ({
      ...column,
      fields: column.fields.filter((field) => {
        if (field.id === id) {
          taken = field;
          return false;
        }
        return true;
      }),
    })),
  }));
  return { rows: next, field: taken };
}

function insertField(
  rows: FormRow[],
  columnId: string,
  beforeId: string | null,
  field: FormField,
): FormRow[] {
  return rows.map((row) => ({
    ...row,
    columns: row.columns.map((column) => {
      if (column.id !== columnId) return column;
      const fields = [...column.fields];
      const at = beforeId ? fields.findIndex((item) => item.id === beforeId) : -1;
      fields.splice(at >= 0 ? at : fields.length, 0, field);
      return { ...column, fields };
    }),
  }));
}

export function FormBuilder({
  initial,
  initialRows,
  recaptchaReady,
  emailTab,
  aiReady = false,
  currencies = ["INR", "USD", "EUR", "GBP"],
  currencySymbols,
  defaultCurrency = "INR",
  categoryTypes = ["tour", "product", "blog"],
}: {
  initial: FormSettings;
  initialRows: FormRow[];
  recaptchaReady: boolean;
  emailTab: boolean;
  /** AI is set up under Credentials Setting. */
  aiReady?: boolean;
  currencies?: string[];
  currencySymbols?: Record<string, string>;
  defaultCurrency?: string;
  categoryTypes?: string[];
}) {
  const router = useRouter();
  // A new form starts with one two-column row, as on the reference screen.
  const [rows, setRowsState] = useState<FormRow[]>(
    initialRows.length > 0 ? initialRows : [newRow([6, 6])],
  );
  const [settings, setSettings] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const setRows: typeof setRowsState = (value) => {
    setRowsState(value);
    setFormError("");
  };
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [drag, setDrag] = useState<Drag>(null);
  const [editing, setEditing] = useState<FormField | null>(null);
  const set = (change: Partial<FormSettings>) => {
    setSettings((current) => ({ ...current, ...change }));
    // A field's error goes away as soon as it is changed.
    setErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => !(key in change))),
    );
  };
  const hasCaptcha = rows.some((row) =>
    row.columns.some((column) => column.fields.some((field) => field.type === "captcha")),
  );

  const palette = useMemo(() => {
    const term = search.trim().toLowerCase();
    return FIELD_PALETTE.map((group) => ({
      ...group,
      items: group.items.filter((item) => !term || item.label.toLowerCase().includes(term)),
    })).filter((group) => group.items.length > 0);
  }, [search]);

  function captchaLimit(): boolean {
    if (!hasCaptcha) return false;
    void Swal.fire({
      icon: "warning",
      title: "Limit Reached",
      text: "Only one Captcha field is allowed per form.",
      timer: 2500,
      showConfirmButton: false,
    });
    return true;
  }

  /** Something dropped into a column, before `beforeId` or at the end. */
  function dropInColumn(columnId: string, beforeId: string | null) {
    const current = drag;
    setDrag(null);
    if (!current) return;
    if (current.kind === "palette") {
      if (current.type === "row-layout") {
        setRows((list) => [...list, newRow([6, 6])]);
        return;
      }
      if (current.type === "captcha" && captchaLimit()) return;
      setRows((list) =>
        insertField(list, columnId, beforeId, newField(current.type as FormFieldType, defaultCurrency)),
      );
    } else if (current.kind === "field" && current.id !== beforeId) {
      setRows((list) => {
        const { rows: without, field } = takeField(list, current.id);
        return field ? insertField(without, columnId, beforeId, field) : list;
      });
    }
  }

  /** Something dropped on the canvas outside the columns: a new row (fields go in its first column). */
  function dropOnCanvas(beforeRowId: string | null) {
    const current = drag;
    setDrag(null);
    if (!current) return;
    const at = (list: FormRow[], row: FormRow) => {
      const next = [...list];
      const index = beforeRowId ? next.findIndex((item) => item.id === beforeRowId) : -1;
      next.splice(index >= 0 ? index : next.length, 0, row);
      return next;
    };
    if (current.kind === "row") {
      setRows((list) => {
        const row = list.find((item) => item.id === current.id);
        if (!row || row.id === beforeRowId) return list;
        return at(
          list.filter((item) => item.id !== current.id),
          row,
        );
      });
      return;
    }
    if (current.kind === "palette") {
      if (current.type === "row-layout") return setRows((list) => at(list, newRow([6, 6])));
      if (current.type === "captcha" && captchaLimit()) return;
      const row = newRow([12]);
      row.columns[0].fields.push(newField(current.type as FormFieldType, defaultCurrency));
      setRows((list) => at(list, row));
      return;
    }
    setRows((list) => {
      const { rows: without, field } = takeField(list, current.id);
      if (!field) return list;
      const row = newRow([12]);
      row.columns[0].fields.push(field);
      return at(without, row);
    });
  }

  const updateRow = (rowId: string, change: (row: FormRow) => FormRow | null) =>
    setRows((list) =>
      list
        .map((row) => (row.id === rowId ? change(row) : row))
        .filter((row): row is FormRow => row !== null),
    );

  async function save() {
    const next: Record<string, string> = {};
    if (!settings.name.trim()) next.name = "Form Name is required";
    if (!settings.slug.trim()) next.slug = "Slug is required";
    if (!settings.emails.trim()) next.emails = "Email is required";
    else if (
      settings.emails.split(",").some((part) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part.trim()))
    )
      next.emails = "Please enter a valid email address";
    setErrors(next);
    const empty = rows.every((row) => row.columns.every((column) => column.fields.length === 0));
    setFormError(empty ? "Please add at least one field to the form before saving." : "");
    if (Object.keys(next).length > 0 || empty) {
      document
        .querySelector(".is-invalid, .fb-form-error")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSaving(true);
    const result = await saveFormAction({ ...settings, content: rows }).catch(() => ({
      ok: false,
      message: "The server could not be reached. Try again.",
      errors: undefined,
      id: undefined,
    }));
    setSaving(false);
    setErrors(result.errors ?? {});
    if (!result.ok) {
      setFormError(result.message);
      return;
    }
    toast("success", result.message);
    if (!settings.id && result.id) router.push(`/admin/forms/${result.id}/edit`);
    else router.refresh();
  }

  /** ✨ AI Generate: fields from a description, replacing the form or added below it. */
  async function generate(prompt: string): Promise<string | null> {
    const result = await generateFormFieldsAction(prompt);
    if (!result.ok) return result.message;
    const hasFields = rows.some((row) => row.columns.some((column) => column.fields.length > 0));
    let replace = true;
    if (hasFields) {
      const answer = await Swal.fire({
        title: "Add AI Fields",
        text: "Do you want to clear the existing form and add AI-generated fields?",
        icon: "question",
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonText: "Clear & Add",
        denyButtonText: "Add to Existing",
        confirmButtonColor: CONFIRM_COLOUR,
      });
      if (answer.isDismissed) return null;
      replace = answer.isConfirmed;
    }
    const added = result.data.reduce((sum, row) => sum + row.columns.reduce((count, column) => count + column.fields.length, 0), 0);
    setRows((current) => (replace ? result.data : [...current, ...result.data]));
    toast("success", `Successfully added ${added} AI-generated fields`);
    return null;
  }

  async function clear() {
    const answer = await Swal.fire({
      title: "Clear the form?",
      text: "Are you sure you want to clear the entire form?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      confirmButtonText: "Yes, clear it",
    });
    if (answer.isConfirmed) setRows([]);
  }

  return (
    <div className="form-builder">
      {emailTab && settings.id ? (
        <ul className="nav nav-tabs justify-content-center mb-3">
          <li className="nav-item">
            <span className="nav-link active">Form Builder</span>
          </li>
          <li className="nav-item">
            <Link className="nav-link" href={`/admin/forms/${settings.id}/emails`}>
              Main Email / Visitor Email
            </Link>
          </li>
        </ul>
      ) : null}

      <div className="row g-3 mb-3">
        <div className="col-lg-7">
          <div className="card h-100">
            <div className="card-header card-header-dark fw-semibold">Basic Information</div>
            <div className="card-body row g-3">
              <div className="col-md-6">
                <label className="form-label" htmlFor="fb-name">
                  Form Name <span className="text-danger">*</span>
                </label>
                <input
                  id="fb-name"
                  className={`form-control ${errors.name ? "is-invalid" : ""}`}
                  maxLength={150}
                  value={settings.name}
                  onChange={(event) => set({ name: event.target.value })}
                  onBlur={() => !settings.slug && set({ slug: slugify(settings.name) })}
                />
                {errors.name ? <div className="invalid-feedback">{errors.name}</div> : null}
              </div>
              <div className="col-md-6">
                <label className="form-label" htmlFor="fb-slug">
                  Slug <span className="text-danger">*</span>
                </label>
                <input
                  id="fb-slug"
                  className={`form-control ${errors.slug ? "is-invalid" : ""}`}
                  value={settings.slug}
                  onChange={(event) => set({ slug: event.target.value })}
                />
                {errors.slug ? (
                  <div className="invalid-feedback">{errors.slug}</div>
                ) : (
                  <div className="form-text">URL-friendly version of the name</div>
                )}
              </div>
              <div className="col-12">
                <label className="form-label" htmlFor="fb-emails">
                  Email <span className="text-danger">*</span>
                </label>
                <input
                  id="fb-emails"
                  className={`form-control ${errors.emails ? "is-invalid" : ""}`}
                  placeholder="owner@example.com, sales@example.com"
                  value={settings.emails}
                  onChange={(event) => set({ emails: event.target.value })}
                />
                {errors.emails ? (
                  <div className="invalid-feedback">{errors.emails}</div>
                ) : (
                  <div className="form-text">Email where form submissions will be sent</div>
                )}
              </div>
              <div className="col-md-6">
                <div className="form-check">
                  <input
                    id="fb-visitor"
                    className="form-check-input"
                    type="checkbox"
                    checked={settings.send_email_to_visitor}
                    onChange={(event) => set({ send_email_to_visitor: event.target.checked })}
                  />
                  <label className="form-check-label" htmlFor="fb-visitor">
                    <strong>Send Email to Visitor</strong> - Enable this to send confirmation emails
                  </label>
                </div>
              </div>
              <div className="col-md-6">
                <div className="form-check">
                  <input
                    id="fb-hide"
                    className="form-check-input"
                    type="checkbox"
                    checked={settings.hide_label}
                    onChange={(event) => set({ hide_label: event.target.checked })}
                  />
                  <label className="form-check-label" htmlFor="fb-hide">
                    <strong>Hide Labels</strong> - Label will not be shown if checked
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card h-100">
            <div className="card-body row g-3">
              <div className="col-md-6">
                <label className="form-label" htmlFor="fb-wrap-id">
                  Form Wrapper ID
                </label>
                <input
                  id="fb-wrap-id"
                  className="form-control"
                  placeholder="e.g., my-custom-form"
                  value={settings.form_id}
                  onChange={(event) => set({ form_id: event.target.value })}
                  onBlur={() =>
                    set({ form_id: settings.form_id.replace(/\s+/g, "-").replace(/[^\w-]/g, "") })
                  }
                />
              </div>
              <div className="col-md-6">
                <label className="form-label" htmlFor="fb-wrap-class">
                  Form Wrapper Class
                </label>
                <input
                  id="fb-wrap-class"
                  className="form-control"
                  placeholder="e.g., container my-5"
                  value={settings.form_class}
                  onChange={(event) => set({ form_class: event.target.value })}
                />
              </div>
              <div className="col-12">
                <label className="form-label" htmlFor="fb-success">
                  Success Message
                </label>
                <input
                  id="fb-success"
                  className="form-control"
                  value={settings.success_message}
                  onChange={(event) => set({ success_message: event.target.value })}
                />
                <div className="form-text">Shown to the visitor after the form is sent.</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="fb-workspace">
        <aside className="fb-palette card" aria-label="Form Fields">
          <div className="card-body">
            <h6 className="fw-semibold">Form Fields</h6>
            <div className="position-relative mb-2">
              <input
                className="form-control form-control-sm"
                placeholder="Search fields..."
                aria-label="Search fields"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              {search ? (
                <button
                  type="button"
                  className="btn btn-sm position-absolute top-0 end-0"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                >
                  <i className="bi bi-x-circle" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            {palette.map((group) => (
              <div key={group.group} className="mb-2">
                <div className="fb-palette-title">{group.group}</div>
                {group.items.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    className="fb-palette-item"
                    draggable
                    title="Drag onto the form, or click to add"
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "copy";
                      event.dataTransfer.setData("text/plain", item.type);
                      setDrag({ kind: "palette", type: item.type });
                    }}
                    onDragEnd={() => setDrag(null)}
                    onClick={() => {
                      // Click adds to the last row's first column (or a new row).
                      if (item.type === "row-layout")
                        return setRows((list) => [...list, newRow([6, 6])]);
                      if (item.type === "captcha" && captchaLimit()) return;
                      setRows((list) => {
                        const field = newField(item.type as FormFieldType);
                        const last = list[list.length - 1];
                        if (!last) {
                          const row = newRow([12]);
                          row.columns[0].fields.push(field);
                          return [row];
                        }
                        return insertField(list, last.columns[0].id, null, field);
                      });
                    }}
                  >
                    <i className={`bi bi-${item.icon}`} aria-hidden="true" /> {item.label}
                  </button>
                ))}
              </div>
            ))}
            {palette.length === 0 ? (
              <p className="small text-body-secondary">No fields match.</p>
            ) : null}
          </div>
        </aside>

        <div className="fb-canvas-wrap">
          <div
            className={`fb-canvas ${settings.hide_label ? "global-hide-labels" : ""}`}
            onDragOver={(event) => {
              if (drag) event.preventDefault();
            }}
            onDrop={(event) => {
              event.preventDefault();
              dropOnCanvas(null);
            }}
          >
            {rows.length === 0 ? (
              <div className="fb-empty">
                <i className="bi bi-arrow-down-square fs-2 d-block mb-2" aria-hidden="true" />
                Start by dragging a <strong>Row / Column Layout</strong> here, or drag fields from
                the left panel.
              </div>
            ) : null}
            {rows.map((row) => {
              const used = row.columns.reduce((sum, column) => sum + column.width, 0);
              return (
                <div
                  key={row.id}
                  className={`fb-row ${drag?.kind === "row" && drag.id === row.id ? "is-dragging" : ""}`}
                  onDragOver={(event) => {
                    if (drag?.kind === "row") {
                      event.preventDefault();
                      event.stopPropagation();
                    }
                  }}
                  onDrop={(event) => {
                    if (drag?.kind !== "row") return;
                    event.preventDefault();
                    event.stopPropagation();
                    dropOnCanvas(row.id);
                  }}
                >
                  <div className="fb-row-bar">
                    <span
                      className="fb-handle"
                      draggable
                      title="Drag to move the row"
                      onDragStart={(event) => {
                        event.dataTransfer.setData("text/plain", row.id);
                        setDrag({ kind: "row", id: row.id });
                      }}
                      onDragEnd={() => setDrag(null)}
                    >
                      <i className="bi bi-grip-vertical" aria-hidden="true" /> Row Layout
                    </span>
                    <span className="ms-auto d-flex gap-1">
                      <button
                        type="button"
                        className="btn btn-sm btn-light"
                        title="Add Column"
                        disabled={row.columns.length >= 6}
                        onClick={() =>
                          updateRow(row.id, (item) => ({
                            ...item,
                            columns: [
                              ...item.columns,
                              {
                                id: formId("col"),
                                width: Math.max(2, Math.min(4, 12 - used)) || 4,
                                fields: [],
                              },
                            ],
                          }))
                        }
                      >
                        <i className="bi bi-plus-square me-1" aria-hidden="true" />
                        Add Column
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-light"
                        title="Clone row"
                        aria-label="Clone row"
                        onClick={() =>
                          setRows((list) => {
                            if (
                              hasCaptcha &&
                              row.columns.some((column) =>
                                column.fields.some((field) => field.type === "captcha"),
                              )
                            ) {
                              captchaLimit();
                              return list;
                            }
                            const copy: FormRow = {
                              ...row,
                              id: formId("row"),
                              columns: row.columns.map((column) => ({
                                ...column,
                                id: formId("col"),
                                fields: column.fields.map(cloneField),
                              })),
                            };
                            const index = list.findIndex((item) => item.id === row.id);
                            return [...list.slice(0, index + 1), copy, ...list.slice(index + 1)];
                          })
                        }
                      >
                        <i className="bi bi-files" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-light text-danger"
                        title="Delete row"
                        aria-label="Delete row"
                        onClick={async () => {
                          const answer = await Swal.fire({
                            title: "Delete this row?",
                            text: "The row and all fields inside it are removed.",
                            icon: "warning",
                            showCancelButton: true,
                            confirmButtonColor: "#d33",
                            confirmButtonText: "Delete",
                          });
                          if (answer.isConfirmed) updateRow(row.id, () => null);
                        }}
                      >
                        <i className="bi bi-trash3" aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                  <div className="row g-2">
                    {row.columns.map((column, columnIndex) => (
                      <div key={column.id} className={`col-md-${column.width}`}>
                        <div className="fb-column">
                          <div className="fb-column-bar">
                            <button
                              type="button"
                              title="Move left"
                              aria-label="Move column left"
                              disabled={columnIndex === 0}
                              onClick={() =>
                                updateRow(row.id, (item) => {
                                  const columns = [...item.columns];
                                  [columns[columnIndex - 1], columns[columnIndex]] = [
                                    columns[columnIndex],
                                    columns[columnIndex - 1],
                                  ];
                                  return { ...item, columns };
                                })
                              }
                            >
                              <i className="bi bi-arrow-left" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              title="Decrease Width"
                              aria-label="Decrease Width"
                              disabled={column.width <= 2}
                              onClick={() =>
                                updateRow(row.id, (item) => ({
                                  ...item,
                                  columns: item.columns.map((col) =>
                                    col.id === column.id ? { ...col, width: col.width - 1 } : col,
                                  ),
                                }))
                              }
                            >
                              <i className="bi bi-dash" aria-hidden="true" />
                            </button>
                            <span className="fb-width">{column.width}/12</span>
                            <button
                              type="button"
                              title="Increase Width"
                              aria-label="Increase Width"
                              disabled={column.width >= 12}
                              onClick={() =>
                                updateRow(row.id, (item) => ({
                                  ...item,
                                  columns: item.columns.map((col) =>
                                    col.id === column.id ? { ...col, width: col.width + 1 } : col,
                                  ),
                                }))
                              }
                            >
                              <i className="bi bi-plus" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="ms-auto"
                              title="Delete Column"
                              aria-label="Delete Column"
                              onClick={async () => {
                                if (column.fields.length > 0) {
                                  const answer = await Swal.fire({
                                    title: "Delete this column?",
                                    text: "Delete this column and all fields inside it?",
                                    icon: "warning",
                                    showCancelButton: true,
                                    confirmButtonColor: "#d33",
                                    confirmButtonText: "Delete",
                                  });
                                  if (!answer.isConfirmed) return;
                                }
                                updateRow(row.id, (item) =>
                                  item.columns.length <= 1
                                    ? null
                                    : {
                                        ...item,
                                        columns: item.columns.filter((col) => col.id !== column.id),
                                      },
                                );
                              }}
                            >
                              <i className="bi bi-trash3" aria-hidden="true" />
                            </button>
                          </div>
                          <div
                            className={`fb-column-body ${drag && drag.kind !== "row" ? "is-drop" : ""}`}
                            onDragOver={(event) => {
                              if (drag && drag.kind !== "row") {
                                event.preventDefault();
                                event.stopPropagation();
                              }
                            }}
                            onDrop={(event) => {
                              if (!drag || drag.kind === "row") return;
                              event.preventDefault();
                              event.stopPropagation();
                              dropInColumn(column.id, null);
                            }}
                          >
                            {column.fields.length === 0 ? (
                              <div className="fb-column-empty">Drop fields here</div>
                            ) : null}
                            {column.fields.map((field) => (
                              <div
                                key={field.id}
                                className={`fb-field ${drag?.kind === "field" && drag.id === field.id ? "is-dragging" : ""}`}
                                onDragOver={(event) => {
                                  if (drag && drag.kind !== "row") {
                                    event.preventDefault();
                                    event.stopPropagation();
                                  }
                                }}
                                onDrop={(event) => {
                                  if (!drag || drag.kind === "row") return;
                                  event.preventDefault();
                                  event.stopPropagation();
                                  dropInColumn(column.id, field.id);
                                }}
                              >
                                <div className="fb-field-actions">
                                  <span
                                    className="fb-handle"
                                    draggable
                                    title="Drag to move"
                                    onDragStart={(event) => {
                                      event.stopPropagation();
                                      event.dataTransfer.setData("text/plain", field.id);
                                      setDrag({ kind: "field", id: field.id });
                                    }}
                                    onDragEnd={() => setDrag(null)}
                                  >
                                    <i className="bi bi-grip-vertical" aria-hidden="true" />
                                  </span>
                                  <button
                                    type="button"
                                    title="Edit"
                                    aria-label={`Edit ${field.label}`}
                                    onClick={() => setEditing(field)}
                                  >
                                    <i className="bi bi-pencil-square" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Clone"
                                    aria-label={`Clone ${field.label}`}
                                    onClick={() => {
                                      if (field.type === "captcha" && captchaLimit()) return;
                                      const index = column.fields.findIndex(
                                        (item) => item.id === field.id,
                                      );
                                      const next = column.fields[index + 1];
                                      setRows((list) =>
                                        insertField(
                                          list,
                                          column.id,
                                          next ? next.id : null,
                                          cloneField(field),
                                        ),
                                      );
                                    }}
                                  >
                                    <i className="bi bi-files" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    className="text-danger"
                                    title="Delete"
                                    aria-label={`Delete ${field.label}`}
                                    onClick={() =>
                                      setRows((list) => takeField(list, field.id).rows)
                                    }
                                  >
                                    <i className="bi bi-trash3" aria-hidden="true" />
                                  </button>
                                </div>
                                <FieldPreview
                                  field={field}
                                  hideLabels={settings.hide_label}
                                  recaptchaReady={recaptchaReady}
                                  defaultCurrency={defaultCurrency}
                                  currencySymbols={currencySymbols}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {formError ? (
            <div className="alert alert-danger mt-3 mb-0 fb-form-error">{formError}</div>
          ) : null}
          <div className="d-flex justify-content-end gap-2 mt-3">
            <AiGenerateButton
              ready={aiReady}
              title="Generate Form with AI"
              className="btn btn-warning me-auto"
              placeholder="Create a contact form with name, email, message"
              generate={generate}
            />
            <button
              type="button"
              className="btn btn-danger text-white"
              onClick={() => void clear()}
            >
              Clear
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving}
              onClick={() => void save()}
            >
              {saving ? (
                <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
              ) : (
                <i className="bi bi-check-circle me-2" aria-hidden="true" />
              )}
              Save Form
            </button>
          </div>
        </div>
      </div>

      {editing ? (
        <FieldSettings
          field={editing}
          hideLabels={settings.hide_label}
          currencies={currencies}
          defaultCurrency={defaultCurrency}
          categoryTypes={categoryTypes}
          onClose={() => setEditing(null)}
          onSave={(field) => {
            setRows((list) =>
              list.map((row) => ({
                ...row,
                columns: row.columns.map((column) => ({
                  ...column,
                  fields: column.fields.map((item) => (item.id === field.id ? field : item)),
                })),
              })),
            );
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}
