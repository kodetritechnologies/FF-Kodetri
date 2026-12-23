"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import { saveCustomCssAction } from "../actions";

/** A plain code box: Tab indents instead of leaving the field, line numbers on the left. */
function CodeBox({
  value,
  onChange,
  readOnly,
}: {
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
}) {
  const lines = Math.max(1, value.split("\n").length);
  return (
    <div className="code-box">
      <div className="code-box-gutter" aria-hidden="true">
        {Array.from({ length: lines }, (_, index) => (
          <div key={index}>{index + 1}</div>
        ))}
      </div>
      <textarea
        id="custom-css-area"
        className="code-box-input"
        spellCheck={false}
        placeholder="/* Your custom CSS code goes here */"
        aria-label="Custom CSS"
        value={value}
        readOnly={readOnly}
        onScroll={(event) => {
          const gutter = event.currentTarget.previousElementSibling as HTMLElement | null;
          if (gutter) gutter.scrollTop = event.currentTarget.scrollTop;
        }}
        onKeyDown={(event) => {
          if (event.key !== "Tab" || readOnly) return;
          event.preventDefault();
          const box = event.currentTarget;
          const { selectionStart: start, selectionEnd: end } = box;
          const next = `${value.slice(0, start)}  ${value.slice(end)}`;
          onChange(next);
          requestAnimationFrame(() => box.setSelectionRange(start + 2, start + 2));
        }}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export function CustomCssForm({ initial, readOnly }: { initial: string; readOnly: boolean }) {
  const [css, setCss] = useState(initial);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await saveCustomCssAction(css).catch(() => null);
    setSaving(false);
    if (!result)
      void Swal.fire({
        icon: "error",
        title: "Submission Error",
        text: "Failed to save the code. Please try again.",
      });
    else if (result.ok)
      void Swal.fire({
        icon: "success",
        title: "Saved!",
        text: "Your custom CSS has been saved successfully.",
        timer: 2000,
      });
    else
      void Swal.fire({
        icon: "error",
        title: "Save Failed",
        text: result.message || "An unknown server error occurred.",
      });
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="card">
        <div className="card-header card-header-dark">
          <h5 className="mb-0">Custom CSS</h5>
        </div>
        <div className="card-body">
          <CodeBox value={css} onChange={setCss} readOnly={readOnly} />
          <div className="form-text">
            Added to every page of the website, after the theme&apos;s own styles.
          </div>
        </div>
      </div>
      {!readOnly ? (
        <button type="submit" className="btn btn-primary mt-3" disabled={saving}>
          {saving ? (
            <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
          ) : null}
          Save All Changes
        </button>
      ) : null}
    </form>
  );
}
