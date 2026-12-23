"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import { confirmDialog } from "@/lib/confirm";
import {
  APP_SCREENS,
  cleanContent,
  COLOR_KEYS,
  COLOR_LABELS,
  initialContent,
  newSectionId,
  screenSlug,
  sectionProblems,
  widgetDef,
  WIDGETS,
  type Section,
  type ThemeColors,
  type WidgetType,
} from "@/lib/mobile-app/widgets";
import { saveScreenAction } from "./actions";
import { ColorField, type Content } from "./controls";
import type { EditorData } from "./editor-data";
import { WidgetForm } from "./widget-forms";

const OTHER = "__other";

/** One line under a section's name, so similar sections can be told apart. */
function sectionHint(section: Section): string {
  const c = section.content_json as Record<string, unknown>;
  const ref = (value: unknown) => (value as { label?: string } | null)?.label ?? "";
  switch (section.type) {
    case "spacer":
      return `${c.height}px`;
    case "text_block":
      return String(c.text ?? "").slice(0, 60) || "Empty";
    case "rich_text":
      return String(c.html_content ?? "").replace(/<[^>]*>/g, " ").trim().slice(0, 60) || "Empty";
    case "slider":
      return String(c.slider_id || "No slider chosen");
    case "banner": {
      const banner = (c.banners as Array<{ type: string; items: unknown[] }>)[0];
      return banner ? `${banner.type.replace(/_/g, " ")} · ${banner.items.length} item(s)` : "No type chosen";
    }
    case "products":
    case "categories":
    case "blog":
      return String(c.heading || c.category_type || c.blog_type || "").replace(/_/g, " ");
    case "faq":
      return ref(c.faq_id) || String(c.faq_type).replace(/_/g, " ");
    case "formbuilder":
      return ref(c.form_id) || "No form chosen";
    case "modulebuilder":
      return ref(c.module_id) || "No module chosen";
    case "icon_button":
      return `${c.no_of_columns} column(s)`;
    case "trust_badges":
      return String(c.title || `${(c.cards as unknown[]).length} card(s)`);
    default:
      return "";
  }
}

