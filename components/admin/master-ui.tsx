"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import Swal from "sweetalert2";
import { toast } from "@/lib/confirm";

export interface MasterActionResult {
  ok: boolean;
  message: string;
}

/** Card with the dark header used by every master form. */
export function FormCard({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="card mb-3">
      <div className="card-header card-header-dark">{title}</div>
      <div className="card-body u-stack">{children}</div>
      <div className="card-footer bg-white d-flex gap-2">{footer}</div>
    </div>
  );
}

/**
 * "Type" select: the known types plus "Other", which opens a box for a new type name.
 * Submits `type` (the picked value or "other") and `type_other`.
 */
export function TypeSelect({
  id = "type",
  label = "Type",
  types,
  value,
  placeholder = "Select Type",
  otherLabel = "Other",
  otherBoxLabel = "Specify New Type Name",
  otherPlaceholder = "e.g., Events",
  error,
  onChange,
}: {
  id?: string;
  label?: string;
  types: Array<{ value: string; label: string }>;
  value: string;
  placeholder?: string;
  otherLabel?: string;
  otherBoxLabel?: string;
  otherPlaceholder?: string;
  error?: string;
  onChange?: (type: string) => void;
}) {
  const known = types.some((type) => type.value === value);
  const [picked, setPicked] = useState(value === "" ? "" : known ? value : "other");
  return (
    <div>
      <label htmlFor={id} className="form-label">
        {label} <span className="text-danger">*</span>
      </label>
      <select
        id={id}
        name="type"
        className={`form-select ${error ? "is-invalid" : ""}`}
        value={picked}
        onChange={(event) => {
          setPicked(event.target.value);
          onChange?.(event.target.value);
        }}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {types.map((type) => (
          <option key={type.value} value={type.value}>
            {type.label}
          </option>
        ))}
        <option value="other">{otherLabel}</option>
      </select>
      {picked === "other" ? (
        <div className="mt-2">
          <label htmlFor={`${id}_other`} className="form-label">
            {otherBoxLabel} <span className="text-danger">*</span>
          </label>
          <input
            id={`${id}_other`}
            name="type_other"
            className={`form-control ${error ? "is-invalid" : ""}`}
            placeholder={otherPlaceholder}
            defaultValue={known || value === "other" ? "" : value}
            maxLength={50}
          />
        </div>
      ) : null}
      {error ? <div className="invalid-feedback d-block">{error}</div> : null}
    </div>
  );
}

