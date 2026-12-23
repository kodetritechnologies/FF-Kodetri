"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { FieldNote, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { TypeSelect } from "@/components/admin/master-ui";
import {
  superDeleteThemeCategoryAction,
  superSaveThemeCategoryAction,
} from "@/app/super-admin/(panel)/actions";

export interface CategoryOption {
  id: string;
  name: string;
  type: string;
  parent: string | null;
}

export interface EditableCategory {
  id: string;
  name: string;
  type: string;
  parent: string | null;
}

function formatTypeLabel(type: string): string {
  return type ? type[0].toUpperCase() + type.slice(1) : type;
}

function treeOrder(options: CategoryOption[], type: string, skip?: string) {
  const ofType = options.filter((opt) => opt.type === type);
  const ids = new Set(ofType.map((opt) => opt.id));
  const out: Array<{ id: string; label: string }> = [];
  const walk = (parent: string | null, depth: number) => {
    for (const opt of ofType.filter((item) =>
      parent === null ? !item.parent || !ids.has(item.parent) : item.parent === parent,
    )) {
      if (opt.id === skip) continue;
      out.push({ id: opt.id, label: `${"\u00A0\u00A0\u00A0".repeat(depth)}${depth > 0 ? "↳ " : ""}${opt.name}` });
      if (depth < 10) walk(opt.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export function PlatformCategoryEditorCard({
  editing,
  types,
  defaultType = "theme",
  options,
}: {
  editing: EditableCategory | null;
  types: string[];
  defaultType?: string;
  options: CategoryOption[];
}) {
  const [state, action, fieldsKey] = useFormAction(superSaveThemeCategoryAction);
  const [type, setType] = useState(editing?.type ?? defaultType);
  const errors = state.fieldErrors ?? {};
  const parents = useMemo(() => treeOrder(options, type, editing?.id), [options, type, editing?.id]);

  return (
    <div className="card">
      <div className="card-header d-flex justify-content-between align-items-center">
        <span className="fw-semibold">{editing ? `Edit Category: ${editing.name}` : "Add Category"}</span>
        {editing ? (
          <Link href="/super-admin/categories" className="btn btn-outline-secondary btn-sm">
            Cancel Edit
          </Link>
        ) : null}
      </div>
      <div className="card-body">
        <form action={action} noValidate>
          <FormMessage state={state} />
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <div key={`${editing?.id ?? "new"}:${fieldsKey}`} className="u-stack">
            <div>
              <label htmlFor="cat-name" className="form-label">
                Category Name <span className="text-danger">*</span>{" "}
                {editing ? null : <span className="text-body-secondary small">(one per line)</span>}
              </label>
              <textarea
                id="cat-name"
                name="name"
                rows={editing ? 1 : 3}
                style={editing ? { resize: "none" } : undefined}
                className={`form-control ${errors.name ? "is-invalid" : ""}`}
                defaultValue={editing?.name ?? ""}
                placeholder={editing ? "Travel" : "Travel\nPortfolio\nE-commerce"}
                onKeyDown={(e) => {
                  if (editing && e.key === "Enter") e.preventDefault();
                }}
              />
              <FieldNote state={state} name="name" />
            </div>

            <TypeSelect
              id="cat-type"
              label="Module / Type"
              types={types.map((item) => ({ value: item, label: formatTypeLabel(item) }))}
              value={type}
              otherBoxLabel="Specify New Module Name"
              otherPlaceholder="e.g., portfolio, plugin, addon"
              error={errors.type}
              onChange={setType}
            />

            <div>
              <label htmlFor="cat-parent" className="form-label">
                Parent
              </label>
              <select
                id="cat-parent"
                name="parent"
                className={`form-select ${errors.parent ? "is-invalid" : ""}`}
                disabled={!type || type === "other"}
                defaultValue={editing?.parent ?? ""}
                key={type}
              >
                {!type ? (
                  <option value="">Select a Module first</option>
                ) : type === "other" ? (
                  <option value="">N/A for new module</option>
                ) : (
                  <option value="">Select Parent (optional)</option>
                )}
                {type && type !== "other"
                  ? parents.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))
                  : null}
              </select>
              <FieldNote state={state} name="parent" />
            </div>
          </div>

          <div className="mt-3 d-flex gap-2">
            <SubmitButton>{editing ? "Update Category" : "Save Category"}</SubmitButton>
            {editing ? (
              <Link href="/super-admin/categories" className="btn btn-outline-secondary">
                Cancel
              </Link>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}

export function DeleteCategoryButton({ id }: { id: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button
        type="button"
        className="btn btn-outline-danger btn-sm"
        onClick={() => setConfirming(true)}
        disabled={pending}
      >
        Delete
      </button>
    );
  }

  return (
    <div className="d-inline-flex align-items-center gap-1">
      <button
        type="button"
        className="btn btn-danger btn-sm"
        disabled={pending}
        onClick={() => {
          const fd = new FormData();
          fd.set("id", id);
          startTransition(async () => {
            await superDeleteThemeCategoryAction(fd);
            setConfirming(false);
          });
        }}
      >
        {pending ? "..." : "Confirm"}
      </button>
      <button
        type="button"
        className="btn btn-outline-secondary btn-sm"
        disabled={pending}
        onClick={() => setConfirming(false)}
      >
        Cancel
      </button>
    </div>
  );
}
