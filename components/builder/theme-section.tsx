"use client";

import { useEffect, useRef, useState } from "react";
import { FilePickerModal } from "@/components/admin/image-field";
import { updateSection } from "@/lib/builder/tree";
import type { Section } from "@/lib/builder/types";
import { setThemeProp } from "@/lib/theme/props";
import { useBuilder } from "./context";

/**
 * A theme section on the canvas. The HTML comes from the server (it needs the theme files and
 * website data such as menus); text marked by the theme is edited in place.
 */
export function ThemeSectionView({ section }: { section: Section }) {
  const { data, preview, commit, getSections } = useBuilder();
  const theme = section.theme!;
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // Props the canvas already shows after typing in place, so they need no new render.
  const shownKey = useRef<string | null>(null);
  const propsKey = JSON.stringify(theme.props ?? {});

  useEffect(() => {
    if (shownKey.current === propsKey) return;
    shownKey.current = null;
    let cancelled = false;
    const render = data.renderTheme;
    if (!render) return;
    render(theme.type, JSON.parse(propsKey))
      .then((result) => {
        if (!cancelled) {
          setHtml(result);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [data.renderTheme, theme.type, propsKey]);

  // Text marked by the theme becomes editable once the HTML is on the page.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    element.querySelectorAll<HTMLElement>("[data-vb-edit],[data-vb-rich]").forEach((node) => {
      node.contentEditable = preview ? "false" : "true";
      node.spellcheck = false;
    });
  }, [html, preview]);

  /** Saves one value. `typed` means the canvas already shows it (text edited in place). */
  const setProp = (path: string, value: string | boolean, typed = false) => {
    const sections = getSections();
    const current = sections.find((item) => item.id === section.id)?.theme;
    if (!current) return;
    const next = setThemeProp(current.props, path, value);
    const nextKey = JSON.stringify(next);
    if (nextKey === JSON.stringify(current.props ?? {})) return;
    if (typed) shownKey.current = nextKey;
    commit(
      updateSection(sections, section.id, (item) => ({
        ...item,
        theme: { type: current.type, props: next },
      })),
      `${section.id}:${path}`,
    );
  };

  if (failed)
    return (
      <div className="vb-placeholder">
        This section could not be shown. Check the theme files and try again.
      </div>
    );
  if (html === null)
    return (
      <div className="vb-theme-loading">
        Loading {data.theme?.sections.find((item) => item.type === theme.type)?.name ?? "section"}…
      </div>
    );

  return (
    <>
      <div
        ref={root}
        className="vb-theme"
        dangerouslySetInnerHTML={{ __html: html }}
        onBlurCapture={(event) => {
          const target = event.target as HTMLElement;
          const textKey = target.dataset.vbEdit;
          const richKey = target.dataset.vbRich;
          if (textKey)
            setProp(
              textKey,
              (target.innerText ?? target.textContent ?? "").replace(/\s+/g, " ").trim(),
              true,
            );
          else if (richKey) setProp(richKey, target.innerHTML, true);
        }}
        onKeyDown={(event) => {
          const target = event.target as HTMLElement;
          // Enter finishes a single-line text; rich text keeps its line breaks.
          if (event.key === "Enter" && target.dataset.vbEdit !== undefined) {
            event.preventDefault();
            target.blur();
          }
          if (event.key === "Escape") target.blur();
        }}
        onClick={(event) => {
          if (preview) return;
          const target = (event.target as HTMLElement).closest<HTMLElement>("[data-vb-field]");
          if (target?.dataset.vbField) {
            event.stopPropagation();
            setPicking(target.dataset.vbField);
          }
        }}
      />
      {picking ? (
        <FilePickerModal
          multiple={false}
          imagesOnly
          access={data.fileAccess}
          onClose={() => setPicking(null)}
          onPick={(files) => {
            const key = picking;
            setPicking(null);
            if (files[0]) setProp(key, files[0].url);
          }}
        />
      ) : null}
    </>
  );
}
