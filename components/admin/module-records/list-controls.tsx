"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Swal from "sweetalert2";
import { resetListColumnsAction, saveListColumnsAction, setRecordStatusAction } from "@/app/admin/(panel)/dynamic-module/[slug]/actions";
import { CONFIRM_COLOUR, confirmDialog, toast } from "@/lib/confirm";
import { SYSTEM_COLUMNS, type ListColumn } from "@/lib/modules/fields";

/** The Active/Inactive select in a record list row. */
export function StatusSelect({ moduleSlug, id, status }: { moduleSlug: string; id: string; status: string }) {
  const router = useRouter();
  const [value, setValue] = useState(status === "inactive" ? "inactive" : "active");
  const [pending, start] = useTransition();
  return (
    <select
      className={`form-select form-select-sm w-auto ${value === "active" ? "text-success" : "text-secondary"}`}
      aria-label="Status"
      value={value}
      disabled={pending}
      onChange={(event) => {
        const next = event.target.value;
        const before = value;
        setValue(next);
        start(async () => {
          const result = await setRecordStatusAction(moduleSlug, id, next);
          if (!result.ok) setValue(before);
          toast(result.ok ? "success" : "error", result.message);
          if (result.ok) router.refresh();
        });
      }}
    >
      <option value="active">Active</option>
      <option value="inactive">Inactive</option>
    </select>
  );
}

/** "Customise Fields": which columns the list shows, their order, and up to 2 values stacked under one. */
export function ColumnsButton({
  moduleSlug,
  fields,
  columns: initial,
  statusColumn,
}: {
  moduleSlug: string;
  fields: Array<{ name: string; label: string }>;
  columns: ListColumn[];
  statusColumn: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [columns, setColumns] = useState<ListColumn[]>(initial);
  const [saving, setSaving] = useState(false);
  const label = (name: string) =>
    fields.find((field) => field.name === name)?.label ?? SYSTEM_COLUMNS.find((column) => column.name === name)?.label ?? name;

  const move = (index: number, delta: number) =>
    setColumns((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  /** Puts a column under another one (shown in the same cell), or back on its own. */
  function stackUnder(name: string, parent: string) {
    setColumns((current) => {
      const target = current.find((column) => column.name === parent);
      if (target && target.children.length >= 2) {
        void Swal.fire({ icon: "warning", title: "Too many", text: "Each parent can only have up to 2 children.", confirmButtonColor: CONFIRM_COLOUR });
        return current;
      }
      const moving = current.find((column) => column.name === name);
      const freed = moving?.children ?? [];
      const rest = current
        .filter((column) => column.name !== name)
        .map((column) => (column.name === parent ? { ...column, children: [...column.children, name] } : column));
      // Its own stacked values become columns of their own again.
      return [...rest, ...freed.map((child) => ({ name: child, show: true, children: [] }))];
    });
  }

  const unstack = (parent: string, child: string) =>
    setColumns((current) => {
      const index = current.findIndex((column) => column.name === parent);
      const next = current.map((column) => (column.name === parent ? { ...column, children: column.children.filter((item) => item !== child) } : column));
      next.splice(index + 1, 0, { name: child, show: true, children: [] });
      return next;
    });

  async function save() {
    setSaving(true);
    const result = await saveListColumnsAction(moduleSlug, columns);
    setSaving(false);
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) {
      setOpen(false);
      router.refresh();
    }
  }

  async function reset() {
    if (!(await confirmDialog({ title: "Reset Fields?", text: "Do you want to reset the fields?", confirmText: "Yes, reset" }))) return;
    const result = await resetListColumnsAction(moduleSlug);
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) {
      setOpen(false);
      router.refresh();
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn btn-outline-primary"
        title="Customise Fields"
        onClick={() => {
          setColumns(initial);
          setOpen(true);
        }}
      >
        <i className="bi bi-sliders me-1" aria-hidden="true" /> Columns
      </button>
      {open ? (
        <div
          className="modal-backdrop-lite"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
          onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
        >
          <div className="card shadow w-100 mb-settings" style={{ maxWidth: 640 }} role="dialog" aria-modal="true" aria-label="Customise Fields">
            <div className="card-header bg-white d-flex align-items-center justify-content-between">
              <span className="fw-semibold fs-6">Customise Fields</span>
              <button type="button" className="btn-close" aria-label="Close" onClick={() => setOpen(false)} />
            </div>
            <div className="card-body mb-settings-body">
              <p className="small text-body-secondary">Tick the columns to show and put them in order. A column can hold up to 2 more values, shown under it in the same cell.</p>
              <ul className="list-group">
                {columns.map((column, index) => (
                  <li key={column.name} className="list-group-item">
                    <div className="d-flex align-items-center gap-2">
                      <input
                        type="checkbox"
                        className="form-check-input m-0"
                        checked={column.show}
                        aria-label={`Show ${label(column.name)}`}
                        onChange={(event) => setColumns((current) => current.map((item) => (item.name === column.name ? { ...item, show: event.target.checked } : item)))}
                      />
                      <span className={`fw-medium ${column.show ? "" : "text-body-secondary"}`}>{label(column.name)}</span>
                      <span className="ms-auto d-flex align-items-center gap-1">
                        <select
                          className="form-select form-select-sm w-auto"
                          aria-label={`Show ${label(column.name)} under another column`}
                          value=""
                          onChange={(event) => event.target.value && stackUnder(column.name, event.target.value)}
                        >
                          <option value="">Show under…</option>
                          {columns
                            .filter((other) => other.name !== column.name)
                            .map((other) => (
                              <option key={other.name} value={other.name}>
                                {label(other.name)}
                              </option>
                            ))}
                        </select>
                        <button type="button" className="btn btn-sm btn-ghost-secondary" aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)}>
                          <i className="bi bi-arrow-up" aria-hidden="true" />
                        </button>
                        <button type="button" className="btn btn-sm btn-ghost-secondary" aria-label="Move down" disabled={index === columns.length - 1} onClick={() => move(index, 1)}>
                          <i className="bi bi-arrow-down" aria-hidden="true" />
                        </button>
                      </span>
                    </div>
                    {column.children.map((child) => (
                      <div key={child} className="d-flex align-items-center gap-2 ms-4 mt-1 small">
                        <i className="bi bi-arrow-return-right text-body-secondary" aria-hidden="true" />
                        {label(child)}
                        <button type="button" className="btn btn-sm btn-link p-0 ms-auto" onClick={() => unstack(column.name, child)}>
                          Own column
                        </button>
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
              {!statusColumn ? <div className="form-text">Status is off for this module (Module Builder → Database Options).</div> : null}
            </div>
            <div className="card-footer bg-white d-flex justify-content-between gap-2">
              <button type="button" className="btn btn-outline-danger" onClick={reset}>
                Reset
              </button>
              <span className="d-flex gap-2">
                <button type="button" className="btn btn-secondary text-white" onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary" disabled={saving} onClick={save}>
                  Save
                </button>
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
