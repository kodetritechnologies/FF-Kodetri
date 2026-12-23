"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import { toast } from "@/lib/confirm";
import { blockDef, type FieldDef } from "@/lib/builder/blocks";
import {
  addColumn,
  findBlock,
  findColumn,
  findSection,
  removeColumn,
  updateBlock,
  updateColumn,
  updateSection,
} from "@/lib/builder/tree";
import type { BoxStyle, Device, PropValue } from "@/lib/builder/types";
import { themeSectionFile } from "@/lib/theme/types";
import { useBuilder } from "./context";
import { FieldControl } from "./fields";
import { ThemeFields } from "./theme-fields";

const DEVICES: Array<{ id: Device; label: string; icon: string }> = [
  { id: "desktop", label: "Desktop", icon: "display" },
  { id: "tablet", label: "Tablet", icon: "tablet" },
  { id: "mobile", label: "Mobile", icon: "phone" },
];

const STYLE_FIELDS: FieldDef[] = [
  { name: "marginTop", label: "Space above (rem)", type: "range", min: 0, max: 10, step: 0.5 },
  { name: "marginBottom", label: "Space below (rem)", type: "range", min: 0, max: 10, step: 0.5 },
  {
    name: "paddingY",
    label: "Inner space top/bottom (rem)",
    type: "range",
    min: 0,
    max: 10,
    step: 0.5,
  },
  {
    name: "paddingX",
    label: "Inner space left/right (rem)",
    type: "range",
    min: 0,
    max: 10,
    step: 0.5,
  },
  { name: "background", label: "Background colour", type: "color" },
  { name: "color", label: "Text colour", type: "color" },
  { name: "radius", label: "Rounded corners (px)", type: "range", min: 0, max: 40 },
];

function StyleEditor({
  style,
  onChange,
  idPrefix,
}: {
  style: BoxStyle;
  onChange: (style: BoxStyle) => void;
  idPrefix: string;
}) {
  return (
    <div className="u-stack">
      {STYLE_FIELDS.map((field) => (
        <FieldControl
          key={field.name}
          field={field}
          idPrefix={idPrefix}
          value={style[field.name as keyof BoxStyle] as PropValue}
          onChange={(value) => onChange({ ...style, [field.name]: value })}
        />
      ))}
    </div>
  );
}

function AdvancedEditor({
  style,
  onChange,
  idPrefix,
}: {
  style: BoxStyle;
  onChange: (style: BoxStyle) => void;
  idPrefix: string;
}) {
  return (
    <div className="u-stack">
      <div>
        <div className="form-label small fw-semibold mb-1">Hide on</div>
        {DEVICES.map((device) => (
          <div key={device.id} className="form-check">
            <input
              id={`${idPrefix}-hide-${device.id}`}
              type="checkbox"
              className="form-check-input"
              checked={style.hideOn.includes(device.id)}
              onChange={(event) =>
                onChange({
                  ...style,
                  hideOn: event.target.checked
                    ? [...style.hideOn, device.id]
                    : style.hideOn.filter((item) => item !== device.id),
                })
              }
            />
            <label htmlFor={`${idPrefix}-hide-${device.id}`} className="form-check-label small">
              <i className={`bi bi-${device.icon} me-1`} aria-hidden="true" /> {device.label}
            </label>
          </div>
        ))}
      </div>
      <FieldControl
        field={{
          name: "className",
          label: "CSS classes",
          type: "text",
          placeholder: "e.g. shadow-sm text-uppercase",
          help: "Bootstrap utility classes or your own.",
        }}
        idPrefix={idPrefix}
        value={style.className}
        onChange={(value) => onChange({ ...style, className: String(value) })}
      />
    </div>
  );
}

function Tabs({ tabs, children }: { tabs: string[]; children: (tab: string) => React.ReactNode }) {
  const [tab, setTab] = useState(tabs[0]);
  return (
    <>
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
            {name}
          </button>
        ))}
      </div>
      <div className="vb-panel-body">{children(tab)}</div>
    </>
  );
}

