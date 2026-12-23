"use client";

import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { indentWithTab } from "@codemirror/commands";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";

/** The language name shown in the status bar, from the file name. */
export function languageName(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (["html", "htm", "mustache", "hbs"].includes(ext)) return "HTML";
  if (ext === "css") return "CSS";
  if (["js", "mjs"].includes(ext)) return "JavaScript";
  if (ext === "json") return "JSON";
  if (ext === "md") return "Markdown";
  if (["svg", "xml"].includes(ext)) return "XML";
  return "Plain Text";
}

function language(path: string): Extension {
  switch (languageName(path)) {
    case "HTML":
    case "XML":
      return html();
    case "CSS":
      return css();
    case "JavaScript":
      return javascript();
    case "JSON":
      return json();
    case "Markdown":
      return markdown();
    default:
      return [];
  }
}

const theme = EditorView.theme({
  "&": { height: "100%", fontSize: "13px" },
  ".cm-scroller": { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" },
});

/**
 * One editor for every open tab: each tab keeps its own state (text, cursor, undo history),
 * swapped in when the tab is shown. A new `docKey` (the parent adds a revision after a reload
 * or restore) starts a fresh state from `initial`.
 */
export function CodeMirror({
  docKey,
  path,
  initial,
  readOnly = false,
  onChange,
  onCursor,
  onSave,
  goto,
}: {
  /** Moves the cursor to a line (a new `id` each time, so the same line can be asked twice). */
  goto?: { line: number; id: number } | null;
  docKey: string;
  path: string;
  initial: string;
  readOnly?: boolean;
  onChange: (key: string, value: string) => void;
  onCursor: (line: number, column: number) => void;
  onSave: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const states = useRef(new Map<string, EditorState>());
  const current = useRef(docKey);
  // The latest callbacks, read by the editor's listeners.
  const callbacks = useRef({ onChange, onCursor, onSave });
  useEffect(() => {
    callbacks.current = { onChange, onCursor, onSave };
  });

  const create = (key: string, text: string, filePath: string, locked: boolean) =>
    EditorState.create({
      doc: text,
      extensions: [
        basicSetup,
        keymap.of([
          indentWithTab,
          {
            key: "Mod-s",
            preventDefault: true,
            run: () => {
              callbacks.current.onSave();
              return true;
            },
          },
        ]),
        language(filePath),
        theme,
        EditorState.readOnly.of(locked),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) callbacks.current.onChange(key, update.state.doc.toString());
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            const line = update.state.doc.lineAt(head);
            callbacks.current.onCursor(line.number, head - line.from + 1);
          }
        }),
      ],
    });

  useEffect(() => {
    if (!host.current) return;
    const editor = new EditorView({ parent: host.current, state: create(docKey, initial, path, readOnly) });
    view.current = editor;
    states.current.set(docKey, editor.state);
    return () => editor.destroy();
    // Created once; tabs are switched below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const editor = view.current;
    if (!editor || current.current === docKey) return;
    states.current.set(current.current, editor.state);
    editor.setState(states.current.get(docKey) ?? create(docKey, initial, path, readOnly));
    current.current = docKey;
    editor.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey]);

  useEffect(() => {
    const editor = view.current;
    if (!editor || !goto) return;
    const line = editor.state.doc.line(Math.min(Math.max(1, goto.line), editor.state.doc.lines));
    editor.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: "center" }) });
    editor.focus();
  }, [goto, docKey]);

  return <div ref={host} className="code-editor-cm" data-testid="code-mirror" />;
}
