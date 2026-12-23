"use client";

import { useMemo, useState } from "react";
import {
  BLOCKS,
  LAYOUTS,
  TEMPLATES,
  blockDef,
  createBlock,
  createThemeSection,
  sectionWithWidths,
} from "@/lib/builder/blocks";
import { defaultThemeProps } from "@/lib/theme/defaults";
import { themeSectionFile } from "@/lib/theme/types";
import { findBlock, findColumn, insertBlock, insertSection, withNewIds } from "@/lib/builder/tree";
import type { Section } from "@/lib/builder/types";
import { useBuilder } from "./context";

/** Where a clicked block goes: after the selected block, into the selected column, or a new section. */
function addBlock(type: string, api: ReturnType<typeof useBuilder>) {
  const { sections, selection, commit, select } = api;
  const block = createBlock(type);
  if (selection?.kind === "block") {
    const found = findBlock(sections, selection.id);
    if (found) {
      commit(insertBlock(sections, found.column.id, found.index + 1, block));
      select({ kind: "block", id: block.id });
      return;
    }
  }
  let columnId: string | null = null;
  if (selection?.kind === "column" && findColumn(sections, selection.id)) columnId = selection.id;
  if (selection?.kind === "section")
    columnId = sections.find((section) => section.id === selection.id)?.columns[0]?.id ?? null;
  if (columnId) {
    const column = findColumn(sections, columnId)!.column;
    commit(insertBlock(sections, columnId, column.blocks.length, block));
  } else {
    const section = sectionWithWidths([12]);
    section.columns[0].blocks.push(block);
    commit(insertSection(sections, sections.length, section));
  }
  select({ kind: "block", id: block.id });
}

function addSection(section: Section, api: ReturnType<typeof useBuilder>) {
  const { sections, selection, commit, select } = api;
  // A new section goes after the selected one, otherwise at the end.
  const after =
    selection?.kind === "section" ? sections.findIndex((item) => item.id === selection.id) : -1;
  commit(insertSection(sections, after >= 0 ? after + 1 : sections.length, section));
  select({ kind: "section", id: section.id });
}

