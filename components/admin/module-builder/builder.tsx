"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import Swal from "sweetalert2";
import { saveModuleAction } from "@/app/admin/(panel)/modules/actions";
import { CONFIRM_COLOUR, confirmDialog } from "@/lib/confirm";
import {
  FIELD_PALETTE,
  MODULE_CATEGORIES,
  MODULE_TYPES,
  ROW_LAYOUTS,
  allFields,
  fieldTitle,
  isSlugSource,
  moduleId,
  newColumn,
  newField,
  newRow,
  newSection,
  type ModuleColumn,
  type ModuleField,
  type ModuleFieldType,
} from "@/lib/modules/fields";
import { FieldSettings } from "./field-settings";

export interface ModuleSettings {
  id: string;
  name: string;
  slug: string;
  category: string;
  type: string;
  icon: string;
  slug_key: string;
  status_column: boolean;
  manage_revision: boolean;
  soft_delete: boolean;
  sitemap: boolean;
  enable_api: boolean;
  export_to_excel: boolean;
  public_page: boolean;
}

type Drag = { kind: "column"; columnId: string } | { kind: "section"; sectionId: string } | { kind: "field"; cellId: string } | null;

/** Where the field settings window is open: a cell and whether the field is new. */
type Editing = { cellId: string; field: ModuleField; isNew: boolean } | null;

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

/** Applies `change` to the cell with this id, wherever it is. */
function mapCells(columns: ModuleColumn[], change: (cell: ModuleColumn["sections"][number]["rows"][number]["cells"][number]) => typeof cell): ModuleColumn[] {
  return columns.map((column) => ({
    ...column,
    sections: column.sections.map((section) => ({
      ...section,
      rows: section.rows.map((row) => ({ ...row, cells: row.cells.map(change) })),
    })),
  }));
}

function findCellField(columns: ModuleColumn[], cellId: string): ModuleField | null {
  for (const column of columns)
    for (const section of column.sections)
      for (const row of section.rows) for (const cell of row.cells) if (cell.id === cellId) return cell.field;
  return null;
}

