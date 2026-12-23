"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import { toast } from "@/lib/confirm";
import {
  duplicateBlock,
  duplicateSection,
  findBlock,
  findSection,
  insertBlock,
  insertSection,
  removeBlock,
  removeSection,
  withNewIds,
  type Selection,
} from "@/lib/builder/tree";
import type { Block, Device, Section } from "@/lib/builder/types";
import { Canvas } from "./canvas";
import { BuilderContext, type BuilderApi, type BuilderData, type DragPayload } from "./context";
import { Library } from "./library";
import { Properties } from "./properties";
import { AiDesigner } from "./ai-designer";

interface History {
  past: Section[][];
  present: Section[];
  future: Section[][];
  /** Key of the last change, so typing in one field makes one undo step. */
  lastKey: string | null;
  lastAt: number;
}

const HISTORY_LIMIT = 80;
const COALESCE_MS = 1200;

const DEVICES: Array<{ id: Device; label: string; icon: string }> = [
  { id: "desktop", label: "Desktop", icon: "display" },
  { id: "tablet", label: "Tablet (768px)", icon: "tablet" },
  { id: "mobile", label: "Mobile (390px)", icon: "phone" },
];

/** True when the keyboard focus is in a field, so shortcuts must not interfere with typing. */
function typingInField(): boolean {
  const element = document.activeElement as HTMLElement | null;
  return Boolean(
    element &&
    (element.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName)),
  );
}

