"use client";

import { memo, useEffect, useRef, useState } from "react";
import { updateBlock } from "@/lib/builder/tree";
import type { TextSlot } from "./block-view";
import { useBuilder } from "./context";

const COMMANDS: Array<{ command: string; value?: string; icon: string; label: string }> = [
  { command: "formatBlock", value: "P", icon: "paragraph", label: "Paragraph" },
  { command: "formatBlock", value: "H2", icon: "type-h2", label: "Heading 2" },
  { command: "formatBlock", value: "H3", icon: "type-h3", label: "Heading 3" },
  { command: "bold", icon: "type-bold", label: "Bold" },
  { command: "italic", icon: "type-italic", label: "Italic" },
  { command: "underline", icon: "type-underline", label: "Underline" },
  { command: "insertUnorderedList", icon: "list-ul", label: "Bullet list" },
  { command: "insertOrderedList", icon: "list-ol", label: "Numbered list" },
  { command: "justifyLeft", icon: "text-left", label: "Align left" },
  { command: "justifyCenter", icon: "text-center", label: "Align centre" },
  { command: "justifyRight", icon: "text-right", label: "Align right" },
  { command: "removeFormat", icon: "eraser", label: "Clear formatting" },
];

function Toolbar() {
  const run = (command: string, value?: string) => document.execCommand(command, false, value);
  return (
    <div
      className="vb-inline-toolbar"
      role="toolbar"
      aria-label="Text formatting"
      onMouseDown={(event) => event.preventDefault()}
    >
      {COMMANDS.map((item) => (
        <button
          key={item.label}
          type="button"
          title={item.label}
          aria-label={item.label}
          onClick={() => run(item.command, item.value)}
        >
          <i className={`bi bi-${item.icon}`} aria-hidden="true" />
        </button>
      ))}
      <button
        type="button"
        title="Link"
        aria-label="Link"
        onClick={() => {
          const url = window.prompt("Link address (for example /contact or https://…)");
          if (url === null) return;
          if (!url) run("unlink");
          else if (/^(\/|#|https?:\/\/|mailto:|tel:)/i.test(url)) run("createLink", url);
        }}
      >
        <i className="bi bi-link-45deg" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * A text prop typed straight onto the canvas. The text is saved when the box loses focus,
 * so one edit is one undo step; while you type, outside updates leave the box alone.
 */
const Editable = memo(function Editable({
  blockId,
  prop,
  value,
  html,
  as: Tag,
  className,
  style,
}: {
  blockId: string;
  prop: string;
  value: string;
  html: boolean;
  as: Parameters<TextSlot>[0]["as"];
  className?: string;
  style?: React.CSSProperties;
}) {
  const { getSections, commit } = useBuilder();
  const ref = useRef<HTMLElement>(null);
  const [focused, setFocused] = useState(false);

  // Show the stored value whenever it changes from outside (undo, properties panel).
  useEffect(() => {
    const element = ref.current;
    if (!element || focused) return;
    if (html) {
      if (element.innerHTML !== value) element.innerHTML = value;
    } else if (element.textContent !== value) {
      element.textContent = value;
    }
  }, [value, html, focused]);

  function save() {
    const element = ref.current;
    if (!element) return;
    const next = html ? element.innerHTML : (element.textContent ?? "").replace(/\s+/g, " ").trim();
    if (next === value) return;
    commit(
      updateBlock(getSections(), blockId, (block) => ({
        ...block,
        props: { ...block.props, [prop]: next },
      })),
    );
  }

  const Element = Tag as React.ElementType;
  return (
    <>
      {focused && html ? <Toolbar /> : null}
      <Element
        ref={ref}
        className={`${className ?? ""} vb-editable`}
        style={style}
        contentEditable
        suppressContentEditableWarning
        spellCheck
        role="textbox"
        aria-multiline={html}
        aria-label={`Edit ${prop}`}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          save();
          setFocused(false);
        }}
        onKeyDown={(event: React.KeyboardEvent) => {
          // Single-line texts finish on Enter; Escape leaves the box.
          if ((!html && event.key === "Enter") || event.key === "Escape") {
            event.preventDefault();
            (event.currentTarget as HTMLElement).blur();
          }
          event.stopPropagation();
        }}
        onPaste={(event: React.ClipboardEvent) => {
          // Paste as plain text so foreign styles do not sneak in.
          event.preventDefault();
          document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
        }}
      />
    </>
  );
});

/** The canvas version of BlockView's text slot. */
export const EditableText: TextSlot = ({ block, prop, as, className, html, style }) => (
  <Editable
    blockId={block.id}
    prop={prop}
    value={String(block.props[prop] ?? "")}
    html={html === true}
    as={as}
    className={className}
    style={style}
  />
);