function BlockProperties({ id }: { id: string }) {
  const { sections, commit } = useBuilder();
  const found = findBlock(sections, id);
  if (!found) return null;
  const { block } = found;
  const def = blockDef(block.type);
  const setProp = (name: string, value: PropValue) =>
    commit(
      updateBlock(sections, id, (item) => ({ ...item, props: { ...item.props, [name]: value } })),
      `${id}:${name}`,
    );
  const setStyle = (style: BoxStyle) =>
    commit(
      updateBlock(sections, id, (item) => ({ ...item, style })),
      `${id}:style`,
    );
  const visible = (field: FieldDef) =>
    !field.showIf || field.showIf.values.includes(block.props[field.showIf.name]);

  return (
    <>
      <div className="vb-panel-title">
        <i className={`bi bi-${def?.icon ?? "square"} me-2`} aria-hidden="true" />
        {def?.label ?? block.type}
      </div>
      <Tabs key={id} tabs={["Content", "Style", "Advanced"]}>
        {(tab) =>
          tab === "Content" ? (
            <div className="u-stack">
              {def?.inline?.length ? (
                <div className="alert alert-info small py-2 mb-0">
                  Tip: you can also click the text on the page and type.
                </div>
              ) : null}
              {def?.type === "text" ? (
                <div className="small text-body-secondary">
                  Click the text on the page to edit it. A formatting bar appears above it.
                </div>
              ) : null}
              {(def?.fields ?? []).filter(visible).map((field) => (
                <FieldControl
                  key={field.name}
                  field={field}
                  idPrefix={id}
                  value={block.props[field.name]}
                  onChange={(value) => setProp(field.name, value)}
                />
              ))}
            </div>
          ) : tab === "Style" ? (
            <StyleEditor style={block.style} onChange={setStyle} idPrefix={id} />
          ) : (
            <AdvancedEditor style={block.style} onChange={setStyle} idPrefix={id} />
          )
        }
      </Tabs>
    </>
  );
}