export function PageBuilder({
  page,
  initial,
  data,
  saveDraft,
  publish,
  discardDraft,
}: {
  page: {
    id: string;
    name: string;
    slug: string;
    liveUrl: string;
    isPublic: boolean;
    isHomepage: boolean;
    siteHasHomepage: boolean;
    /** When a draft was saved (formatted), or empty when the editor shows the published layout. */
    draftSavedAt: string;
    /** The live address with ?preview=draft: the draft as visitors would see it (admins only). */
    previewUrl: string;
  };
  initial: Section[];
  data: BuilderData;
  saveDraft: (sections: Section[]) => Promise<{ ok: boolean; message: string; savedAt?: string }>;
  publish: (sections: Section[]) => Promise<{ ok: boolean; message: string }>;
  discardDraft: () => Promise<{ ok: boolean; message: string }>;
}) {
  const [history, setHistory] = useState<History>({
    past: [],
    present: initial,
    future: [],
    lastKey: null,
    lastAt: 0,
  });
  const [selection, setSelection] = useState<Selection>(null);
  const [device, setDevice] = useState<Device>("desktop");
  const [preview, setPreview] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [drag, setDrag] = useState<DragPayload | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Section[]>(initial);
  const [draftAt, setDraftAt] = useState(page.draftSavedAt);
  const clipboard = useRef<
    { kind: "block"; item: Block } | { kind: "section"; item: Section } | null
  >(null);

  const sections = history.present;
  const dirty = sections !== saved;
  // The latest layout, readable from the save handler after pending edits have landed.
  const latest = useRef(sections);
  useEffect(() => {
    latest.current = sections;
  }, [sections]);

  const commit = useCallback((next: Section[], coalesceKey?: string) => {
    setHistory((current) => {
      if (next === current.present) return current;
      const now = Date.now();
      // Several quick changes to the same setting (typing, dragging a slider) are one step.
      if (coalesceKey && coalesceKey === current.lastKey && now - current.lastAt < COALESCE_MS) {
        return { ...current, present: next, future: [], lastAt: now };
      }
      return {
        past: [...current.past, current.present].slice(-HISTORY_LIMIT),
        present: next,
        future: [],
        lastKey: coalesceKey ?? null,
        lastAt: now,
      };
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((current) =>
      current.past.length === 0
        ? current
        : {
            past: current.past.slice(0, -1),
            present: current.past[current.past.length - 1],
            future: [current.present, ...current.future],
            lastKey: null,
            lastAt: 0,
          },
    );
  }, []);
  const redo = useCallback(() => {
    setHistory((current) =>
      current.future.length === 0
        ? current
        : {
            past: [...current.past, current.present],
            present: current.future[0],
            future: current.future.slice(1),
            lastKey: null,
            lastAt: 0,
          },
    );
  }, []);

  /** "draft" keeps the changes for later; "publish" puts them on the website. */
  const doSave = useCallback(
    async (mode: "draft" | "publish" = "draft"): Promise<boolean> => {
      // Finish any text being typed on the canvas first, so it is part of the save.
      (document.activeElement as HTMLElement | null)?.blur?.();
      await new Promise((resolve) => setTimeout(resolve, 50));
      setSaving(true);
      const snapshot = latest.current;
      const result = await (mode === "draft" ? saveDraft(snapshot) : publish(snapshot)).catch(() => ({
        ok: false,
        message: "The server could not be reached. Your changes are still here; try again.",
      }));
      setSaving(false);
      if (result.ok) {
        setSaved(snapshot);
        setDraftAt(mode === "draft" ? "just now" : "");
        toast("success", result.message);
        return true;
      }
      void Swal.fire({
        title: "Not saved",
        text: result.message,
        icon: "error",
        confirmButtonColor: "#1c4179",
      });
      return false;
    },
    [saveDraft, publish],
  );

  async function confirmPublish() {
    const shared = latest.current.filter((section) => section.shared);
    if (shared.length) {
      const answer = await Swal.fire({
        title: "Publish the page?",
        html: `This page uses shared sections: <strong>${shared.map((section) => section.shared!.name.replace(/</g, "&lt;")).join(", ")}</strong>. Their changes appear on every page that uses them.`,
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "Yes, publish",
        confirmButtonColor: "#1c4179",
      });
      if (!answer.isConfirmed) return;
    }
    await doSave("publish");
  }

  async function discard() {
    const answer = await Swal.fire({
      title: "Discard the draft?",
      text: "Your unpublished changes are thrown away and the editor shows the published page again.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, discard",
      confirmButtonColor: "#d33",
    });
    if (!answer.isConfirmed) return;
    const result = await discardDraft();
    if (result.ok) window.location.reload();
    else toast("error", result.message);
  }

  async function previewDraft() {
    // The preview shows the saved draft, so unsaved changes are saved as a draft first.
    const preview = window.open("about:blank", "_blank");
    if (dirty || !draftAt) {
      const ok = await doSave("draft");
      if (!ok) {
        preview?.close();
        return;
      }
    }
    if (preview) preview.location.href = page.previewUrl;
  }

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === "s") {
        event.preventDefault();
        void doSave("draft");
        return;
      }
      if (typingInField()) return;
      if (mod && key === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (mod && (key === "y" || (key === "z" && event.shiftKey))) {
        event.preventDefault();
        redo();
      } else if (mod && key === "c" && selection) {
        if (selection.kind === "block") {
          const found = findBlock(sections, selection.id);
          if (found) clipboard.current = { kind: "block", item: found.block };
        } else if (selection.kind === "section") {
          const found = findSection(sections, selection.id);
          if (found) clipboard.current = { kind: "section", item: found };
        }
        if (clipboard.current) toast("success", "Copied");
      } else if (mod && key === "v" && clipboard.current) {
        event.preventDefault();
        const copied = clipboard.current;
        if (copied.kind === "block") {
          const block = withNewIds(copied.item);
          const at = selection?.kind === "block" ? findBlock(sections, selection.id) : null;
          const column =
            at?.column.id ??
            (selection?.kind === "column"
              ? selection.id
              : sections[sections.length - 1]?.columns[0]?.id);
          if (!column) return;
          commit(insertBlock(sections, column, at ? at.index + 1 : 999, block));
          setSelection({ kind: "block", id: block.id });
        } else {
          const section = withNewIds(copied.item);
          const index =
            selection?.kind === "section"
              ? sections.findIndex((item) => item.id === selection.id) + 1
              : sections.length;
          commit(insertSection(sections, index, section));
          setSelection({ kind: "section", id: section.id });
        }
      } else if (mod && key === "d" && selection) {
        event.preventDefault();
        const result =
          selection.kind === "block"
            ? duplicateBlock(sections, selection.id)
            : selection.kind === "section"
              ? duplicateSection(sections, selection.id)
              : null;
        if (result?.newId) {
          commit(result.sections);
          setSelection({ kind: selection.kind, id: result.newId });
        }
      } else if (
        (key === "delete" || key === "backspace") &&
        selection &&
        selection.kind !== "column"
      ) {
        event.preventDefault();
        commit(
          selection.kind === "block"
            ? removeBlock(sections, selection.id)
            : removeSection(sections, selection.id),
        );
        setSelection(null);
      } else if (key === "escape") {
        setSelection(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commit, doSave, redo, sections, selection, undo]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const api: BuilderApi = useMemo(
    () => ({
      sections,
      getSections: () => latest.current,
      selection,
      device,
      preview,
      data,
      commit,
      select: setSelection,
      drag,
      setDrag,
    }),
    [sections, selection, device, preview, data, commit, drag],
  );

  async function clearPage() {
    const answer = await Swal.fire({
      title: "Clear the page?",
      text: "Every section is removed. You can still undo before saving.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, clear it",
      confirmButtonColor: "#dc3545",
    });
    if (answer.isConfirmed) {
      commit([]);
      setSelection(null);
    }
  }

  return (
    <BuilderContext.Provider value={api}>
      {/* The theme's styles, limited to the canvas so the editor's own panels keep their look. */}
      {/* eslint-disable-next-line @next/next/no-css-tags -- generated per theme by a route */}
      {data.theme ? <link rel="stylesheet" href="/theme/editor.css" precedence="high" /> : null}
      {aiOpen && data.aiDesign ? (
        <AiDesigner
          sections={sections}
          commit={(next) => {
            commit(next);
            setSelection(null);
          }}
          design={data.aiDesign}
          aiOn={data.aiOn === true}
          themeNames={new Map((data.theme?.sections ?? []).map((section) => [section.type, section.name]))}
          onClose={() => setAiOpen(false)}
        />
      ) : null}
      <div className={`vb-editor ${drag ? "is-dragging" : ""}`}>
        <header className="vb-topbar">
          <div className="d-flex align-items-center gap-2 min-w-0">
            <Link
              href={`/admin/pages/${page.id}/edit`}
              className="btn btn-sm btn-outline-light"
              onClick={(event) => {
                if (dirty && !window.confirm("You have unsaved changes. Leave without saving?"))
                  event.preventDefault();
              }}
            >
              <i className="bi bi-arrow-left me-1" aria-hidden="true" /> Back
            </Link>
            <div className="min-w-0">
              <div className="vb-page-name text-truncate">{page.name}</div>
              <div className="vb-status">
                <span className={`vb-dot ${dirty ? "is-dirty" : ""}`} />{" "}
                {dirty ? "UNSAVED CHANGES" : draftAt ? "DRAFT SAVED" : "PUBLISHED"}
              </div>
            </div>
          </div>

          <div className="btn-group btn-group-sm" role="group" aria-label="Preview size">
            {DEVICES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn ${device === item.id ? "btn-light" : "btn-outline-light"}`}
                aria-pressed={device === item.id}
                title={item.label}
                onClick={() => setDevice(item.id)}
              >
                <i className={`bi bi-${item.icon}`} aria-hidden="true" />
                <span className="visually-hidden">{item.label}</span>
              </button>
            ))}
          </div>

          <div className="d-flex align-items-center gap-2">
            {data.aiDesign ? (
              <button
                type="button"
                className={`btn btn-sm ${aiOpen ? "btn-light" : "btn-outline-light"}`}
                title={data.aiOn ? "AI Page Designer: describe a page and the AI designs it" : "AI is not set up (Credentials Setting → AI)"}
                aria-pressed={aiOpen}
                onClick={() => setAiOpen((value) => !value)}
              >
                <i className="bi bi-stars me-1" aria-hidden="true" /> AI Generate
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-sm btn-outline-light"
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              disabled={history.past.length === 0}
              onClick={undo}
            >
              <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-light"
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              disabled={history.future.length === 0}
              onClick={redo}
            >
              <i className="bi bi-arrow-clockwise" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`btn btn-sm ${preview ? "btn-light" : "btn-outline-light"}`}
              aria-pressed={preview}
              onClick={() => {
                setPreview((value) => !value);
                setSelection(null);
              }}
            >
              <i className={`bi bi-${preview ? "pencil" : "eye"} me-1`} aria-hidden="true" />{" "}
              {preview ? "Builder" : "Preview"}
            </button>
            <a
              href={page.liveUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm btn-outline-light"
              title={page.isPublic ? "View live page" : "The page is not published yet"}
            >
              <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
              <span className="visually-hidden">View live page</span>
            </a>
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              title="Clear page"
              aria-label="Clear page"
              onClick={clearPage}
            >
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-light"
              title="Open the draft as visitors would see it (only you can)"
              disabled={saving}
              onClick={() => void previewDraft()}
            >
              <i className="bi bi-eye-fill me-1" aria-hidden="true" /> Preview draft
            </button>
            <button
              type="button"
              className="btn btn-sm btn-light"
              disabled={saving || !dirty}
              onClick={() => void doSave("draft")}
              title="Save Draft (Ctrl+S): the live page does not change"
            >
              <i className="bi bi-file-earmark me-1" aria-hidden="true" />
              Save Draft
            </button>
            <button
              type="button"
              className="btn btn-sm btn-success text-white"
              disabled={saving || (!dirty && !draftAt)}
              onClick={() => void confirmPublish()}
              title="Publish: the website shows these changes"
            >
              {saving ? (
                <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
              ) : (
                <i className="bi bi-cloud-upload me-1" aria-hidden="true" />
              )}
              Publish
            </button>
          </div>
        </header>

        {draftAt ? (
          <div className="vb-notice vb-notice-draft" role="status">
            <i className="bi bi-pencil-square me-2" aria-hidden="true" />
            <span>
              You are editing a draft{draftAt === "just now" ? "" : ` saved ${draftAt}`}. Visitors still see the last published version until you click <strong>Publish</strong>.{" "}
            </span>
            <button type="button" className="btn btn-link btn-sm p-0 fw-semibold align-baseline" onClick={() => void discard()}>
              Discard draft
            </button>
          </div>
        ) : null}
        {!page.isPublic || !page.siteHasHomepage ? (
          <div className="vb-notice" role="status">
            <i className="bi bi-info-circle me-2" aria-hidden="true" />
            {!page.isPublic ? (
              <span>This page is not published, so visitors cannot see it on the website. </span>
            ) : null}
            {!page.siteHasHomepage ? (
              <span>
                No page is set as the homepage, so the website&apos;s main address shows the default
                welcome page.{" "}
              </span>
            ) : null}
            <Link
              href={`/admin/pages/${page.id}/edit`}
              className="fw-semibold"
              onClick={(event) => {
                if (dirty && !window.confirm("You have unsaved changes. Leave without saving?"))
                  event.preventDefault();
              }}
            >
              {!page.isPublic ? "Set the status to Published" : "Tick “Use as homepage”"} on the
              page settings
            </Link>
            .
          </div>
        ) : null}
        <div className={`vb-body ${preview ? "is-preview" : ""}`}>
          {!preview ? <Library /> : null}
          <main className="vb-main" aria-label="Page canvas">
            <Canvas />
          </main>
          {!preview ? <Properties /> : null}
        </div>
      </div>
    </BuilderContext.Provider>
  );
}
