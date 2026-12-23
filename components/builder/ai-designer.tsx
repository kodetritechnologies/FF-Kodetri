"use client";

import { useEffect, useRef, useState } from "react";
import Swal from "sweetalert2";
import type { Section } from "@/lib/builder/types";
import { blockDef } from "@/lib/builder/blocks";

export type AiDesign = (
  message: string,
  history: Array<{ role: "user" | "assistant"; content: string }>,
  current: Section[],
) => Promise<{ ok: true; reply: string; sections: Section[] } | { ok: false; message: string }>;

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
  sections?: Section[];
}

const WELCOME = "Hi! I'm your AI Page Designer. Tell me what kind of page or section you'd like to create, and I'll help you build it.";

/** A short outline of a proposed layout: "Hero, 3 columns (Icon box ×3), Contact form". */
function outline(sections: Section[], themeNames: Map<string, string>): string {
  return sections
    .map((section) => {
      if (section.theme) return themeNames.get(section.theme.type) ?? section.theme.type.replace(/^theme:/, "");
      const types = section.columns.flatMap((column) => column.blocks.map((block) => blockDef(block.type)?.label ?? block.type));
      const counts = new Map<string, number>();
      for (const type of types) counts.set(type, (counts.get(type) ?? 0) + 1);
      const list = [...counts].map(([type, count]) => (count > 1 ? `${type} ×${count}` : type)).join(", ");
      return section.columns.length > 1 ? `${section.columns.length} columns (${list})` : list;
    })
    .join(" · ");
}

/** The AI Page Designer chat: answers come with Apply Layout / Append to Page. */
export function AiDesigner({
  sections,
  commit,
  design,
  aiOn,
  themeNames,
  onClose,
}: {
  sections: Section[];
  commit: (next: Section[]) => void;
  design: AiDesign;
  aiOn: boolean;
  themeNames: Map<string, string>;
  onClose: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([{ role: "system", content: WELCOME }]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);
  useEffect(() => {
    input.current?.focus();
  }, []);

  const send = async () => {
    const text = prompt.trim();
    if (!text || busy) return;
    const history = messages.filter((message): message is Message & { role: "user" | "assistant" } => message.role !== "system").map((message) => ({ role: message.role, content: message.content }));
    setMessages((items) => [...items, { role: "user", content: text }]);
    setPrompt("");
    setBusy(true);
    const result = await design(text, history, sections).catch(() => ({ ok: false as const, message: "Something went wrong. Please try again." }));
    setBusy(false);
    setMessages((items) => [...items, result.ok ? { role: "assistant", content: result.reply, sections: result.sections } : { role: "system", content: result.message }]);
  };

  const apply = async (proposal: Section[], mode: "replace" | "append") => {
    if (mode === "replace" && sections.length) {
      const answer = await Swal.fire({
        title: "Replace the page?",
        text: "The current sections are replaced by this design. You can undo it (Ctrl+Z) before saving.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Yes, apply",
        confirmButtonColor: "#1c4179",
      });
      if (!answer.isConfirmed) return;
    }
    // Fresh copies, so the same design can be added twice.
    const copy = JSON.parse(JSON.stringify(proposal)) as Section[];
    commit(mode === "replace" ? copy : [...sections, ...copy]);
    setMessages((items) => [...items, { role: "system", content: mode === "replace" ? "Layout applied. Save Draft or Publish when you are happy with it." : "Added to the end of the page." }]);
  };

  return (
    <div className="ai-designer card shadow" role="dialog" aria-label="AI Page Designer" data-testid="ai-designer">
      <div className="card-header d-flex align-items-center justify-content-between text-white" style={{ background: "#1c4179" }}>
        <span className="fw-semibold">
          <i className="bi bi-stars me-1" aria-hidden="true" />
          AI Page Designer
        </span>
        <span className="d-flex gap-1">
          <button type="button" className="btn btn-sm btn-link text-white p-0 px-1" title="Clear chat" aria-label="Clear chat" onClick={() => setMessages([{ role: "system", content: "Chat cleared. What would you like to design?" }])}>
            <i className="bi bi-trash" aria-hidden="true" />
          </button>
          <button type="button" className="btn btn-sm btn-link text-white p-0 px-1" aria-label="Close" onClick={onClose}>
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </span>
      </div>
      <div ref={list} className="ai-designer-messages">
        {messages.map((message, index) => (
          <div key={index} className={`ai-designer-row is-${message.role}`}>
            <div className={`ai-designer-bubble is-${message.role}`} data-testid={`ai-${message.role}`}>
              {message.content}
              {message.sections?.length ? (
                <>
                  <div className="small mt-2 opacity-75" data-testid="ai-outline">
                    {message.sections.length} section(s): {outline(message.sections, themeNames)}
                  </div>
                  <div className="d-flex gap-2 mt-2">
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => void apply(message.sections!, "replace")}>
                      <i className="bi bi-check-lg me-1" aria-hidden="true" />
                      Apply Layout
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => void apply(message.sections!, "append")}>
                      <i className="bi bi-plus-lg me-1" aria-hidden="true" />
                      Append to Page
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        ))}
        {busy ? (
          <div className="ai-designer-row is-assistant">
            <div className="ai-designer-bubble is-assistant">
              <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
              Designing...
            </div>
          </div>
        ) : null}
      </div>
      <div className="card-footer bg-white">
        {aiOn ? (
          <form
            className="d-flex gap-2 align-items-end"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <textarea
              ref={input}
              className="form-control form-control-sm"
              rows={2}
              maxLength={2000}
              placeholder="Describe the page you want to create or modify..."
              aria-label="Describe the page"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            <button type="submit" className="btn btn-primary" title="Send" aria-label="Send" disabled={busy || prompt.trim().length < 3}>
              <i className="bi bi-send" aria-hidden="true" />
            </button>
          </form>
        ) : (
          <div className="small text-body-secondary">AI is not set up. Switch it on under the gear icon → Credentials Setting → AI.</div>
        )}
      </div>
    </div>
  );
}
