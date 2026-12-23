"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import { FilePickerModal } from "@/components/admin/image-field";
import { CellEditor } from "./cell-editor";
import {
  COLUMN_CLASSES,
  ROW_CLASSES,
  ROW_LAYOUTS,
  gridToHtml,
  mapColumns,
  mapRows,
  moveColumn,
  moveRow,
  newColumn,
  newRow,
  parseGridHtml,
  type GridColumn,
  type GridMode,
  type GridRow,
} from "./model";

const MODES: Array<{ mode: GridMode; label: string }> = [
  { mode: "lg", label: "Desktop" },
  { mode: "sm", label: "Tablet" },
  { mode: "xs", label: "Phone" },
];

type Drag = { kind: "row"; id: string } | { kind: "column"; id: string } | null;

interface Api {
  mode: GridMode;
  active: string | null;
  licenseKey: string;
  setActive: (id: string | null) => void;
  update: (change: (rows: GridRow[]) => GridRow[]) => void;
  live: (id: string, html: string) => void;
  done: (id: string, html: string) => void;
  pickImage: () => Promise<string | null>;
  drag: Drag;
  setDrag: (drag: Drag) => void;
}

function Tool({
  title,
  icon,
  className = "",
  onClick,
  ...rest
}: {
  title: string;
  icon: string;
  className?: string;
  onClick?: (event: React.MouseEvent) => void;
} & React.HTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title.split("\n")[0]}
      className={`ge-tool ${className}`}
      onClick={onClick}
      {...rest}
    >
      <i className={`bi bi-${icon}`} aria-hidden="true" />
    </button>
  );
}

