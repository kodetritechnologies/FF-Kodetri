"use client";

import { useEffect, useRef, useState } from "react";
import { searchBlogTagsAction } from "@/app/admin/(panel)/blogs/taxonomy-actions";

export interface TagOption {
  /** Existing tag id, or "" for a tag typed in that does not exist yet. */
  id: string;
  name: string;
}

/**
 * Tag box: type to search existing tags, press Enter or comma to add what you typed.
 * Each tag is submitted as a "tags" field holding its id, or "new:<name>" for a new one.
 */
export function TagPicker({
  selected,
  suggestions,
  type = "blog",
  onChange,
}: {
  selected: TagOption[];
  suggestions: TagOption[];
  type?: "blog" | "product";
  /** Told about every change, for forms that need to know the chosen tags. */
  onChange?: (tags: TagOption[]) => void;
}) {
  const [tags, setTagList] = useState(selected);
  const setTags = (change: (current: TagOption[]) => TagOption[]) => {
    const next = change(tags);
    setTagList(next);
    onChange?.(next);
  };
  const [text, setText] = useState("");
  const [found, setFound] = useState<TagOption[]>([]);
  const [focused, setFocused] = useState(false);
  const request = useRef(0);

  useEffect(() => {
    const term = text.trim();
    if (!term) return;
    const ticket = ++request.current;
    // Wait for a pause in typing before asking the server.
    const timer = window.setTimeout(async () => {
      const rows = await searchBlogTagsAction(term, type).catch(() => []);
      if (ticket === request.current) setFound(rows);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [text, type]);

  const has = (name: string) => tags.some((tag) => tag.name.toLowerCase() === name.toLowerCase());

  function add(option: TagOption) {
    const name = option.name.trim().slice(0, 100);
    if (!name || has(name)) return;
    setTags((current) => [...current, { id: option.id, name }]);
    setText("");
    setFound([]);
  }

  function addTyped() {
    const name = text.trim().replace(/,+$/, "");
    if (!name) return;
    const match = [...found, ...suggestions].find((option) => option.name.toLowerCase() === name.toLowerCase());
    add(match ?? { id: "", name });
  }

  const options = (text.trim() ? found : suggestions).filter((option) => !has(option.name));

  return (
    <div className="position-relative">
      {tags.map((tag) => (
        <input key={tag.name} type="hidden" name="tags" value={tag.id || `new:${tag.name}`} />
      ))}
      <div className="form-control d-flex flex-wrap gap-1 align-items-center" style={{ minHeight: 38 }}>
        {tags.map((tag) => (
          <span key={tag.name} className="badge bg-primary d-inline-flex align-items-center gap-1">
            {tag.name}
            <button
              type="button"
              className="btn-close btn-close-white"
              style={{ fontSize: "0.55rem" }}
              aria-label={`Remove tag ${tag.name}`}
              onClick={() => setTags((current) => current.filter((item) => item.name !== tag.name))}
            />
          </span>
        ))}
        <input
          type="text"
          className="border-0 flex-grow-1"
          style={{ outline: "none", minWidth: 120, background: "transparent" }}
          placeholder={tags.length === 0 ? "Search or create tags" : ""}
          aria-label="Search or create tags"
          value={text}
          onChange={(event) => {
            const value = event.target.value;
            if (value.endsWith(",")) {
              setText(value);
              addTyped();
            } else {
              setText(value);
              if (!value.trim()) setFound([]);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addTyped();
            } else if (event.key === "Backspace" && text === "" && tags.length > 0) {
              setTags((current) => current.slice(0, -1));
            }
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 150)}
        />
      </div>
      {focused && options.length > 0 ? (
        <ul className="list-group position-absolute w-100 shadow-sm" style={{ zIndex: 20, top: "100%" }}>
          {options.slice(0, 8).map((option) => (
            <li key={option.id || option.name} className="list-group-item list-group-item-action p-0">
              <button type="button" className="btn btn-link text-decoration-none text-body w-100 text-start px-3 py-1" onMouseDown={(event) => event.preventDefault()} onClick={() => add(option)}>
                {option.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="form-text">Press Enter or comma to add a tag.</div>
    </div>
  );
}