export function ScreenEditor({ data, screen }: { data: EditorData; screen: { id: string; name: string; slug: string; sections: Section[] } }) {
  const router = useRouter();
  const builtinScreens = useMemo(() => APP_SCREENS.filter((item) => data.store || !item.storeOnly), [data.store]);
  const customScreens = useMemo(() => data.screens.filter((item) => !APP_SCREENS.some((builtin) => builtin.slug === item.slug)), [data.screens]);
  const isBuiltin = builtinScreens.some((item) => item.slug === screen.slug);
  const [choice, setChoice] = useState(screen.slug ? screen.slug : "");
  const [name, setName] = useState(screen.name);
  const [slug, setSlug] = useState(screen.slug);
  const [custom, setCustom] = useState(!!screen.slug && !isBuiltin);
  const [sections, setSections] = useState<Section[]>(screen.sections);
  const [colors, setColors] = useState<ThemeColors>(data.colors);
  const [showColors, setShowColors] = useState(false);
  const [ticked, setTicked] = useState<WidgetType[]>([]);
  const [editing, setEditing] = useState<{ id: string; before: Section; problems: string[] } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewOnline, setPreviewOnline] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  const content = useMemo(() => ({ theme_color: colors, sections }), [colors, sections]);
  const changeSections = (update: (current: Section[]) => Section[]) => {
    setSections(update);
    setDirty(true);
  };

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Live preview: the app in the phone frame gets every change (after a short pause).
  const post = useCallback(
    (message: unknown) => {
      frame.current?.contentWindow?.postMessage(message, window.location.origin);
    },
    [frame],
  );
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if ((event.data as { type?: string })?.type === "mobile-ready") {
        setPreviewOnline(true);
        post({ type: "mobile-preview", slug: slug || "preview", content });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [post, slug, content]);
  useEffect(() => {
    if (!previewOnline) return;
    const timer = setTimeout(() => post({ type: "mobile-preview", slug: slug || "preview", content }), 400);
    return () => clearTimeout(timer);
  }, [content, slug, previewOnline, post]);

  const goTo = async (href: string) => {
    if (dirty && !(await confirmDialog({ title: "Leave without saving?", text: "Your changes to this screen will be lost.", confirmText: "Leave", danger: true }))) return false;
    setDirty(false);
    router.push(href);
    return true;
  };

  const onChoose = async (value: string) => {
    if (!value) return;
    if (value === OTHER) {
      if (screen.id) {
        if (!(await goTo("/admin/mobile-app/create"))) setChoice(slug);
        return;
      }
      setChoice(OTHER);
      setCustom(true);
      setName("");
      setSlug("");
      return;
    }
    const saved = data.screens.find((item) => item.slug === value);
    if (saved && saved.id !== screen.id) {
      if (!(await goTo(`/admin/mobile-app/${saved.id}/edit`))) setChoice(slug);
      return;
    }
    if (!saved && (screen.id || (screen.slug && screen.slug !== value))) {
      if (!(await goTo(`/admin/mobile-app/create?slug=${encodeURIComponent(value)}`))) setChoice(slug);
      return;
    }
    const builtin = builtinScreens.find((item) => item.slug === value);
    setChoice(value);
    setCustom(false);
    if (builtin) {
      setName(builtin.title);
      setSlug(builtin.slug);
    }
    post({ type: "mobile-route", slug: value });
  };

  const counts = useMemo(() => sections.reduce<Record<string, number>>((all, item) => ({ ...all, [item.type]: (all[item.type] ?? 0) + 1 }), {}), [sections]);
  const addTicked = () => {
    if (!ticked.length) return;
    const fresh = WIDGETS.filter((widget) => ticked.includes(widget.type)).map((widget) => ({ id: newSectionId(widget.type), type: widget.type, visible: true, content_json: initialContent(widget.type) }));
    changeSections((current) => [...current, ...fresh]);
    setTicked([]);
  };

  const openSection = (section: Section) => setEditing({ id: section.id, before: structuredClone(section), problems: [] });
  const editingSection = editing ? sections.find((item) => item.id === editing.id) : undefined;
  const patchSection = (changes: Content) => {
    if (!editing) return;
    changeSections((current) => current.map((item) => (item.id === editing.id ? { ...item, content_json: { ...item.content_json, ...changes } } : item)));
  };
  const closeModal = (keep: boolean) => {
    if (!editing) return;
    if (!keep) {
      changeSections((current) => current.map((item) => (item.id === editing.id ? editing.before : item)));
      setEditing(null);
      return;
    }
    const current = sections.find((item) => item.id === editing.id);
    if (current) {
      // Cleaning here shows the admin what will really be saved (sorted prices, limits...).
      const cleaned = { ...current, content_json: cleanContent(current.type, current.content_json) };
      const problems = sectionProblems(cleaned);
      if (problems.length) return setEditing({ ...editing, problems });
      changeSections((list) => list.map((item) => (item.id === editing.id ? cleaned : item)));
    }
    setEditing(null);
  };

  const removeSection = async (section: Section) => {
    const def = widgetDef(section.type);
    if (!(await confirmDialog({ title: `Remove ${def?.label ?? "widget"}?`, text: "The widget and its settings are taken off this screen.", confirmText: "Remove", danger: true }))) return;
    changeSections((current) => current.filter((item) => item.id !== section.id));
  };

  const drop = (targetId: string) => {
    if (!dragging || dragging === targetId) return;
    changeSections((current) => {
      const list = [...current];
      const from = list.findIndex((item) => item.id === dragging);
      const [moved] = list.splice(from, 1);
      list.splice(list.findIndex((item) => item.id === targetId), 0, moved);
      return list;
    });
  };
  const move = (index: number, step: number) =>
    changeSections((current) => {
      const list = [...current];
      const target = index + step;
      if (target < 0 || target >= list.length) return current;
      [list[index], list[target]] = [list[target], list[index]];
      return list;
    });

  const save = async () => {
    if (!name.trim()) {
      void Swal.fire({ icon: "warning", title: "Missing Title", text: "Please enter Page Title" });
      return;
    }
    const broken = sections.flatMap((section) => sectionProblems(section).map((line) => `${widgetDef(section.type)?.label}: ${line}`));
    if (broken.length && !(await confirmDialog({ title: "Some widgets are not finished", text: `${broken.slice(0, 5).join(" ")}${broken.length > 5 ? " …" : ""} Save anyway? Unfinished widgets show nothing in the app.`, confirmText: "Save anyway" }))) return;
    setSaving(true);
    const result = await saveScreenAction({ id: screen.id || undefined, name, slug: custom ? screenSlug(name) : slug, content });
    setSaving(false);
    if (!result.ok) {
      void Swal.fire({ icon: "error", title: "Error", text: result.message });
      return;
    }
    setDirty(false);
    void Swal.fire({ icon: "success", title: "Success!", text: result.message, timer: 2000, showConfirmButton: false });
    if (!screen.id && result.id) router.replace(`/admin/mobile-app/${result.id}/edit`);
    else router.refresh();
  };

  const previewSrc = `/admin/mobile-app/preview/index.html?slug=${encodeURIComponent(slug || "home")}`;

  return (
    <div className="row g-3">
      <div className="col-xl-8">
        <div className="card mab-card mb-3">
          <div className="card-body">
            <div className="row g-2 align-items-center">
              <div className="col-lg-10 d-flex align-items-center gap-2 flex-wrap">
                <label htmlFor="mab-screen" className="fw-semibold mb-0">
                  Name:
                </label>
                <select id="mab-screen" className="form-select w-auto flex-grow-1" style={{ maxWidth: 320 }} value={custom && !screen.id ? OTHER : choice} onChange={(event) => void onChoose(event.target.value)}>
                  <option value="">Select Page</option>
                  {builtinScreens.map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.title}
                    </option>
                  ))}
                  {customScreens.map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.name} (custom)
                    </option>
                  ))}
                  <option value={OTHER}>Other (Custom Page)</option>
                </select>
                {custom ? (
                  <input
                    className="form-control flex-grow-1"
                    style={{ maxWidth: 320 }}
                    placeholder="Enter Custom Page Name"
                    aria-label="Custom page name"
                    value={name}
                    maxLength={120}
                    onChange={(event) => {
                      setName(event.target.value);
                      setDirty(true);
                    }}
                  />
                ) : null}
                {custom && name ? <span className="small text-body-secondary">/{screenSlug(name) || "…"}</span> : null}
              </div>
              <div className="col-lg-2">
                <button type="button" className="btn btn-primary w-100" disabled={saving || !data.canSave || (!slug && !custom)} onClick={() => void save()}>
                  {saving ? "Saving..." : screen.id ? "Update" : "Create"}
                </button>
              </div>
            </div>
          </div>
        </div>

        {showColors ? (
          <div className="card mab-card mb-3" data-testid="theme-colors">
            <div className="card-header d-flex justify-content-between align-items-center">
              <span>
                <i className="bi bi-palette-fill mab-accent me-2" aria-hidden="true" />
                Theme Colors
              </span>
              <button type="button" className="btn-close" aria-label="Close" onClick={() => setShowColors(false)} />
            </div>
            <div className="card-body">
              <div className="row">
                {(["light", "dark"] as const).map((mode) => (
                  <div key={mode} className={`col-md-6 ${mode === "light" ? "border-end" : ""}`}>
                    <div className="fw-semibold mb-2">{mode === "light" ? "Light Mode" : "Dark Mode"}</div>
                    <div className="row">
                      {COLOR_KEYS.map((key) => (
                        <div key={key} className="col-xl-4 col-lg-6">
                          <ColorField
                            id={`color-${mode}-${key}`}
                            label={COLOR_LABELS[key]}
                            value={colors[mode][key]}
                            onChange={(value) => {
                              if (!/^#[0-9A-F]{6}$/i.test(value)) return;
                              setColors((current) => ({ ...current, [mode]: { ...current[mode], [key]: value } }));
                              setDirty(true);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <ul className="small text-body-secondary fst-italic mb-0 mt-2">
                <li>The dark or light appearance follows your device or browser settings. The app automatically adapts to your system theme.</li>
                <li>Any colors you change here will update the entire application. These changes apply globally, not just to a single screen, and you can preview them instantly in real time.</li>
              </ul>
            </div>
          </div>
        ) : null}

        <div className="row g-3">
          <div className="col-md-4">
            <div className="card mab-card h-100">
              <div className="card-header">
                <i className="bi bi-grid-fill mab-accent me-2" aria-hidden="true" />
                Widgets
              </div>
              <div className="card-body mab-widget-list">
                {WIDGETS.filter((widget) => data.store || !widget.storeOnly).map((widget) => {
                  const full = !!widget.max && (counts[widget.type] ?? 0) >= widget.max;
                  return (
                    <div key={widget.type}>
                      {widget.groupStart ? <hr className="my-2" /> : null}
                      <div className="form-check" title={full ? `A screen can have only ${widget.max} ${widget.label} widget.` : undefined}>
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id={`widget-${widget.type}`}
                          data-widget={widget.type}
                          disabled={full}
                          checked={ticked.includes(widget.type)}
                          onChange={(event) => setTicked((current) => (event.target.checked ? [...current, widget.type] : current.filter((item) => item !== widget.type)))}
                        />
                        <label className="form-check-label" htmlFor={`widget-${widget.type}`}>
                          <i className={`bi bi-${widget.icon} me-2 text-body-secondary`} aria-hidden="true" />
                          {widget.label}
                        </label>
                      </div>
                    </div>
                  );
                })}
                <button type="button" className="btn btn-warning btn-sm w-100 mt-3" disabled={!ticked.length} onClick={addTicked}>
                  Add to list
                </button>
              </div>
            </div>
          </div>
          <div className="col-md-8">
            <div className="card mab-card h-100">
              <div className="card-header d-flex justify-content-between align-items-center">
                <span>
                  <i className="bi bi-list-task me-2" aria-hidden="true" />
                  Manage Sections Priority
                </span>
                <span className="d-flex align-items-center gap-2">
                  <button type="button" className={`mab-round ${showColors ? "is-on" : ""}`} title="Theme Colors" aria-label="Theme Colors" aria-pressed={showColors} onClick={() => setShowColors((value) => !value)}>
                    <i className="bi bi-palette-fill" aria-hidden="true" />
                  </button>
                  <span className="badge rounded-pill text-bg-light border small fw-normal" data-testid="preview-status">
                    <span className={`d-inline-block rounded-circle me-1 ${previewOnline ? "bg-success" : "bg-secondary"}`} style={{ width: 8, height: 8 }} />
                    {previewOnline ? "Live preview" : data.previewReady ? "Connecting..." : "No preview"}
                  </span>
                </span>
              </div>
              <div className="card-body mab-sections" data-testid="sections">
                {sections.length === 0 ? (
                  <div className="text-center text-body-secondary py-4 small">
                    <i className="bi bi-arrow-left-square d-block fs-3 mb-2" aria-hidden="true" />
                    Tick widgets on the left and press <strong>Add to list</strong>.
                  </div>
                ) : null}
                {sections.map((section, index) => {
                  const def = widgetDef(section.type);
                  const unfinished = sectionProblems(section).length > 0;
                  return (
                    <div
                      key={section.id}
                      className={`mab-section ${section.visible ? "" : "is-hidden"} ${dragging === section.id ? "is-dragging" : ""} ${over === section.id && dragging !== section.id ? "is-over" : ""}`}
                      draggable
                      data-testid="section-row"
                      data-type={section.type}
                      onDragStart={(event) => {
                        setDragging(section.id);
                        event.dataTransfer.effectAllowed = "move";
                      }}
                      onDragOver={(event) => {
                        event.preventDefault();
                        setOver(section.id);
                      }}
                      onDragLeave={() => setOver((value) => (value === section.id ? null : value))}
                      onDrop={(event) => {
                        event.preventDefault();
                        drop(section.id);
                        setOver(null);
                      }}
                      onDragEnd={() => {
                        setDragging(null);
                        setOver(null);
                      }}
                    >
                      <i className="bi bi-arrows-move mab-grip" aria-hidden="true" />
                      <div className="mab-label">
                        <span className="fw-semibold">{def?.label ?? section.type}</span>
                        {unfinished ? <i className="bi bi-exclamation-circle-fill text-warning ms-2" title="Not finished: open it to complete the settings." aria-label="Not finished" /> : null}
                        <small>{sectionHint(section)}</small>
                      </div>
                      <div className="d-flex gap-1">
                        <button type="button" className="mab-round" aria-label="Move up" title="Move up" disabled={index === 0} onClick={() => move(index, -1)}>
                          <i className="bi bi-chevron-up" aria-hidden="true" />
                        </button>
                        <button type="button" className="mab-round" aria-label="Move down" title="Move down" disabled={index === sections.length - 1} onClick={() => move(index, 1)}>
                          <i className="bi bi-chevron-down" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className={`mab-round ${section.visible ? "is-on" : ""}`}
                          title={section.visible ? "Hide Section" : "Show Section"}
                          aria-label={section.visible ? "Hide Section" : "Show Section"}
                          onClick={() => changeSections((current) => current.map((item) => (item.id === section.id ? { ...item, visible: !item.visible } : item)))}
                        >
                          <i className={`bi ${section.visible ? "bi-eye" : "bi-eye-slash"}`} aria-hidden="true" />
                        </button>
                        <button type="button" className="mab-round" title="Edit Content" aria-label="Edit Content" onClick={() => openSection(section)}>
                          <i className="bi bi-pencil-square" aria-hidden="true" />
                        </button>
                        <button type="button" className="mab-round is-danger" title="Remove Widget" aria-label="Remove Widget" onClick={() => void removeSection(section)}>
                          <i className="bi bi-trash" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="card mab-card mt-3">
          <div className="card-header">
            <i className="bi bi-code-square me-2" aria-hidden="true" />
            Generated JSON (Real-time)
          </div>
          <div className="card-body">
            <pre className="mab-json" id="jsonOutput" data-testid="json-output">
              {JSON.stringify(content, null, 2)}
            </pre>
          </div>
        </div>
      </div>

      <div className="col-xl-4">
        <div className="mab-phone">
          <div className="mab-phone-frame">
            {data.previewReady ? (
              <iframe ref={frame} src={previewSrc} title="Mobile app preview" data-testid="preview-frame" />
            ) : (
              <div className="mab-phone-empty">
                <i className="bi bi-phone fs-1 mb-2" aria-hidden="true" />
                <div className="fw-semibold mb-1">No mobile preview available!</div>
                <div className="small mb-3">The preview app has not been built on this server yet.</div>
                <Link href="/admin/mobile-app/builds" className="btn btn-warning btn-sm">
                  Build the preview
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      {editing && editingSection ? (
        <div className="modal-backdrop-lite" role="dialog" aria-modal="true" aria-label={`Edit ${widgetDef(editingSection.type)?.label}`} onKeyDown={(event) => event.key === "Escape" && closeModal(false)}>
          <div className={`modal-dialog mab-modal w-100 ${editingSection.type === "banner" ? "is-wide" : ""}`} style={{ margin: 0 }}>
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  <i className={`bi bi-${widgetDef(editingSection.type)?.icon} mab-accent me-2`} aria-hidden="true" />
                  Edit {widgetDef(editingSection.type)?.label}
                </h5>
                <button type="button" className="btn-close" aria-label="Close" onClick={() => closeModal(false)} />
              </div>
              <div className="modal-body" style={{ maxHeight: "70vh", overflowY: "auto" }}>
                {editing.problems.length ? (
                  <div className="alert alert-danger small" role="alert" data-testid="widget-problems">
                    <div className="fw-semibold mb-1">Please fix the following errors:</div>
                    <ul className="mb-0">
                      {editing.problems.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <WidgetForm section={editingSection} patch={patchSection} data={data} problems={editing.problems} />
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary text-white mab-cancel" onClick={() => closeModal(false)}>
                  Cancel
                </button>
                <button type="button" className="btn mab-save" onClick={() => closeModal(true)}>
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
