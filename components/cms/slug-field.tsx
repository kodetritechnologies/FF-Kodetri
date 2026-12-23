"use client";

import { useEffect, useRef, useState } from "react";

/** Same rule as the server's toSlug, so the preview matches what will be saved. */
function slugify(text: string, allowPath: boolean): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(allowPath ? /[^a-z0-9\-/]/g : /[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^[-/]+|[-/]+$/g, "");
}

/**
 * Slug input that follows the title while the record is new (or while the slug is empty),
 * with a live preview of the public address.
 */
export function SlugField({
  defaultValue,
  error,
  siteUrl,
  prefix = "",
  titleField = "name",
  followTitle,
  allowPath = false,
  placeholder = "url-friendly-slug",
  hint,
}: {
  defaultValue: string;
  error?: string;
  siteUrl: string;
  /** Path before the slug in the public address, e.g. "blog/". */
  prefix?: string;
  titleField?: string;
  /** True on create screens: the slug keeps following the title until edited by hand. */
  followTitle: boolean;
  allowPath?: boolean;
  placeholder?: string;
  hint?: string;
}) {
  const [slug, setSlug] = useState(defaultValue);
  const touched = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const form = input.current?.form;
    const title = form?.elements.namedItem(titleField);
    if (!(title instanceof HTMLInputElement)) return;
    const onInput = () => {
      const current = input.current?.value ?? "";
      if ((followTitle && !touched.current) || current === "") setSlug(slugify(title.value, allowPath));
    };
    title.addEventListener("input", onInput);
    return () => title.removeEventListener("input", onInput);
  }, [titleField, followTitle, allowPath]);

  return (
    <div>
      <input
        ref={input}
        id="slug"
        name="slug"
        type="text"
        className={`form-control ${error ? "is-invalid" : ""}`}
        placeholder={placeholder}
        aria-label="Slug"
        value={slug}
        maxLength={100}
        onChange={(event) => {
          touched.current = true;
          setSlug(event.target.value);
        }}
      />
      {error ? (
        <div className="invalid-feedback d-block" role="alert">
          {error}
        </div>
      ) : null}
      <div className="form-text text-break" data-slug-preview>
        {siteUrl}/{prefix}
        {slug || "your-slug"}
      </div>
      {hint ? <div className="form-text">{hint}</div> : null}
    </div>
  );
}