export function ModuleBuilder({
  initial,
  initialLayout,
  categoryTypes,
  modules,
  isEdit,
}: {
  initial: ModuleSettings;
  initialLayout: ModuleColumn[];
  categoryTypes: string[];
  modules: Array<{ slug: string; name: string }>;
  isEdit: boolean;
}) {
  const router = useRouter();
  const [settings, setSettings] = useState<ModuleSettings>(initial);
  const [slugTouched, setSlugTouched] = useState(Boolean(initial.slug));
  const [columns, setColumns] = useState<ModuleColumn[]>(initialLayout);
  const [editing, setEditing] = useState<Editing>(null);
  const [palette, setPalette] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag>(null);
  const [dropTarget, setDropTarget] = useState("");
  const [invalid, setInvalid] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<ModuleSettings>) => setSettings((current) => ({ ...current, ...patch }));
  const fields = useMemo(() => allFields(columns), [columns]);
  const slugSources = fields.filter(isSlugSource);
  const totalWidth = columns.reduce((sum, column) => sum + column.size, 0);

  // ── Columns ──────────────────────────────────────────────────────────────
  const updateColumn = (id: string, change: (column: ModuleColumn) => ModuleColumn) =>
    setColumns((current) => current.map((column) => (column.id === id ? change(column) : column)));

  async function removeColumn(id: string) {
    const column = columns.find((item) => item.id === id);
    const hasFields = column?.sections.some((section) => section.rows.some((row) => row.cells.some((cell) => cell.field)));
    if (hasFields && !(await confirmDialog({ title: "Delete Item?", text: "This column and all its fields will be removed.", confirmText: "Yes, delete it", danger: true }))) return;
    setColumns((current) => current.filter((item) => item.id !== id));
  }

  // ── Sections ─────────────────────────────────────────────────────────────
  async function renameSection(columnId: string, sectionId: string, title: string) {
    const result = await Swal.fire({
      title: "Edit Title",
      input: "text",
      inputValue: title,
      inputAttributes: { maxlength: "100", "aria-label": "Section title" },
      showCancelButton: true,
      confirmButtonText: "Save",
      confirmButtonColor: CONFIRM_COLOUR,
      inputValidator: (value) => (value.trim() ? null : "Enter a title"),
    });
    if (!result.isConfirmed) return;
    updateColumn(columnId, (column) => ({
      ...column,
      sections: column.sections.map((section) => (section.id === sectionId ? { ...section, title: String(result.value).trim() } : section)),
    }));
  }

  async function removeSection(columnId: string, sectionId: string) {
    const section = columns.find((column) => column.id === columnId)?.sections.find((item) => item.id === sectionId);
    const hasFields = section?.rows.some((row) => row.cells.some((cell) => cell.field));
    if (hasFields && !(await confirmDialog({ title: "Delete Item?", text: "This section and its fields will be removed.", confirmText: "Yes, delete it", danger: true }))) return;
    updateColumn(columnId, (column) => ({ ...column, sections: column.sections.filter((item) => item.id !== sectionId) }));
  }

  const addRow = (columnId: string, sectionId: string, sizes: number[]) =>
    updateColumn(columnId, (column) => ({
      ...column,
      sections: column.sections.map((section) => (section.id === sectionId ? { ...section, rows: [...section.rows, newRow(sizes)] } : section)),
    }));

  // ── Rows and cells ───────────────────────────────────────────────────────
  const updateSection = (columnId: string, sectionId: string, change: (section: ModuleColumn["sections"][number]) => ModuleColumn["sections"][number]) =>
    updateColumn(columnId, (column) => ({ ...column, sections: column.sections.map((section) => (section.id === sectionId ? change(section) : section)) }));

  async function removeRow(columnId: string, sectionId: string, rowId: string) {
    const row = columns.find((column) => column.id === columnId)?.sections.find((section) => section.id === sectionId)?.rows.find((item) => item.id === rowId);
    if (row?.cells.some((cell) => cell.field) && !(await confirmDialog({ title: "Delete Item?", text: "This row and its fields will be removed.", confirmText: "Yes, delete it", danger: true }))) return;
    updateSection(columnId, sectionId, (section) => ({ ...section, rows: section.rows.filter((item) => item.id !== rowId) }));
  }

  function changeRowLayout(columnId: string, sectionId: string, rowId: string, sizes: number[]) {
    updateSection(columnId, sectionId, (section) => ({
      ...section,
      rows: section.rows.map((row) => {
        if (row.id !== rowId) return row;
        const kept = row.cells.filter((cell) => cell.field);
        if (kept.length > sizes.length) {
          void Swal.fire({ icon: "warning", title: "Not enough cells", text: `This row has ${kept.length} fields. Move or remove some first.`, confirmButtonColor: CONFIRM_COLOUR });
          return row;
        }
        return { ...row, cells: sizes.map((size, index) => ({ id: kept[index]?.id ?? moduleId("cell"), size, field: kept[index]?.field ?? null })) };
      }),
    }));
  }

  const resizeCell = (cellId: string, delta: number) => setColumns((current) => mapCells(current, (cell) => (cell.id === cellId ? { ...cell, size: Math.min(12, Math.max(1, cell.size + delta)) } : cell)));

  // ── Fields ───────────────────────────────────────────────────────────────
  function chooseType(type: ModuleFieldType) {
    if (!palette) return;
    setEditing({ cellId: palette, field: newField(type), isNew: true });
    setPalette(null);
  }

  function saveField(field: ModuleField) {
    if (!editing) return;
    setColumns((current) => mapCells(current, (cell) => (cell.id === editing.cellId ? { ...cell, field } : cell)));
    setEditing(null);
  }

  async function removeField(cellId: string) {
    const field = findCellField(columns, cellId);
    if (!(await confirmDialog({ title: "Delete Item?", text: `Remove the field "${field ? fieldTitle(field) : ""}"? Values already saved in records are kept.`, confirmText: "Yes, delete it", danger: true }))) return;
    setColumns((current) => mapCells(current, (cell) => (cell.id === cellId ? { ...cell, field: null } : cell)));
  }

  /** Copies a field into the next empty cell of its row, or a new row below. */
  function copyField(columnId: string, sectionId: string, rowId: string, cellId: string) {
    const field = findCellField(columns, cellId);
    if (!field) return;
    let name = `${field.name}_copy`;
    const used = new Set(fields.map((item) => item.name));
    for (let n = 2; used.has(name); n++) name = `${field.name}_copy${n}`;
    const copy: ModuleField = { ...structuredClone(field), id: moduleId("field"), name: field.type === "button" ? field.name : name, label: field.label };
    updateSection(columnId, sectionId, (section) => {
      const rows = [...section.rows];
      const index = rows.findIndex((row) => row.id === rowId);
      const empty = rows[index].cells.find((cell) => !cell.field);
      if (empty) rows[index] = { ...rows[index], cells: rows[index].cells.map((cell) => (cell.id === empty.id ? { ...cell, field: copy } : cell)) };
      else {
        const row = newRow([12]);
        row.cells[0].field = copy;
        rows.splice(index + 1, 0, row);
      }
      return { ...section, rows };
    });
  }

  // ── Drag and drop ────────────────────────────────────────────────────────
  function dropOnCell(targetCellId: string) {
    if (drag?.kind !== "field" || drag.cellId === targetCellId) return;
    const moving = findCellField(columns, drag.cellId);
    const there = findCellField(columns, targetCellId);
    // Dropping on a cell that holds a field swaps the two.
    setColumns((current) =>
      mapCells(current, (cell) => (cell.id === targetCellId ? { ...cell, field: moving } : cell.id === drag.cellId ? { ...cell, field: there } : cell)),
    );
  }

  function dropSection(targetColumnId: string, beforeSectionId: string | null) {
    if (drag?.kind !== "section") return;
    setColumns((current) => {
      let moving: ModuleColumn["sections"][number] | null = null;
      const without = current.map((column) => ({
        ...column,
        sections: column.sections.filter((section) => {
          if (section.id === drag.sectionId) {
            moving = section;
            return false;
          }
          return true;
        }),
      }));
      if (!moving) return current;
      return without.map((column) => {
        if (column.id !== targetColumnId) return column;
        const sections = [...column.sections];
        const at = beforeSectionId ? sections.findIndex((section) => section.id === beforeSectionId) : -1;
        sections.splice(at < 0 ? sections.length : at, 0, moving!);
        return { ...column, sections };
      });
    });
  }

  function dropColumn(beforeColumnId: string) {
    if (drag?.kind !== "column" || drag.columnId === beforeColumnId) return;
    setColumns((current) => {
      const moving = current.find((column) => column.id === drag.columnId);
      if (!moving) return current;
      const rest = current.filter((column) => column.id !== drag.columnId);
      const at = rest.findIndex((column) => column.id === beforeColumnId);
      rest.splice(at < 0 ? rest.length : at, 0, moving);
      return rest;
    });
  }

  const endDrag = () => {
    setDrag(null);
    setDropTarget("");
  };

  // ── Save ─────────────────────────────────────────────────────────────────
  async function submit() {
    const problems: Record<string, string> = {};
    if (!settings.name.trim()) problems.name = "Module Name is required";
    if (!settings.slug.trim()) problems.slug = "Slug is required";
    if (!settings.category) problems.category = "Select Module Category";
    if (!settings.type) problems.type = "Select Module Type";
    if (settings.type === "multi_page" && !settings.slug_key) problems.slug_key = "Dynamic Slug Key is required";
    const structure: string[] = [];
    if (columns.length === 0) structure.push("Module structure is required. Add at least one row and element.");
    else if (!fields.some((field) => field.type !== "button")) structure.push("Module must have at least one field (portlet).");
    setInvalid(problems);
    if (Object.keys(problems).length || structure.length) {
      await Swal.fire({
        icon: "warning",
        title: "Missing Information",
        html: [...Object.values(problems), ...structure].map((line) => `<div>${line.replace(/</g, "&lt;")}</div>`).join(""),
        confirmButtonColor: CONFIRM_COLOUR,
      });
      return;
    }

    setSaving(true);
    let result: Awaited<ReturnType<typeof saveModuleAction>>;
    try {
      result = await saveModuleAction({ ...settings, layout: columns });
    } catch {
      result = { ok: false, message: "Error submitting form" };
    }
    setSaving(false);
    if (!result.ok) {
      setInvalid(result.errors ?? {});
      await Swal.fire({ icon: "error", title: "Error", html: result.message.split("\n").map((line) => `<div>${line.replace(/</g, "&lt;")}</div>`).join(""), confirmButtonColor: CONFIRM_COLOUR });
      return;
    }
    await Swal.fire({ icon: "success", title: "Success!", text: result.message, timer: 1600, showConfirmButton: false });
    router.push("/admin/modules");
    router.refresh();
  }

  const inputClass = (name: string, base = "form-control") => `${base}${invalid[name] ? " is-invalid" : ""}`;
  const switchRow = (key: keyof ModuleSettings, label: string, hint: string) => (
    <div className="form-check form-switch mb-3">
      <label className="form-check-label fw-medium">
        <input type="checkbox" className="form-check-input" checked={settings[key] === true} onChange={(event) => set({ [key]: event.target.checked } as Partial<ModuleSettings>)} />
        {label}
      </label>
      <div className="form-text mt-0">{hint}</div>
    </div>
  );

  return (
    <div className="mb-builder">
      <div className="card mb-3">
        <div className="card-body">
          <div className="row g-3">
            <div className="col-md-6 col-xl-3">
              <label className="form-label" htmlFor="mb-name">
                Module Name<span className="text-danger"> *</span>
              </label>
              <input
                id="mb-name"
                className={inputClass("name")}
                placeholder="Enter module name"
                value={settings.name}
                maxLength={150}
                onChange={(event) => set({ name: event.target.value, ...(slugTouched ? {} : { slug: slugify(event.target.value) }) })}
              />
              {invalid.name ? <div className="invalid-feedback">{invalid.name}</div> : null}
            </div>
            <div className="col-md-6 col-xl-3">
              <label className="form-label" htmlFor="mb-slug">
                Slug<span className="text-danger"> *</span>
              </label>
              <div className="input-group has-validation">
                <span className="input-group-text">/</span>
                <input
                  id="mb-slug"
                  className={inputClass("slug")}
                  value={settings.slug}
                  maxLength={80}
                  onChange={(event) => {
                    setSlugTouched(true);
                    set({ slug: slugify(event.target.value) });
                  }}
                />
                {invalid.slug ? <div className="invalid-feedback">{invalid.slug}</div> : null}
              </div>
              <div className="form-text">Used in addresses and the API.</div>
            </div>
            <div className="col-md-4 col-xl-2">
              <label className="form-label" htmlFor="mb-category">
                Module Category<span className="text-danger"> *</span>
              </label>
              <select id="mb-category" className={inputClass("category", "form-select")} value={settings.category} onChange={(event) => set({ category: event.target.value })}>
                <option value="">Select Module Category</option>
                {MODULE_CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <div className="form-text">Sidebar section it appears in.</div>
            </div>
            <div className="col-md-4 col-xl-2">
              <label className="form-label" htmlFor="mb-type">
                Module Type<span className="text-danger"> *</span>
              </label>
              <select id="mb-type" className={inputClass("type", "form-select")} value={settings.type} onChange={(event) => set({ type: event.target.value })}>
                {MODULE_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <div className="form-text">{MODULE_TYPES.find((item) => item.value === settings.type)?.hint}</div>
            </div>
            <div className="col-md-4 col-xl-2">
              <label className="form-label" htmlFor="mb-icon">
                Module Icon
              </label>
              <div className="input-group">
                <span className="input-group-text">
                  <i className={`bi bi-${settings.icon || "grid"}`} aria-hidden="true" />
                </span>
                <input id="mb-icon" className="form-control" placeholder="Enter icon class or name" value={settings.icon} onChange={(event) => set({ icon: event.target.value.replace(/^bi[- ]+/, "").replace(/[^a-z0-9-]/g, "") })} />
              </div>
              <div className="form-text">
                A{" "}
                <a href="https://icons.getbootstrap.com/" target="_blank" rel="noreferrer">
                  Bootstrap Icons
                </a>{" "}
                name, e.g. <code>briefcase</code>.
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card mb-3">
        <div className="card-header bg-white d-flex align-items-center justify-content-between">
          <span className="fw-semibold">Structure</span>
          <span className="small text-body-secondary">
            Drag columns, sections and fields to move them. Width used: {totalWidth}/12
          </span>
        </div>
        <div className="card-body mb-canvas">
          {columns.length === 0 ? (
            <button type="button" className="mb-add-big" onClick={() => setColumns([newColumn(12)])}>
              <i className="bi bi-plus-circle me-2" aria-hidden="true" /> Click to add Structure
            </button>
          ) : (
            <div className="row g-3">
              {columns.map((column) => (
                <div
                  key={column.id}
                  className={`col-md-${column.size} ${drag?.kind === "column" && dropTarget === column.id ? "mb-drop" : ""}`}
                  onDragOver={(event) => {
                    if (drag?.kind === "column") {
                      event.preventDefault();
                      setDropTarget(column.id);
                    }
                  }}
                  onDrop={(event) => {
                    if (drag?.kind !== "column") return;
                    event.preventDefault();
                    dropColumn(column.id);
                    endDrag();
                  }}
                >
                  <div className="mb-column">
                    <div
                      className="mb-column-bar"
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = "move";
                        setDrag({ kind: "column", columnId: column.id });
                      }}
                      onDragEnd={endDrag}
                    >
                      <i className="bi bi-grip-vertical mb-handle" aria-hidden="true" />
                      <span className="small fw-semibold">Column {column.size}/12</span>
                      <span className="ms-auto d-flex gap-1">
                        <button type="button" title="Narrower" aria-label="Make column narrower" disabled={column.size <= 2} onClick={() => updateColumn(column.id, (item) => ({ ...item, size: item.size - 1 }))}>
                          <i className="bi bi-dash-lg" aria-hidden="true" />
                        </button>
                        <button type="button" title="Wider" aria-label="Make column wider" disabled={column.size >= 12} onClick={() => updateColumn(column.id, (item) => ({ ...item, size: item.size + 1 }))}>
                          <i className="bi bi-plus-lg" aria-hidden="true" />
                        </button>
                        <button type="button" title="Delete column" aria-label="Delete column" className="is-danger" onClick={() => removeColumn(column.id)}>
                          <i className="bi bi-trash" aria-hidden="true" />
                        </button>
                      </span>
                    </div>

                    {column.sections.map((section) => (
                      <div
                        key={section.id}
                        className={`card mb-section ${drag?.kind === "section" && drag.sectionId === section.id ? "is-dragging" : ""} ${drag?.kind === "section" && dropTarget === section.id ? "mb-drop" : ""}`}
                        onDragOver={(event) => {
                          if (drag?.kind === "section") {
                            event.preventDefault();
                            event.stopPropagation();
                            setDropTarget(section.id);
                          }
                        }}
                        onDrop={(event) => {
                          if (drag?.kind !== "section") return;
                          event.preventDefault();
                          event.stopPropagation();
                          dropSection(column.id, section.id);
                          endDrag();
                        }}
                      >
                        <div
                          className="card-header mb-section-head"
                          draggable
                          onDragStart={(event) => {
                            event.stopPropagation();
                            event.dataTransfer.effectAllowed = "move";
                            setDrag({ kind: "section", sectionId: section.id });
                          }}
                          onDragEnd={endDrag}
                        >
                          <i className="bi bi-grip-vertical mb-handle" aria-hidden="true" />
                          <span className="fw-semibold text-truncate">{section.title}</span>
                          <button type="button" className="mb-icon-btn" title="Edit Title" aria-label="Edit section title" onClick={() => renameSection(column.id, section.id, section.title)}>
                            <i className="bi bi-pencil" aria-hidden="true" />
                          </button>
                          <span className="ms-auto d-flex gap-1">
                            <button type="button" className="btn btn-sm btn-light" onClick={() => addRow(column.id, section.id, [12])}>
                              <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Add Row
                            </button>
                            <button type="button" className="mb-icon-btn is-danger" title="Delete section" aria-label="Delete section" onClick={() => removeSection(column.id, section.id)}>
                              <i className="bi bi-trash" aria-hidden="true" />
                            </button>
                          </span>
                        </div>
                        <div className="card-body p-2">
                          {section.rows.length === 0 ? <div className="text-body-secondary small text-center py-2">No rows yet. Use “Add New Row”.</div> : null}
                          {section.rows.map((row) => (
                            <div key={row.id} className="mb-row">
                              <div className="mb-row-bar">
                                <label className="small text-body-secondary d-flex align-items-center gap-1">
                                  Select Column Type
                                  <select
                                    className="form-select form-select-sm w-auto"
                                    value={ROW_LAYOUTS.find((layout) => layout.sizes.join() === row.cells.map((cell) => cell.size).join())?.label ?? ""}
                                    onChange={(event) => {
                                      const layout = ROW_LAYOUTS.find((item) => item.label === event.target.value);
                                      if (layout) changeRowLayout(column.id, section.id, row.id, layout.sizes);
                                    }}
                                  >
                                    <option value="" disabled>
                                      Custom
                                    </option>
                                    {ROW_LAYOUTS.map((layout) => (
                                      <option key={layout.label} value={layout.label}>
                                        {layout.label}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <button type="button" className="mb-icon-btn is-danger ms-auto" title="Delete row" aria-label="Delete row" onClick={() => removeRow(column.id, section.id, row.id)}>
                                  <i className="bi bi-x-lg" aria-hidden="true" />
                                </button>
                              </div>
                              <div className="row g-2">
                                {row.cells.map((cell) => (
                                  <div
                                    key={cell.id}
                                    className={`col-${cell.size}`}
                                    onDragOver={(event) => {
                                      if (drag?.kind === "field") {
                                        event.preventDefault();
                                        event.stopPropagation();
                                        setDropTarget(cell.id);
                                      }
                                    }}
                                    onDrop={(event) => {
                                      if (drag?.kind !== "field") return;
                                      event.preventDefault();
                                      event.stopPropagation();
                                      dropOnCell(cell.id);
                                      endDrag();
                                    }}
                                  >
                                    <div className={`mb-cell ${dropTarget === cell.id && drag?.kind === "field" ? "mb-drop" : ""}`}>
                                      <div className="mb-cell-bar">
                                        <span className="small text-body-secondary">{cell.size}/12</span>
                                        <button type="button" title="Narrower" aria-label="Make cell narrower" disabled={cell.size <= 1} onClick={() => resizeCell(cell.id, -1)}>
                                          <i className="bi bi-dash" aria-hidden="true" />
                                        </button>
                                        <button type="button" title="Wider" aria-label="Make cell wider" disabled={cell.size >= 12} onClick={() => resizeCell(cell.id, 1)}>
                                          <i className="bi bi-plus" aria-hidden="true" />
                                        </button>
                                      </div>
                                      {cell.field ? (
                                        <div
                                          className={`mb-field ${drag?.kind === "field" && drag.cellId === cell.id ? "is-dragging" : ""}`}
                                          draggable
                                          onDragStart={(event) => {
                                            event.stopPropagation();
                                            event.dataTransfer.effectAllowed = "move";
                                            setDrag({ kind: "field", cellId: cell.id });
                                          }}
                                          onDragEnd={endDrag}
                                          onDoubleClick={() => setEditing({ cellId: cell.id, field: cell.field!, isNew: false })}
                                        >
                                          <i className={`bi bi-${FIELD_PALETTE.find((item) => item.type === cell.field!.type)?.icon} mb-field-icon`} aria-hidden="true" />
                                          <div className="min-w-0">
                                            <div className="fw-semibold text-truncate">
                                              {fieldTitle(cell.field)}
                                              {cell.field.required ? <span className="text-danger"> *</span> : null}
                                            </div>
                                            <div className="small text-body-secondary text-truncate">
                                              {FIELD_PALETTE.find((item) => item.type === cell.field!.type)?.label}
                                              {cell.field.name ? <code className="ms-1">{cell.field.name}</code> : null}
                                            </div>
                                          </div>
                                          <div className="mb-field-actions">
                                            <button type="button" title="Edit field" aria-label={`Edit ${fieldTitle(cell.field)}`} onClick={() => setEditing({ cellId: cell.id, field: cell.field!, isNew: false })}>
                                              <i className="bi bi-gear" aria-hidden="true" />
                                            </button>
                                            <button type="button" title="Copy field" aria-label={`Copy ${fieldTitle(cell.field)}`} onClick={() => copyField(column.id, section.id, row.id, cell.id)}>
                                              <i className="bi bi-copy" aria-hidden="true" />
                                            </button>
                                            <button type="button" title="Delete field" aria-label={`Delete ${fieldTitle(cell.field)}`} className="is-danger" onClick={() => removeField(cell.id)}>
                                              <i className="bi bi-trash" aria-hidden="true" />
                                            </button>
                                          </div>
                                        </div>
                                      ) : (
                                        <button type="button" className="mb-cell-add" aria-label="Add a field here" title="Add a field" onClick={() => setPalette(cell.id)}>
                                          <i className="bi bi-plus-lg" aria-hidden="true" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="card-footer bg-white p-1">
                          <div className="dropdown-center d-flex justify-content-center gap-1 flex-wrap">
                            <span className="small text-body-secondary align-self-center me-1">Add New Row:</span>
                            {ROW_LAYOUTS.map((layout) => (
                              <button key={layout.label} type="button" className="btn btn-sm btn-ghost-primary" onClick={() => addRow(column.id, section.id, layout.sizes)}>
                                {layout.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      className={`mb-add-section ${drag?.kind === "section" && dropTarget === `end:${column.id}` ? "mb-drop" : ""}`}
                      onClick={() => updateColumn(column.id, (item) => ({ ...item, sections: [...item.sections, newSection()] }))}
                      onDragOver={(event) => {
                        if (drag?.kind === "section") {
                          event.preventDefault();
                          event.stopPropagation();
                          setDropTarget(`end:${column.id}`);
                        }
                      }}
                      onDrop={(event) => {
                        if (drag?.kind !== "section") return;
                        event.preventDefault();
                        event.stopPropagation();
                        dropSection(column.id, null);
                        endDrag();
                      }}
                    >
                      <i className="bi bi-plus-circle me-1" aria-hidden="true" /> Click to add More Section
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {columns.length > 0 ? (
            <div className="text-center mt-3">
              <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setColumns((current) => [...current, newColumn(totalWidth % 12 === 0 ? 6 : Math.max(2, 12 - (totalWidth % 12)))])}>
                <i className="bi bi-layout-three-columns me-1" aria-hidden="true" /> Add Column
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-4">
          <div className="card h-100">
            <div className="card-header bg-white fw-semibold">Database Options</div>
            <div className="card-body">
              {switchRow("status_column", "Status (Active/Inactive)", "Each record gets an Active/Inactive status. Inactive records are hidden on the website and in the API.")}
              {switchRow("manage_revision", "Manage Revision", "Keep a history of changes, with restore.")}
              {switchRow("soft_delete", "Soft Delete", "Deleted records go to a Trash first and can be restored.")}
              <label className="form-label fw-medium" htmlFor="mb-slug-key">
                Dynamic Slug Key{settings.type === "multi_page" ? <span className="text-danger"> *</span> : null}
              </label>
              <select id="mb-slug-key" className={inputClass("slug_key", "form-select")} value={settings.slug_key} onChange={(event) => set({ slug_key: event.target.value })}>
                <option value="">Select Slug Field</option>
                {slugSources.map((field) => (
                  <option key={field.id} value={field.name}>
                    {fieldTitle(field)} ({field.name})
                  </option>
                ))}
              </select>
              <div className={invalid.slug_key ? "invalid-feedback d-block" : "form-text"}>
                {invalid.slug_key || (slugSources.length ? "Each record's address is made from this field." : "Add an Input field of type Text first.")}
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card h-100">
            <div className="card-header bg-white fw-semibold">Options</div>
            <div className="card-body">
              {switchRow("public_page", "Show on Website", `Each record gets its own page at /${settings.slug || "module"}/record-slug and a list page at /${settings.slug || "module"}.`)}
              {switchRow("sitemap", "Is Sitemap?", "Add the record pages to sitemap.xml (needs Show on Website).")}
              {switchRow("enable_api", "Enable API", `Read records at /api/module/${settings.slug || "module"}. Writing needs the module's API key.`)}
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card h-100">
            <div className="card-header bg-white fw-semibold">Admin Options</div>
            <div className="card-body">{switchRow("export_to_excel", "Export to Excel", "An Export button on the record list downloads all records as a spreadsheet (CSV).")}</div>
          </div>
        </div>
      </div>

      <div className="d-flex gap-2 mb-4">
        <button type="button" className="btn btn-primary" disabled={saving} onClick={submit}>
          {saving ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : null}
          {isEdit ? "Update" : "Submit"}
        </button>
        <Link href="/admin/modules" className="btn btn-secondary text-white">
          Cancel
        </Link>
      </div>

      {palette ? (
        <div
          className="modal-backdrop-lite"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPalette(null);
          }}
          onKeyDown={(event) => event.key === "Escape" && setPalette(null)}
        >
          <div className="card shadow w-100" style={{ maxWidth: 720 }} role="dialog" aria-modal="true" aria-label="Add Field">
            <div className="card-header bg-white d-flex align-items-center justify-content-between">
              <span className="fw-semibold fs-6">Add Field</span>
              <button type="button" className="btn-close" aria-label="Close" onClick={() => setPalette(null)} />
            </div>
            <div className="card-body">
              <div className="mb-palette">
                {FIELD_PALETTE.map((item) => (
                  <button key={item.type} type="button" className="mb-palette-item" onClick={() => chooseType(item.type)}>
                    <i className={`bi bi-${item.icon}`} aria-hidden="true" />
                    <span className="fw-semibold">{item.label}</span>
                    <span className="small text-body-secondary">{item.hint}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {editing ? (
        <FieldSettings
          key={editing.field.id}
          field={editing.field}
          isNew={editing.isNew}
          otherNames={fields.filter((field) => field.id !== editing.field.id && field.type !== "button").map((field) => field.name)}
          categoryTypes={categoryTypes}
          modules={modules.filter((item) => item.slug !== settings.slug)}
          onSave={saveField}
          onCancel={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