function ColumnProperties({ id }: { id: string }) {
  const { sections, commit, select } = useBuilder();
  const found = findColumn(sections, id);
  if (!found) return null;
  const { column, section, index } = found;
  const set = (change: Partial<typeof column>, key: string) =>
    commit(
      updateColumn(sections, id, (item) => ({ ...item, ...change })),
      `${id}:${key}`,
    );

  return (
    <>
      <div className="vb-panel-title">
        <i className="bi bi-layout-three-columns me-2" aria-hidden="true" /> Column {index + 1}
        <button
          type="button"
          className="btn btn-link btn-sm ms-auto p-0"
          onClick={() => select({ kind: "section", id: section.id })}
        >
          Section settings
        </button>
      </div>
      <Tabs key={id} tabs={["Layout", "Style", "Advanced"]}>
        {(tab) =>
          tab === "Layout" ? (
            <div className="u-stack">
              <div>
                <div className="form-label small fw-semibold mb-1">Width (out of 12)</div>
                {DEVICES.map((device) => (
                  <div key={device.id} className="d-flex align-items-center gap-2 mb-2">
                    <span className="small" style={{ width: 80 }}>
                      <i className={`bi bi-${device.icon} me-1`} aria-hidden="true" />
                      {device.label}
                    </span>
                    <select
                      className="form-select form-select-sm"
                      aria-label={`${device.label} width`}
                      value={column.width[device.id]}
                      onChange={(event) =>
                        set(
                          { width: { ...column.width, [device.id]: Number(event.target.value) } },
                          `width-${device.id}`,
                        )
                      }
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((value) => (
                        <option key={value} value={value}>
                          {value}/12{" "}
                          {value === 12
                            ? "(full)"
                            : value === 6
                              ? "(half)"
                              : value === 4
                                ? "(third)"
                                : value === 3
                                  ? "(quarter)"
                                  : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <FieldControl
                field={{
                  name: "align",
                  label: "Content position",
                  type: "select",
                  options: [
                    { value: "start", label: "Top" },
                    { value: "center", label: "Middle" },
                    { value: "end", label: "Bottom" },
                  ],
                }}
                idPrefix={id}
                value={column.align}
                onChange={(value) => set({ align: value as typeof column.align }, "align")}
              />
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                disabled={section.columns.length <= 1}
                onClick={() => {
                  commit(removeColumn(sections, id));
                  select({ kind: "section", id: section.id });
                }}
              >
                <i className="bi bi-trash me-1" aria-hidden="true" /> Remove column
              </button>
              {section.columns.length > 1 ? (
                <div className="form-text mt-0">Its blocks move into the column before it.</div>
              ) : null}
            </div>
          ) : tab === "Style" ? (
            <StyleEditor
              style={column.style}
              onChange={(style) => set({ style }, "style")}
              idPrefix={id}
            />
          ) : (
            <AdvancedEditor
              style={column.style}
              onChange={(style) => set({ style }, "style")}
              idPrefix={id}
            />
          )
        }
      </Tabs>
    </>
  );
}

/** Shared or not: save a section for use on other pages, or detach it into a copy for this page only. */
function SharedBox({ id }: { id: string }) {
  const { sections, commit, data, getSections } = useBuilder();
  const section = findSection(sections, id);
  const [busy, setBusy] = useState(false);
  if (!section) return null;
  const pages = section.shared ? (data.shared.find((item) => item.id === section.shared!.id)?.pages ?? 0) : 0;

  async function share() {
    const answer = await Swal.fire({
      title: "Save as shared section",
      text: "Give it a name. It can then be added to other pages, and changes show on all of them.",
      input: "text",
      inputPlaceholder: "e.g. Call to action",
      inputAttributes: { maxlength: "100", "aria-label": "Shared section name" },
      showCancelButton: true,
      confirmButtonText: "Save",
      confirmButtonColor: "#1c4179",
      inputValidator: (value) => (value.trim() ? null : "Enter a name"),
    });
    if (!answer.isConfirmed) return;
    setBusy(true);
    const current = findSection(getSections(), id);
    const result = await data.createShared(String(answer.value).trim(), current!).catch(() => ({ ok: false, message: "The server could not be reached." }));
    setBusy(false);
    if (!result.ok || !("shared" in result) || !result.shared) return toast("error", result.message);
    data.shared.push({ id: result.shared.id, name: result.shared.name, section: current!, pages: 0 });
    commit(updateSection(getSections(), id, (item) => ({ ...item, shared: result.shared })));
    toast("success", result.message);
  }

  if (section.shared)
    return (
      <div className="vb-shared-box">
        <div className="fw-semibold">
          <i className="bi bi-link-45deg me-1" aria-hidden="true" /> Shared section: {section.shared.name}
        </div>
        <div className="small">
          {pages > 1 ? `Used on ${pages} pages. ` : ""}Changes here show on every page that uses it once you publish.
        </div>
        <button type="button" className="btn btn-sm btn-outline-secondary mt-2" onClick={() => commit(updateSection(sections, id, (item) => ({ ...item, shared: undefined })))}>
          Detach (keep a copy for this page only)
        </button>
      </div>
    );
  return (
    <button type="button" className="btn btn-sm btn-outline-primary w-100 mb-2" disabled={busy} onClick={() => void share()}>
      <i className="bi bi-link-45deg me-1" aria-hidden="true" /> Save as shared section
    </button>
  );
}

function ThemeSectionProperties({ id }: { id: string }) {
  const { sections, commit, data } = useBuilder();
  const section = findSection(sections, id);
  if (!section?.theme) return null;
  const theme = section.theme;
  const def = data.theme?.sections.find((item) => item.type === theme.type);
  const fileName = themeSectionFile(theme.type, def?.file);
  const setStyle = (style: BoxStyle) =>
    commit(
      updateSection(sections, id, (item) => ({ ...item, style })),
      `${id}:style`,
    );
  return (
    <>
      <div className="vb-panel-title justify-content-between gap-2">
        <span className="text-truncate" title={def?.name ?? "Theme section"}>
          <i className={`bi bi-${def?.icon ?? "palette"} me-2`} aria-hidden="true" />
          {def?.name ?? "Theme section"}
        </span>
        <code className="vb-file-badge" title={`Theme file: sections/${fileName}`}>
          {fileName}
        </code>
      </div>
      <SharedBox id={id} />
      <Tabs key={id} tabs={["Content", "Advanced"]}>
        {(tab) =>
          tab === "Content" ? (
            <div className="u-stack">
              {!def ? (
                <div className="alert alert-warning small py-2 mb-0">
                  This section is not in the active theme, so it is left out when the page is saved.
                </div>
              ) : null}
              {def && def.fields.length === 0 ? (
                <div className="small text-body-secondary">This section has nothing to change.</div>
              ) : null}
              {def &&
              def.fields.some(
                (field) => field.kind === "text" || field.kind === "rich" || field.kind === "link",
              ) ? (
                <div className="alert alert-info small py-2 mb-0">
                  Tip: click the text on the page and type. Click an image on the page to change it.
                </div>
              ) : null}
              {def ? (
                <ThemeFields
                  fields={def.fields}
                  values={theme.props ?? {}}
                  idPrefix={id}
                  access={data.fileAccess}
                  sliders={data.sliders}
                  forms={data.forms}
                  onChange={(name, value) =>
                    commit(
                      updateSection(sections, id, (item) => ({
                        ...item,
                        theme: { type: theme.type, props: { ...(item.theme!.props ?? {}), [name]: value } },
                      })),
                      `${id}:${name}`,
                    )
                  }
                />
              ) : null}
            </div>
          ) : (
            <AdvancedEditor style={section.style} onChange={setStyle} idPrefix={id} />
          )
        }
      </Tabs>
    </>
  );
}

function SectionProperties({ id }: { id: string }) {
  const { sections, commit, select } = useBuilder();
  const section = findSection(sections, id);
  if (!section) return null;
  if (section.theme) return <ThemeSectionProperties id={id} />;
  const set = (change: Partial<typeof section>, key: string) =>
    commit(
      updateSection(sections, id, (item) => ({ ...item, ...change })),
      `${id}:${key}`,
    );

  return (
    <>
      <div className="vb-panel-title">
        <i className="bi bi-window me-2" aria-hidden="true" /> Section
      </div>
      <SharedBox id={id} />
      <Tabs key={id} tabs={["Layout", "Style", "Advanced"]}>
        {(tab) =>
          tab === "Layout" ? (
            <div className="u-stack">
              <FieldControl
                field={{
                  name: "layout",
                  label: "Width",
                  type: "select",
                  options: [
                    { value: "boxed", label: "Boxed (page width)" },
                    { value: "full", label: "Full screen width" },
                  ],
                }}
                idPrefix={id}
                value={section.layout}
                onChange={(value) => set({ layout: value as typeof section.layout }, "layout")}
              />
              <div>
                <div className="form-label small fw-semibold mb-1">
                  Columns ({section.columns.length})
                </div>
                <div className="d-flex flex-wrap gap-1">
                  {section.columns.map((column, index) => (
                    <button
                      key={column.id}
                      type="button"
                      className="btn btn-sm btn-light border"
                      onClick={() => select({ kind: "column", id: column.id })}
                    >
                      Column {index + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    disabled={section.columns.length >= 6}
                    onClick={() => commit(addColumn(sections, id))}
                  >
                    <i className="bi bi-plus-lg" aria-hidden="true" /> Add column
                  </button>
                </div>
              </div>
              <FieldControl
                field={{
                  name: "gap",
                  label: "Space between columns (rem)",
                  type: "range",
                  min: 0,
                  max: 5,
                  step: 0.25,
                }}
                idPrefix={id}
                value={section.gap}
                onChange={(value) => set({ gap: Number(value) }, "gap")}
              />
              <FieldControl
                field={{
                  name: "verticalAlign",
                  label: "Line up columns",
                  type: "select",
                  options: [
                    { value: "start", label: "Top" },
                    { value: "center", label: "Middle" },
                    { value: "end", label: "Bottom" },
                    { value: "stretch", label: "Same height" },
                  ],
                }}
                idPrefix={id}
                value={section.verticalAlign}
                onChange={(value) =>
                  set({ verticalAlign: value as typeof section.verticalAlign }, "verticalAlign")
                }
              />
              <FieldControl
                field={{
                  name: "minHeight",
                  label: "Minimum height (px)",
                  type: "range",
                  min: 0,
                  max: 900,
                  step: 20,
                }}
                idPrefix={id}
                value={section.minHeight}
                onChange={(value) => set({ minHeight: Number(value) }, "minHeight")}
              />
              <FieldControl
                field={{ name: "backgroundImage", label: "Background image", type: "image" }}
                idPrefix={id}
                value={section.backgroundImage}
                onChange={(value) => set({ backgroundImage: String(value) }, "backgroundImage")}
              />
              {section.backgroundImage ? (
                <FieldControl
                  field={{
                    name: "overlay",
                    label: "Darken image (%)",
                    type: "range",
                    min: 0,
                    max: 80,
                    step: 5,
                  }}
                  idPrefix={id}
                  value={section.overlay}
                  onChange={(value) => set({ overlay: Number(value) }, "overlay")}
                />
              ) : null}
            </div>
          ) : tab === "Style" ? (
            <StyleEditor
              style={section.style}
              onChange={(style) => set({ style }, "style")}
              idPrefix={id}
            />
          ) : (
            <AdvancedEditor
              style={section.style}
              onChange={(style) => set({ style }, "style")}
              idPrefix={id}
            />
          )
        }
      </Tabs>
    </>
  );
}

export function Properties() {
  const { selection } = useBuilder();
  return (
    <aside className="vb-panel vb-right" aria-label="Properties">
      {!selection ? (
        <div className="vb-panel-body text-center text-body-secondary small pt-5">
          <i className="bi bi-hand-index-thumb fs-2 d-block mb-2" aria-hidden="true" />
          Click a block, column or section on the page to change its settings.
        </div>
      ) : selection.kind === "block" ? (
        <BlockProperties id={selection.id} />
      ) : selection.kind === "column" ? (
        <ColumnProperties id={selection.id} />
      ) : (
        <SectionProperties id={selection.id} />
      )}
    </aside>
  );
}
