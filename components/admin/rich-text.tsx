"use client";

import { useEffect, useRef, useState } from "react";
import "quill/dist/quill.snow.css";

const TOOLBAR = [
  [{ header: [1, 2, 3, 4, false] }],
  ["bold", "italic", "underline", "link"],
  ["blockquote", "code-block"],
  [{ list: "ordered" }, { list: "bullet" }],
  [{ align: [] }],
  ["clean"],
];

/**
 * Rich text editor. Works as a form field through a hidden input named `name`, and
 * reports changes through `onChange` for forms that keep their own state.
 * The HTML is sanitised again on the server when saved.
 */
export function RichText({
  name,
  defaultValue = "",
  onChange,
  minHeight = 200,
  ariaLabel,
}: {
  name?: string;
  defaultValue?: string;
  onChange?: (html: string) => void;
  minHeight?: number;
  ariaLabel?: string;
}) {
  const holder = useRef<HTMLDivElement>(null);
  // Kept in state: a hidden input's value set by hand would be reset whenever the form re-renders.
  const [html, setHtml] = useState(defaultValue);
  const latest = useRef(onChange);

  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    let cancelled = false;

    void import("quill").then(({ default: Quill }) => {
      if (cancelled || element.dataset.ready) return;
      element.dataset.ready = "yes";
      const mount = document.createElement("div");
      element.appendChild(mount);
      const quill = new Quill(mount, { theme: "snow", modules: { toolbar: TOOLBAR } });
      if (defaultValue) quill.clipboard.dangerouslyPasteHTML(defaultValue);
      if (ariaLabel) quill.root.setAttribute("aria-label", ariaLabel);
      quill.on("text-change", () => {
        // An "empty" editor still holds <p><br></p>; treat that as no content.
        const html = quill.getText().trim() === "" && !quill.root.querySelector("img") ? "" : quill.root.innerHTML;
        setHtml(html);
        latest.current?.(html);
      });
    });

    return () => {
      cancelled = true;
    };
    // The editor is created once; later prop changes must not rebuild it mid-typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="rich-text" style={{ ["--rich-min-height" as string]: `${minHeight}px` }}>
      {name ? <input type="hidden" name={name} value={html} readOnly /> : null}
      <div ref={holder} />
    </div>
  );
}