function BlocksTab() {
  const api = useBuilder();
  const [search, setSearch] = useState("");
  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    const matches = BLOCKS.filter(
      (block) =>
        !term ||
        block.label.toLowerCase().includes(term) ||
        block.description.toLowerCase().includes(term),
    );
    return ["Basic", "Media", "Content", "Website"]
      .map((group) => ({ group, items: matches.filter((block) => block.group === group) }))
      .filter((entry) => entry.items.length > 0);
  }, [search]);

  return (
    <div className="vb-panel-body">
      <input
        type="search"
        className="form-control form-control-sm mb-3"
        placeholder="Search blocks..."
        aria-label="Search blocks"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {groups.length === 0 ? <p className="small text-body-secondary">No blocks match.</p> : null}
      {groups.map(({ group, items }) => (
        <div key={group} className="mb-3">
          <div className="vb-group-title">{group}</div>
          <div className="vb-block-grid">
            {items.map((block) => (
              <button
                key={block.type}
                type="button"
                className="vb-library-item"
                draggable
                title={`${block.description}. Drag onto the page or click to add.`}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "copy";
                  event.dataTransfer.setData("text/plain", block.type);
                  api.setDrag({ kind: "new-block", type: block.type });
                }}
                onDragEnd={() => api.setDrag(null)}
                onClick={() => addBlock(block.type, api)}
              >
                <i className={`bi bi-${block.icon}`} aria-hidden="true" />
                <span>{block.label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SectionsTab() {
  const api = useBuilder();
  return (
    <div className="vb-panel-body">
      <div className="vb-group-title">Empty layouts</div>
      <div className="d-grid gap-2 mb-3">
        {LAYOUTS.map((layout) => (
          <button
            key={layout.label}
            type="button"
            className="vb-layout-item"
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData("text/plain", layout.label);
              api.setDrag({ kind: "new-section", widths: layout.widths });
            }}
            onDragEnd={() => api.setDrag(null)}
            onClick={() => addSection(sectionWithWidths(layout.widths), api)}
          >
            <span className="vb-layout-preview" aria-hidden="true">
              {layout.widths.map((width, index) => (
                <span key={index} style={{ flex: width }} />
              ))}
            </span>
            {layout.label}
          </button>
        ))}
      </div>
      <div className="vb-group-title">Ready-made sections</div>
      <div className="vb-block-grid">
        {TEMPLATES.map((template) => (
          <button
            key={template.name}
            type="button"
            className="vb-library-item"
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData("text/plain", template.name);
              api.setDrag({ kind: "new-section", template: template.name });
            }}
            onDragEnd={() => api.setDrag(null)}
            onClick={() => addSection(template.make(), api)}
          >
            <i className={`bi bi-${template.icon}`} aria-hidden="true" />
            <span>{template.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ThemeTab() {
  const api = useBuilder();
  const [search, setSearch] = useState("");
  const theme = api.data.theme!;
  const term = search.trim().toLowerCase();
  const matches = theme.sections.filter(
    (def) =>
      !term ||
      def.name.toLowerCase().includes(term) ||
      def.category.toLowerCase().includes(term) ||
      def.file.toLowerCase().includes(term),
  );
  const groups = [...new Set(matches.map((def) => def.category))].map((category) => ({
    category,
    items: matches.filter((def) => def.category === category),
  }));
  return (
    <div className="vb-panel-body">
      <input
        type="search"
        className="form-control form-control-sm mb-3"
        placeholder="Search sections..."
        aria-label="Search theme sections"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {theme.sections.length === 0 ? (
        <p className="small text-body-secondary">
          The theme “{theme.name}” has no files in its sections folder yet.
        </p>
      ) : null}
      {groups.map(({ category, items }) => (
        <div key={category} className="mb-3">
          <div className="vb-group-title">{category}</div>
          <div className="d-grid gap-2">
            {items.map((def) => (
              <button
                key={def.type}
                type="button"
                className="vb-layout-item"
                draggable
                title="Drag onto the page or click to add"
                onDragStart={(event) => {
                  event.dataTransfer.setData("text/plain", def.type);
                  api.setDrag({ kind: "new-section", theme: def.type });
                }}
                onDragEnd={() => api.setDrag(null)}
                onClick={() =>
                  addSection(createThemeSection(def.type, defaultThemeProps(def.fields)), api)
                }
              >
                <i className={`bi bi-${def.icon} flex-shrink-0`} aria-hidden="true" />
                <span className="text-truncate flex-grow-1" title={`${def.name} (${def.file})`}>
                  {def.name}
                </span>
                <code className="vb-file-badge vb-file-badge-sm">{themeSectionFile(def.type, def.file)}</code>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function LayersTab() {
  const { sections, selection, select, data } = useBuilder();
  const themeDefs = data.theme?.sections ?? [];
  const is = (kind: string, id: string) => selection?.kind === kind && selection.id === id;
  if (sections.length === 0)
    return <div className="vb-panel-body small text-body-secondary">The page is empty.</div>;
  return (
    <div className="vb-panel-body">
      <ul className="vb-layers">
        {sections.map((section, sectionIndex) => {
          const themeDef = section.theme
            ? themeDefs.find((def) => def.type === section.theme!.type)
            : null;
          const fileName = section.theme ? themeSectionFile(section.theme.type, themeDef?.file) : "";
          return (
            <li key={section.id}>
              <button
                type="button"
                className={`d-flex align-items-center justify-content-between gap-2 ${is("section", section.id) ? "is-active" : ""}`}
                onClick={() => select({ kind: "section", id: section.id })}
              >
                <span className="text-truncate">
                  <i
                    className={`bi bi-${section.theme ? (themeDef?.icon ?? "palette") : "window"} me-1`}
                    aria-hidden="true"
                  />
                  {section.theme ? (themeDef?.name ?? "Theme section") : `Section ${sectionIndex + 1}`}
                </span>
                {fileName ? <code className="vb-file-badge vb-file-badge-sm">{fileName}</code> : null}
              </button>
            <ul>
              {section.columns.map((column, columnIndex) => (
                <li key={column.id}>
                  <button
                    type="button"
                    className={is("column", column.id) ? "is-active" : ""}
                    onClick={() => select({ kind: "column", id: column.id })}
                  >
                    <i className="bi bi-layout-three-columns" aria-hidden="true" /> Column{" "}
                    {columnIndex + 1}
                  </button>
                  <ul>
                    {column.blocks.map((block) => (
                      <li key={block.id}>
                        <button
                          type="button"
                          className={is("block", block.id) ? "is-active" : ""}
                          onClick={() => {
                            select({ kind: "block", id: block.id });
                            document
                              .querySelector(`[data-block-id="${block.id}"]`)
                              ?.scrollIntoView({ behavior: "smooth", block: "center" });
                          }}
                        >
                          <i
                            className={`bi bi-${blockDef(block.type)?.icon ?? "square"}`}
                            aria-hidden="true"
                          />{" "}
                          {blockDef(block.type)?.label ?? block.type}
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Shared sections: designed once, used on several pages. Inserted linked, not as a copy. */
function SharedTab() {
  const api = useBuilder();
  const list = api.data.shared;
  return (
    <div className="vb-panel-body">
      <p className="small text-body-secondary">
        A shared section looks the same on every page that uses it. Change it on any page and publish: every page shows the change. To make a shared section, select a section and click <strong>Save as shared section</strong> in its settings.
      </p>
      {list.length === 0 ? <p className="small text-body-secondary">No shared sections yet.</p> : null}
      <div className="d-grid gap-2">
        {list.map((item) => (
          <button
            key={item.id}
            type="button"
            className="vb-layout-item text-start"
            title="Click to add to this page"
            onClick={() => addSection({ ...withNewIds(item.section), shared: { id: item.id, name: item.name } }, api)}
          >
            <i className="bi bi-link-45deg me-1" aria-hidden="true" />
            <span className="fw-semibold">{item.name}</span>
            <span className="small text-body-secondary ms-auto">
              {item.pages} page{item.pages === 1 ? "" : "s"}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

type Tab = "theme" | "blocks" | "sections" | "shared" | "layers";

export function Library() {
  const { data } = useBuilder();
  const tabs: Tab[] = data.theme
    ? ["theme", "blocks", "sections", "shared", "layers"]
    : ["blocks", "sections", "shared", "layers"];
  const [tab, setTab] = useState<Tab>(tabs[0]);
  return (
    <aside className="vb-panel vb-left" aria-label="Blocks and layers">
      <div className="vb-tabs" role="tablist">
        {tabs.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            className={tab === name ? "is-active" : ""}
            onClick={() => setTab(name)}
          >
            {name[0].toUpperCase() + name.slice(1)}
          </button>
        ))}
      </div>
      {tab === "theme" ? (
        <ThemeTab />
      ) : tab === "blocks" ? (
        <BlocksTab />
      ) : tab === "sections" ? (
        <SectionsTab />
      ) : tab === "shared" ? (
        <SharedTab />
      ) : (
        <LayersTab />
      )}
    </aside>
  );
}