/** The inline settings panel of a row or column: its id and the style classes it may have. */
function Details({
  elementId,
  classes,
  options,
  onChange,
}: {
  elementId: string;
  classes: string[];
  options: string[];
  onChange: (change: { elementId?: string; classes?: string[] }) => void;
}) {
  return (
    <div className="ge-details">
      <input
        className="ge-id"
        placeholder="id"
        title="Set a unique identifier"
        value={elementId}
        onChange={(event) => onChange({ elementId: event.target.value.replace(/[^\w-]/g, "") })}
      />
      <div className="btn-group flex-wrap">
        {options.map((name) => {
          const on = classes.includes(name);
          return (
            <button
              key={name}
              type="button"
              title={`Toggle "${name}" styling`}
              className={`btn btn-sm ${on ? "btn-primary active" : "btn-light"}`}
              onClick={() =>
                onChange({
                  classes: on ? classes.filter((item) => item !== name) : [...classes, name],
                })
              }
            >
              {name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RowView({ row, api }: { row: GridRow; api: Api }) {
  const [open, setOpen] = useState(false);
  const used = row.columns.reduce((sum, column) => sum + column.size[api.mode], 0);
  return (
    <div
      className={`row ge-row ${row.classes.join(" ")}`}
      onDragOver={(event) => {
        if (api.drag) event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const drag = api.drag;
        api.setDrag(null);
        if (drag?.kind === "row" && drag.id !== row.id)
          api.update((rows) => moveRow(rows, drag.id, row.id));
        if (drag?.kind === "column") api.update((rows) => moveColumn(rows, drag.id, row.id, null));
      }}
    >
      <div className="ge-tools-drawer">
        <Tool
          title="Move"
          icon="arrows-move"
          className="ge-move"
          draggable
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", row.id);
            api.setDrag({ kind: "row", id: row.id });
          }}
          onDragEnd={() => api.setDrag(null)}
        />
        <Tool
          title="Settings"
          icon="gear"
          className={open ? "is-on" : ""}
          onClick={() => setOpen((value) => !value)}
        />
        <Tool
          title="Remove row"
          icon="trash"
          onClick={async () => {
            const answer = await Swal.fire({
              title: "Delete row?",
              icon: "warning",
              showCancelButton: true,
              confirmButtonColor: "#d33",
              confirmButtonText: "Delete",
            });
            if (answer.isConfirmed)
              api.update((rows) => mapRows(rows, (item) => (item.id === row.id ? null : item)));
          }}
        />
        <Tool
          title="Add column"
          icon="plus-circle"
          className="ge-add-column"
          onClick={() =>
            api.update((rows) =>
              mapRows(rows, (item) =>
                item.id === row.id
                  ? {
                      ...item,
                      columns: [
                        ...item.columns,
                        newColumn(Math.max(1, Math.min(3, 12 - used)) || 3),
                      ],
                    }
                  : item,
              ),
            )
          }
        />
        {open ? (
          <Details
            elementId={row.elementId}
            classes={row.classes}
            options={ROW_CLASSES}
            onChange={(change) =>
              api.update((rows) =>
                mapRows(rows, (item) => (item.id === row.id ? { ...item, ...change } : item)),
              )
            }
          />
        ) : null}
      </div>
      {row.columns.map((column) => (
        <ColumnView key={column.id} column={column} rowId={row.id} api={api} />
      ))}
    </div>
  );
}

function ColumnView({ column, rowId, api }: { column: GridColumn; rowId: string; api: Api }) {
  const [open, setOpen] = useState(false);
  const size = column.size[api.mode];
  const resize = (to: number) =>
    api.update((rows) =>
      mapColumns(rows, (item) =>
        item.id === column.id
          ? { ...item, size: { ...item.size, [api.mode]: Math.min(12, Math.max(1, to)) } }
          : item,
      ),
    );
  return (
    <div
      className={`column ge-column col-${size} ${column.classes.join(" ")} ${api.active === column.id ? "is-active" : ""}`}
      onDragOver={(event) => {
        if (api.drag?.kind === "column") event.preventDefault();
      }}
      onDrop={(event) => {
        if (api.drag?.kind !== "column") return;
        event.preventDefault();
        event.stopPropagation();
        const id = api.drag.id;
        api.setDrag(null);
        api.update((rows) => moveColumn(rows, id, rowId, column.id));
      }}
    >
      <div className="ge-tools-drawer">
        <Tool
          title="Move"
          icon="arrows-move"
          className="ge-move"
          draggable
          onDragStart={(event) => {
            event.stopPropagation();
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", column.id);
            api.setDrag({ kind: "column", id: column.id });
          }}
          onDragEnd={() => api.setDrag(null)}
        />
        <Tool
          title={"Make column narrower\n(hold shift for min)"}
          icon="dash-lg"
          onClick={(event) => resize(event.shiftKey ? 1 : size - 1)}
        />
        <Tool
          title={"Make column wider\n(hold shift for max)"}
          icon="plus-lg"
          onClick={(event) => resize(event.shiftKey ? 12 : size + 1)}
        />
        <span className="ge-size" title="Width in this view, out of 12">
          {size}/12
        </span>
        <Tool
          title="Settings"
          icon="gear"
          className={open ? "is-on" : ""}
          onClick={() => setOpen((value) => !value)}
        />
        <Tool
          title="Remove col"
          icon="trash"
          onClick={async () => {
            const answer = await Swal.fire({
              title: "Delete column?",
              icon: "warning",
              showCancelButton: true,
              confirmButtonColor: "#d33",
              confirmButtonText: "Delete",
            });
            if (answer.isConfirmed)
              api.update((rows) =>
                mapColumns(rows, (item) => (item.id === column.id ? null : item)).filter(
                  (row) => row.columns.length > 0,
                ),
              );
          }}
        />
        <Tool
          title="Add row"
          icon="plus-circle"
          className="ge-add-row"
          onClick={() =>
            api.update((rows) =>
              mapColumns(rows, (item) =>
                item.id === column.id ? { ...item, rows: [...item.rows, newRow([6, 6])] } : item,
              ),
            )
          }
        />
        {open ? (
          <Details
            elementId={column.elementId}
            classes={column.classes}
            options={COLUMN_CLASSES}
            onChange={(change) =>
              api.update((rows) =>
                mapColumns(rows, (item) => (item.id === column.id ? { ...item, ...change } : item)),
              )
            }
          />
        ) : null}
      </div>
      <div
        className="ge-cell"
        onClick={() => {
          if (api.active !== column.id) api.setActive(column.id);
        }}
      >
        <CellEditor
          html={column.html}
          active={api.active === column.id}
          licenseKey={api.licenseKey}
          onLive={(html) => api.live(column.id, html)}
          onDone={(html) => api.done(column.id, html)}
          pickImage={api.pickImage}
        />
      </div>
      {column.rows.map((row) => (
        <RowView key={row.id} row={row} api={api} />
      ))}
    </div>
  );
}

/**
 * Grid editor for page content: rows of columns, each column edited with CKEditor.
 * Writes plain Bootstrap grid HTML into a hidden field named `name`.
 */
export function GridEditor({
  name,
  defaultValue,
  licenseKey,
  fileAccess,
}: {
  name: string;
  defaultValue: string;
  licenseKey: string;
  fileAccess: { canUpload: boolean; canDelete: boolean; siteUrl: string };
}) {
  const [rows, setRows] = useState<GridRow[] | null>(null);
  const [mode, setMode] = useState<GridMode>("lg");
  const [modeOpen, setModeOpen] = useState(false);
  const [source, setSource] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag>(null);
  const [picking, setPicking] = useState<((url: string | null) => void) | null>(null);
  const liveHtml = useRef(new Map<string, string>());
  const field = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLDivElement>(null);

  // DOMParser exists only in the browser, so the saved HTML is read after the first render.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the saved HTML in the browser
    setRows(parseGridHtml(defaultValue));
  }, [defaultValue]);

  const html = useMemo(() => (rows ? gridToHtml(rows) : defaultValue), [rows, defaultValue]);
  const writeField = () => {
    if (field.current && rows) field.current.value = source ?? gridToHtml(rows, liveHtml.current);
  };
  useEffect(writeField);

  // Clicking outside the grid closes the open CKEditor.
  useEffect(() => {
    if (!active) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (
        canvas.current?.contains(target) ||
        target.closest(".ck-body-wrapper, .ck, .swal2-container, .modal-backdrop-lite, .fm-overlay")
      )
        return;
      setActive(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [active]);

  const api: Api = {
    mode,
    active,
    licenseKey,
    setActive,
    update: (change) => setRows((current) => change(current ?? [])),
    live: (id, value) => {
      liveHtml.current.set(id, value);
      writeField();
    },
    done: (id, value) => {
      liveHtml.current.delete(id);
      setRows((current) =>
        mapColumns(current ?? [], (column) =>
          column.id === id ? { ...column, html: value } : column,
        ),
      );
    },
    pickImage: () => new Promise((resolve) => setPicking(() => resolve)),
    drag,
    setDrag,
  };

  function addRow(layout: number[]) {
    const row = newRow(layout);
    setRows((current) => [...(current ?? []), row]);
    setTimeout(
      () =>
        canvas.current
          ?.querySelector(`.ge-row:last-child`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      50,
    );
  }

  function toggleSource() {
    if (source === null) {
      setActive(null);
      setSource(gridToHtml(rows ?? [], liveHtml.current));
    } else {
      setRows(parseGridHtml(source));
      setSource(null);
    }
  }

  return (
    <div className="grid-editor">
      <input type="hidden" name={name} ref={field} defaultValue={html} />
      <div className="ge-mainControls">
        <div className="ge-addRowGroup btn-group" role="group" aria-label="Add a row">
          {ROW_LAYOUTS.map((layout) => (
            <button
              key={layout.join("-")}
              type="button"
              className="btn btn-sm ge-add-row-btn"
              title={`Add row ${layout.join("-")}`}
              disabled={source !== null}
              onClick={() => addRow(layout)}
            >
              <i className="bi bi-plus" aria-hidden="true" />
              <span className="ge-row-icon" aria-hidden="true">
                {layout.map((size, index) => (
                  <span key={index} style={{ flex: size }} />
                ))}
              </span>
            </button>
          ))}
        </div>
        <div className="ms-auto d-flex align-items-center gap-2">
          <div className="dropdown position-relative">
            <button
              type="button"
              className="btn btn-sm btn-primary dropdown-toggle"
              aria-expanded={modeOpen}
              onClick={() => setModeOpen((value) => !value)}
            >
              {MODES.find((item) => item.mode === mode)!.label}
            </button>
            {modeOpen ? (
              <div className="dropdown-menu show" style={{ right: 0, left: "auto" }}>
                {MODES.map((item) => (
                  <button
                    key={item.mode}
                    type="button"
                    className={`dropdown-item ${item.mode === mode ? "active" : ""}`}
                    onClick={() => {
                      setMode(item.mode);
                      setModeOpen(false);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="btn-group">
            <button
              type="button"
              className={`btn btn-sm ${source !== null ? "btn-danger active" : "btn-light border"}`}
              title="Edit Source Code"
              aria-label="Edit Source Code"
              aria-pressed={source !== null}
              onClick={toggleSource}
            >
              <i className="bi bi-chevron-left" aria-hidden="true" />
              <i className="bi bi-chevron-right" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`btn btn-sm ${preview ? "btn-danger active" : "btn-light border"}`}
              title="Preview"
              aria-label="Preview"
              aria-pressed={preview}
              disabled={source !== null}
              onClick={() => {
                setActive(null);
                setPreview((value) => !value);
              }}
            >
              <i className="bi bi-eye" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {source !== null ? (
        <textarea
          className="form-control font-monospace ge-html-output"
          aria-label="Page HTML"
          value={source}
          onChange={(event) => setSource(event.target.value)}
        />
      ) : (
        <div ref={canvas} className={`ge-canvas ge-layout-${mode} ${preview ? "" : "ge-editing"}`}>
          {rows === null ? <div className="text-body-secondary small p-3">Loading…</div> : null}
          {rows?.length === 0 ? (
            <div className="ge-empty">
              Add a row with the buttons above, then click a column to write in it.
            </div>
          ) : null}
          {rows?.map((row) => (
            <RowView key={row.id} row={row} api={api} />
          ))}
        </div>
      )}

      {picking ? (
        <FilePickerModal
          multiple={false}
          imagesOnly
          access={fileAccess}
          onClose={() => {
            picking(null);
            setPicking(null);
          }}
          onPick={(files) => {
            picking(files[0]?.url ?? null);
            setPicking(null);
          }}
        />
      ) : null}
    </div>
  );
}
