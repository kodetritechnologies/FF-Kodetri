"use client";

import Link from "next/link";
import { useState } from "react";
import { Modal } from "./modal";

/**
 * "✨ AI Generate": a button that opens a prompt window and hands the prompt to `generate`.
 * When AI is not set up, the window says where to switch it on.
 */
export function AiGenerateButton({
  ready,
  placeholder,
  generate,
  label = "✨ AI Generate",
  title = "✨ AI Content Generator",
  className = "btn btn-sm btn-outline-primary",
}: {
  ready: boolean;
  placeholder: string;
  /** Resolves with an error message, or null when the result was applied. */
  generate: (prompt: string) => Promise<string | null>;
  label?: string;
  title?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!prompt.trim()) return setError("Please enter a prompt!");
    setBusy(true);
    setError("");
    const problem = await generate(prompt.trim()).catch(() => "A network error occurred or the answer was unreadable.");
    setBusy(false);
    if (problem) return setError(problem);
    setOpen(false);
    setPrompt("");
  }

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open ? (
        <Modal
          title={title}
          onClose={() => !busy && setOpen(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary text-white" disabled={busy} onClick={() => setOpen(false)}>
                Close
              </button>
              <button type="button" className="btn btn-primary" disabled={busy || !ready} onClick={submit}>
                {busy ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                    Generating...
                  </>
                ) : (
                  "Submit"
                )}
              </button>
            </>
          }
        >
          {ready ? null : (
            <div className="alert alert-warning small mb-0">
              AI is not set up yet. Switch it on under the gear icon → <Link href="/admin/setting/credentials">Credentials Setting</Link> → AI.
            </div>
          )}
          <label className="form-label mb-0" htmlFor="ai-prompt">
            Enter your AI prompt here
          </label>
          <textarea id="ai-prompt" className="form-control" rows={5} placeholder={placeholder} value={prompt} disabled={busy} onChange={(event) => setPrompt(event.target.value)} />
          {error ? <div className="alert alert-danger small mb-0">{error}</div> : null}
          <div className="form-text mt-0">AI writes a draft; check it before you save.</div>
        </Modal>
      ) : null}
    </>
  );
}
