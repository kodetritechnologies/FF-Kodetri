"use client";

import { useState } from "react";
import { createBlogCategoriesAction } from "@/app/admin/(panel)/blogs/taxonomy-actions";
import { toast } from "@/lib/confirm";

export interface CategoryNode {
  id: string;
  name: string;
  parent: string | null;
}

/**
 * Checkbox tree of blog categories with an "Add New" popup.
 * Ticked ids are submitted as repeated "categories" fields.
 */
export function CategoryTree({
  initial,
  selected,
  canAdd,
  type = "blog",
}: {
  initial: CategoryNode[];
  selected: string[];
  canAdd: boolean;
  type?: "blog" | "product";
}) {
  const [nodes, setNodes] = useState(initial);
  const [checked, setChecked] = useState(() => new Set(selected));
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState("");
  const [parent, setParent] = useState("");
  const [featured, setFeatured] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const known = new Set(nodes.map((node) => node.id));
  const childrenOf = (id: string | null) =>
    // A category whose parent was deleted is shown at the top level.
    nodes.filter((node) => (id === null ? node.parent === null || !known.has(node.parent) : node.parent === id));

  function toggle(id: string) {
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function renderLevel(parentId: string | null, depth: number): React.ReactNode {
    if (depth > 8) return null;
    const items = childrenOf(parentId);
    if (items.length === 0) return null;
    return (
      <ul className="list-unstyled mb-0" style={depth > 0 ? { paddingInlineStart: 22 } : undefined}>
        {items.map((node) => (
          <li key={node.id}>
            <div className="form-check">
              <input
                type="checkbox"
                className="form-check-input"
                id={`category-${node.id}`}
                name="categories"
                value={node.id}
                checked={checked.has(node.id)}
                onChange={() => toggle(node.id)}
              />
              <label className="form-check-label" htmlFor={`category-${node.id}`}>
                {node.name}
              </label>
            </div>
            {renderLevel(node.id, depth + 1)}
          </li>
        ))}
      </ul>
    );
  }

  async function create() {
    const list = names
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (list.length === 0) {
      setError("At least one name is required");
      return;
    }
    setSaving(true);
    setError("");
    const result = await createBlogCategoriesAction({ names: list, parent, featured, type }).catch(() => ({
      ok: false as const,
      error: "The server could not be reached. Please try again.",
      created: undefined,
    }));
    setSaving(false);
    if (!result.ok || !result.created) {
      setError(result.error || "The categories could not be created.");
      return;
    }
    setNodes((current) => [...current, ...result.created!]);
    setNames("");
    setParent("");
    setFeatured(false);
    setOpen(false);
    toast("success", `${result.created.length} category(s) created successfully.`);
  }

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-2">
        <span className="form-label mb-0">Select Your Blog Category</span>
        {canAdd ? (
          <button type="button" className="btn btn-sm btn-info text-white" onClick={() => setOpen(true)}>
            + Add New
          </button>
        ) : null}
      </div>

      <div className="pick-list border rounded p-2">
        {nodes.length === 0 ? <div className="text-body-secondary small">No categories yet.</div> : renderLevel(null, 0)}
      </div>

      {open ? (
        <div className="modal-backdrop-lite" role="dialog" aria-modal="true" aria-labelledby="add-category-title">
          <div className="modal-dialog w-100" style={{ maxWidth: 480, margin: "8vh auto" }}>
            <div className="modal-content">
              <div className="modal-header">
                <h2 className="modal-title fs-6" id="add-category-title">
                  Add New Category (Blog)
                </h2>
                <button type="button" className="btn-close" aria-label="Close" onClick={() => setOpen(false)} />
              </div>
              <div className="modal-body u-stack">
                <div>
                  <label htmlFor="new-category-names" className="form-label">
                    Names (one per line) <span className="text-danger">*</span>
                  </label>
                  <textarea
                    id="new-category-names"
                    rows={4}
                    className={`form-control ${error ? "is-invalid" : ""}`}
                    value={names}
                    onChange={(event) => setNames(event.target.value)}
                  />
                  {error ? (
                    <div className="invalid-feedback d-block" role="alert">
                      {error}
                    </div>
                  ) : null}
                </div>
                <div>
                  <label htmlFor="new-category-parent" className="form-label">
                    Parent Category
                  </label>
                  <select id="new-category-parent" className="form-select" value={parent} onChange={(event) => setParent(event.target.value)}>
                    <option value="">(Top Level)</option>
                    {nodes.map((node) => (
                      <option key={node.id} value={node.id}>
                        {node.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-check form-switch">
                  <input type="checkbox" role="switch" className="form-check-input" id="new-category-featured" checked={featured} onChange={(event) => setFeatured(event.target.checked)} />
                  <label className="form-check-label" htmlFor="new-category-featured">
                    Featured Category?
                  </label>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary text-white" onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-dark" disabled={saving} onClick={create}>
                  {saving ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : null}
                  Create
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