/** Asks for confirmation, runs a delete action, then refreshes (or goes back to the list). */
export async function confirmAndDelete(options: {
  title: string;
  html: string;
  confirmText?: string;
  run: () => Promise<MasterActionResult>;
}): Promise<boolean> {
  const answer = await Swal.fire({
    title: options.title,
    html: options.html,
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: options.confirmText ?? "Yes, delete permanently",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#dc3545",
    cancelButtonColor: "#6c757d",
    focusCancel: true,
  });
  if (!answer.isConfirmed) return false;
  let result: MasterActionResult;
  try {
    result = await options.run();
  } catch {
    result = { ok: false, message: "The server could not be reached. Please try again." };
  }
  if (result.ok) toast("success", result.message);
  else
    await Swal.fire({
      title: "Error!",
      text: result.message,
      icon: "error",
      confirmButtonColor: "#1c4179",
    });
  return result.ok;
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Red trash icon in a table row: permanently deletes one record. */
export function DeleteIcon({
  name,
  run,
  listHref,
  editingThis = false,
  title = "Permanent Delete",
  html,
}: {
  name: string;
  run: () => Promise<MasterActionResult>;
  /** Where to go after deleting the record that is open in the form. */
  listHref: string;
  editingThis?: boolean;
  title?: string;
  html?: string;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-sm btn-ghost-danger"
      title={title}
      aria-label={`${title}: ${name}`}
      onClick={async () => {
        const ok = await confirmAndDelete({
          title: "Permanently Delete?",
          html:
            html ??
            `Are you sure you want to permanently delete <strong>"${escapeHtml(name)}"</strong>? This action cannot be undone!`,
          run,
        });
        if (!ok) return;
        if (editingThis) router.push(listHref);
        else router.refresh();
      }}
    >
      <i className="bi bi-trash" aria-hidden="true" />
    </button>
  );
}

export function EditIcon({ href, title }: { href: string; title: string }) {
  return (
    <Link href={href} className="btn btn-sm btn-ghost-primary" title={title} aria-label={title}>
      <i className="bi bi-pencil" aria-hidden="true" />
    </Link>
  );
}

/**
 * Table wrapper with row checkboxes (data-select-row / data-select-all) and the floating
 * "N item(s) selected" panel that deletes the ticked rows.
 */
export function BulkDelete({
  run,
  children,
}: {
  run: (ids: string[]) => Promise<MasterActionResult>;
  children: ReactNode;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string[]>([]);

  function sync() {
    const boxes = [...(ref.current?.querySelectorAll<HTMLInputElement>("[data-select-row]") ?? [])];
    const ticked = boxes.filter((box) => box.checked);
    boxes.forEach((box) => box.closest("tr")?.classList.toggle("table-active", box.checked));
    const all = ref.current?.querySelector<HTMLInputElement>("[data-select-all]");
    if (all) {
      all.checked = boxes.length > 0 && ticked.length === boxes.length;
      all.indeterminate = ticked.length > 0 && ticked.length < boxes.length;
    }
    setSelected(ticked.map((box) => box.value));
  }

  function clear() {
    ref.current
      ?.querySelectorAll<HTMLInputElement>("[data-select-row], [data-select-all]")
      .forEach((box) => (box.checked = false));
    sync();
  }

  return (
    <div
      ref={ref}
      onChange={(event) => {
        const target = event.target as HTMLInputElement;
        if (target.matches("[data-select-all]")) {
          ref.current
            ?.querySelectorAll<HTMLInputElement>("[data-select-row]")
            .forEach((box) => (box.checked = target.checked));
        }
        if (target.matches("[data-select-all], [data-select-row]")) sync();
      }}
    >
      {children}
      {selected.length > 0 ? (
        <div
          className="card shadow position-fixed"
          style={{ right: 24, bottom: 24, zIndex: 1040 }}
          role="region"
          aria-label="Bulk actions"
        >
          <div className="card-body d-flex flex-wrap align-items-center gap-2 py-2">
            <span className="fw-semibold me-2">{selected.length} item(s) selected</span>
            <button
              type="button"
              className="btn btn-sm btn-danger text-white"
              onClick={async () => {
                const ok = await confirmAndDelete({
                  title: `Delete ${selected.length} Items?`,
                  html: `Are you sure you want to permanently delete ${selected.length} selected item(s)? This action cannot be undone!`,
                  run: () => run(selected),
                });
                if (ok) {
                  clear();
                  router.refresh();
                }
              }}
            >
              <i className="bi bi-trash me-1" aria-hidden="true" /> Delete Selected
            </button>
            <button type="button" className="btn btn-sm btn-secondary text-white" onClick={clear}>
              Clear Selection
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export interface TreeNode {
  id: string;
  label: string;
  parent: string | null;
}

/**
 * A hierarchy list (like a file tree) with dotted guide lines: click a name to edit it,
 * the red icon deletes it together with everything below it.
 */
export function TreeView({
  nodes,
  listHref,
  remove,
  deleteHtml,
  canDelete = true,
  icon,
  activeId,
  empty,
}: {
  nodes: TreeNode[];
  /** List address; a node opens at `${listHref}/<id>/edit`. */
  listHref: string;
  remove: (id: string) => Promise<MasterActionResult>;
  /** Confirmation text; "{name}" is replaced by the node's label. */
  deleteHtml: string;
  canDelete?: boolean;
  icon?: string;
  activeId?: string;
  empty: string;
}) {
  const router = useRouter();
  const known = new Set(nodes.map((node) => node.id));
  const childrenOf = (id: string | null) =>
    nodes.filter((node) =>
      id === null ? !node.parent || !known.has(node.parent) : node.parent === id,
    );

  function level(parent: string | null, depth: number): ReactNode {
    const items = childrenOf(parent);
    if (items.length === 0 || depth > 12) return null;
    return (
      <ul className={`tree-level ${depth === 0 ? "is-root" : ""}`}>
        {items.map((node) => (
          <li key={node.id}>
            <div className={`tree-node ${node.id === activeId ? "is-active" : ""}`}>
              <Link href={`${listHref}/${node.id}/edit`} className="tree-label">
                {icon ? <i className={`bi bi-${icon} me-1`} aria-hidden="true" /> : null}
                {node.label}
              </Link>
              {canDelete ? (
                <button
                  type="button"
                  className="tree-delete"
                  title={`Delete ${node.label}`}
                  aria-label={`Delete ${node.label}`}
                  onClick={async () => {
                    const ok = await confirmAndDelete({
                      title: `Delete "${node.label}"?`,
                      html: deleteHtml.replace("{name}", escapeHtml(node.label)),
                      confirmText: "Yes, do it!",
                      run: () => remove(node.id),
                    });
                    if (!ok) return;
                    if (activeId && (node.id === activeId || !nodes.some((n) => n.id === activeId)))
                      router.push(listHref);
                    else router.refresh();
                  }}
                >
                  <i className="bi bi-trash" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            {level(node.id, depth + 1)}
          </li>
        ))}
      </ul>
    );
  }

  if (nodes.length === 0) return <p className="text-body-secondary mb-0">{empty}</p>;
  return <div className="tree">{level(null, 0)}</div>;
}
