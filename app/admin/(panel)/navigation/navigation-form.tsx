"use client";

import { useMemo, useRef, useState } from "react";
import { FieldNote, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { Modal } from "@/components/admin/modal";
import { MAX_MENU_DEPTH, MENU_LOCATIONS } from "@/lib/cms/menu-locations";
import { confirmDialog, toast } from "@/lib/confirm";
import { saveNavigationAction } from "./actions";
import { getItem, moveItem, nudge, removeAt, updateAt, type Path, type TreeItem } from "./tree";

export interface SourcePage {
  id: string;
  name: string;
  slug: string;
}

export interface SourceCategory {
  id: string;
  name: string;
  slug: string;
  type: string;
  depth: number;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[_\s]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const samePath = (a: Path | null, b: Path) => a !== null && a.length === b.length && a.every((value, index) => value === b[index]);

export function NavigationForm({
  pages,
  categories,
  navigation,
}: {
  pages: SourcePage[];
  categories: SourceCategory[];
  navigation?: { id: string; name: string; tree: TreeItem[] };
}) {
  const [state, action] = useFormAction(saveNavigationAction);
  const [location, setLocation] = useState(navigation?.name ?? "");
  const [tree, setTree] = useState<TreeItem[]>(navigation?.tree ?? []);
  const [pageSearch, setPageSearch] = useState("");
  const [pickedPages, setPickedPages] = useState<string[]>([]);
  const [pickedCategories, setPickedCategories] = useState<string[]>([]);
  const [custom, setCustom] = useState({ title: "", link: "" });
  const [editing, setEditing] = useState<Path | null>(null);
  const [draft, setDraft] = useState({ text: "", link: "", icon: "" });
  const [drag, setDrag] = useState<Path | null>(null);
  const [drop, setDrop] = useState<{ path: Path; mode: "before" | "child" } | null>(null);
  const customCount = useRef(0);

  const visiblePages = useMemo(() => {
    const term = pageSearch.trim().toLowerCase();
    return term ? pages.filter((page) => page.name.toLowerCase().includes(term)) : pages;
  }, [pages, pageSearch]);

  const categoryTypes = useMemo(() => [...new Set(categories.map((category) => category.type))], [categories]);

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id]);

  function addPages() {
    const chosen = pages.filter((page) => pickedPages.includes(page.id));
    if (chosen.length === 0) return;
    setTree((current) => [
      ...current,
      ...chosen.map((page): TreeItem => ({ id: `page-${page.id}`, text: page.name, slug: page.slug, type: "page", link: `/${page.slug}`, icon: "", children: [] })),
    ]);
    setPickedPages([]);
  }

  function addCategories(type: string) {
    const chosen = categories.filter((category) => category.type === type && pickedCategories.includes(category.id));
    if (chosen.length === 0) return;
    setTree((current) => [
      ...current,
      ...chosen.map((category): TreeItem => ({ id: `category-${category.id}`, text: category.name, slug: category.slug, type: "category", link: `/category/${category.slug}`, icon: "", children: [] })),
    ]);
    setPickedCategories((current) => current.filter((id) => !chosen.some((category) => category.id === id)));
  }

  function addCustom() {
    const title = custom.title.trim();
    const link = custom.link.trim();
    if (!title || !link) {
      toast("error", "Please provide a title and a link/URL.");
      return;
    }
    if (!/^(\/|#|https?:\/\/|mailto:|tel:)/i.test(link)) {
      toast("error", "The link must start with / or http.");
      return;
    }
    customCount.current += 1;
    setTree((current) => [
      ...current,
      { id: `custom-${Date.now()}-${customCount.current}`, text: title, slug: slugify(title), type: "custom", link, icon: "", children: [] },
    ]);
    setCustom({ title: "", link: "" });
  }

  function apply(next: TreeItem[] | null, refusal: string) {
    if (next) setTree(next);
    else toast("error", refusal);
  }

  function renderItems(items: TreeItem[], parent: Path) {
    return items.map((item, index) => {
      const path = [...parent, index];
      const isTarget = drop !== null && samePath(drop.path, path);
      return (
        <li key={`${item.id}-${path.join(".")}`}>
          <div
            className={`sort-row ${samePath(drag, path) ? "is-dragging" : ""} ${isTarget ? (drop!.mode === "child" ? "is-target is-target-child" : "is-target") : ""}`}
            draggable
            onDragStart={(event) => {
              event.stopPropagation();
              event.dataTransfer.effectAllowed = "move";
              setDrag(path);
            }}
            onDragOver={(event) => {
              if (!drag) return;
              event.preventDefault();
              event.stopPropagation();
              // Dropping on the right half nests the item under this one.
              const box = event.currentTarget.getBoundingClientRect();
              const mode = event.clientX - box.left > box.width / 2 ? "child" : "before";
              if (!isTarget || drop!.mode !== mode) setDrop({ path, mode });
            }}
            onDrop={(event) => {
              event.preventDefault();
              event.stopPropagation();
              if (drag && drop && !samePath(drag, drop.path)) {
                apply(moveItem(tree, drag, drop.path, drop.mode, MAX_MENU_DEPTH), `Menus can be at most ${MAX_MENU_DEPTH} levels deep, and an item cannot go inside itself.`);
              }
              setDrag(null);
              setDrop(null);
            }}
            onDragEnd={() => {
              setDrag(null);
              setDrop(null);
            }}
          >
            <i className="bi bi-grip-vertical drag-handle" aria-hidden="true" />
            <div className="flex-fill" style={{ minWidth: 0 }}>
              <div className="fw-semibold text-truncate">
                {item.icon ? <i className={`${item.icon} me-1`} aria-hidden="true" /> : null}
                {item.text}
              </div>
              <div className="text-body-secondary small text-truncate">
                <span className="badge bg-secondary me-1">{item.type}</span>
                {item.link}
              </div>
            </div>
            <div className="d-flex gap-1">
              <button type="button" className="btn btn-sm btn-ghost-secondary" title="Move up" aria-label={`Move ${item.text} up`} onClick={() => apply(nudge(tree, path, "up", MAX_MENU_DEPTH), "It is already first.")}>
                <i className="bi bi-arrow-up" aria-hidden="true" />
              </button>
              <button type="button" className="btn btn-sm btn-ghost-secondary" title="Move down" aria-label={`Move ${item.text} down`} onClick={() => apply(nudge(tree, path, "down", MAX_MENU_DEPTH), "It is already last.")}>
                <i className="bi bi-arrow-down" aria-hidden="true" />
              </button>
              <button type="button" className="btn btn-sm btn-ghost-secondary" title="Move out one level" aria-label={`Move ${item.text} out one level`} onClick={() => apply(nudge(tree, path, "out", MAX_MENU_DEPTH), "It is already at the top level.")}>
                <i className="bi bi-arrow-left" aria-hidden="true" />
              </button>
              <button type="button" className="btn btn-sm btn-ghost-secondary" title="Make sub-item of the item above" aria-label={`Make ${item.text} a sub-item`} onClick={() => apply(nudge(tree, path, "in", MAX_MENU_DEPTH), `There is no item above it, or the menu would be deeper than ${MAX_MENU_DEPTH} levels.`)}>
                <i className="bi bi-arrow-right" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost-primary"
                title="Edit"
                aria-label={`Edit ${item.text}`}
                onClick={() => {
                  setDraft({ text: item.text, link: item.link, icon: item.icon });
                  setEditing(path);
                }}
              >
                <i className="bi bi-pencil" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost-danger"
                title="Delete"
                aria-label={`Delete ${item.text}`}
                onClick={async () => {
                  if (await confirmDialog({ title: "Are you sure?", text: `You are about to delete "${item.text}" and all its sub-items!`, confirmText: "Yes, delete it!", danger: true })) {
                    setTree((current) => removeAt(current, path));
                  }
                }}
              >
                <i className="bi bi-trash" aria-hidden="true" />
              </button>
            </div>
          </div>
          {item.children.length > 0 ? <ul>{renderItems(item.children, path)}</ul> : null}
        </li>
      );
    });
  }

  const editingItem = editing ? getItem(tree, editing) : null;

  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {navigation ? <input type="hidden" name="id" value={navigation.id} /> : null}
      <input type="hidden" name="value" value={JSON.stringify(tree)} />

      <div className="card mb-3">
        <div className="card-body">
          <div className="row g-3 align-items-end">
            <div className="col-md">
              <label htmlFor="name" className="form-label">
                Select Navigation Name <span className="text-danger">*</span>
              </label>
              <select id="name" name="name" className={`form-select ${state.fieldErrors?.name ? "is-invalid" : ""}`} value={location} onChange={(event) => setLocation(event.target.value)}>
                <option value="">Select Navigation</option>
                {MENU_LOCATIONS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name} ({entry.type})
                  </option>
                ))}
              </select>
              <FieldNote state={state} name="name" />
            </div>
            <div className="col-md-auto">
              <SubmitButton>{navigation ? "Update" : "Submit"}</SubmitButton>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-4">
          <div className="card mb-3">
            <div className="card-header card-header-dark">Available Pages</div>
            <div className="card-body">
              <input type="search" className="form-control mb-2" placeholder="Search pages..." aria-label="Search pages" value={pageSearch} onChange={(event) => setPageSearch(event.target.value)} />
              <div className="pick-list">
                {visiblePages.length === 0 ? <p className="text-body-secondary mb-0">No pages found.</p> : null}
                {visiblePages.map((page) => (
                  <div className="form-check" key={page.id}>
                    <input type="checkbox" className="form-check-input" id={`page-${page.id}`} checked={pickedPages.includes(page.id)} onChange={() => setPickedPages((current) => toggle(current, page.id))} />
                    <label className="form-check-label" htmlFor={`page-${page.id}`}>
                      {page.name}
                    </label>
                  </div>
                ))}
              </div>
            </div>
            <div className="card-footer bg-white">
              <button type="button" className="btn btn-primary btn-sm" onClick={addPages} disabled={pickedPages.length === 0}>
                Add Pages
              </button>
            </div>
          </div>

          {categoryTypes.map((type) => (
            <div className="card mb-3" key={type}>
              <div className="card-header card-header-dark text-capitalize">{type} Category</div>
              <div className="card-body pick-list">
                {categories
                  .filter((category) => category.type === type)
                  .map((category) => (
                    <div className="form-check" key={category.id} style={{ marginLeft: category.depth * 20 }}>
                      <input type="checkbox" className="form-check-input" id={`cat-${category.id}`} checked={pickedCategories.includes(category.id)} onChange={() => setPickedCategories((current) => toggle(current, category.id))} />
                      <label className="form-check-label" htmlFor={`cat-${category.id}`}>
                        {category.depth > 0 ? "└─ " : ""}
                        {category.name} ({category.type})
                      </label>
                    </div>
                  ))}
              </div>
              <div className="card-footer bg-white">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => addCategories(type)}>
                  Add Categories
                </button>
              </div>
            </div>
          ))}

          <div className="card">
            <div className="card-header card-header-dark">Add Custom Menu Item</div>
            <div className="card-body u-stack">
              <input className="form-control" placeholder="Menu Title" aria-label="Menu Title" maxLength={150} value={custom.title} onChange={(event) => setCustom({ ...custom, title: event.target.value })} />
              <input className="form-control" placeholder="Link/URL" aria-label="Link/URL" maxLength={500} value={custom.link} onChange={(event) => setCustom({ ...custom, link: event.target.value })} />
              <button type="button" className="btn btn-primary btn-sm" onClick={addCustom}>
                <i className="bi bi-plus-circle me-1" aria-hidden="true" /> Add Menu Item
              </button>
            </div>
          </div>
        </div>

        <div className="col-lg-8">
          <div className="card">
            <div className="card-header card-header-dark">Navigation Structure</div>
            <div className="card-body">
              {tree.length === 0 ? (
                <p className="text-body-secondary mb-0">The menu is empty. Add pages, categories or custom links from the left.</p>
              ) : (
                <>
                  <ul className="menu-tree">{renderItems(tree, [])}</ul>
                  <p className="form-text mb-0 mt-3">
                    Drag an item onto the left half of another to place it before, or onto the right half to make it a sub-item. Up to {MAX_MENU_DEPTH} levels.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {editing && editingItem ? (
        <Modal
          title="Edit Menu Item"
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary text-white" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  // Empty text or link keeps the old value; the icon may be cleared.
                  setTree((current) =>
                    updateAt(current, editing, {
                      text: draft.text.trim() || editingItem.text,
                      link: draft.link.trim() || editingItem.link,
                      icon: draft.icon.replace(/[^A-Za-z0-9 _-]/g, "").trim(),
                    }),
                  );
                  setEditing(null);
                }}
              >
                Save Changes
              </button>
            </>
          }
        >
          <div>
            <label htmlFor="item-text" className="form-label">
              Menu Text
            </label>
            <input id="item-text" className="form-control" maxLength={150} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
          </div>
          <div>
            <label htmlFor="item-type" className="form-label">
              Type
            </label>
            <input id="item-type" className="form-control" value={editingItem.type} disabled />
          </div>
          <div>
            <label htmlFor="item-link" className="form-label">
              Link/URL
            </label>
            <input id="item-link" className="form-control" maxLength={500} value={draft.link} onChange={(event) => setDraft({ ...draft, link: event.target.value })} />
          </div>
          <div>
            <label htmlFor="item-icon" className="form-label">
              Icon
            </label>
            <input id="item-icon" className="form-control" placeholder="e.g. bi bi-house" maxLength={80} value={draft.icon} onChange={(event) => setDraft({ ...draft, icon: event.target.value })} />
          </div>
        </Modal>
      ) : null}
    </form>
  );
}
