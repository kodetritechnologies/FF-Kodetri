"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Modal } from "@/components/admin/modal";
import { generateProductContentAction, type ProductAiPart, type ProductAiRequest, type ProductAiResult } from "./ai-actions";
import { PRODUCT_AI_LANGUAGES, PRODUCT_AI_LENGTHS, PRODUCT_AI_TONES } from "./ai-options";

const PART_LABELS: Array<[ProductAiPart, string]> = [
  ["name", "Product Title"],
  ["short", "Short Description"],
  ["long", "Long Description"],
  ["seo", "SEO Meta Details"],
  ["tags", "Tags"],
  ["categories", "Category"],
  ["brand", "Brand"],
];

/**
 * "✨ AI Assistant" on the product form: drafts the title, descriptions, SEO details, tags,
 * category and brand. The admin sees every draft first and picks what goes into the form.
 */
export function ProductAiAssistant({
  ready,
  hasCategories,
  hasBrands,
  readCurrent,
  onApply,
}: {
  ready: boolean;
  hasCategories: boolean;
  hasBrands: boolean;
  /** What the form holds now (title, descriptions, price, options). */
  readCurrent: () => ProductAiRequest["current"];
  onApply: (result: ProductAiResult) => void;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ProductAiRequest["mode"]>("write");
  const [prompt, setPrompt] = useState("");
  const [parts, setParts] = useState<ProductAiPart[]>(() => ["name", "short", "long", "seo", "tags", ...(hasCategories ? (["categories"] as const) : []), ...(hasBrands ? (["brand"] as const) : [])]);
  const [tone, setTone] = useState<string>("Professional");
  const [length, setLength] = useState<ProductAiRequest["length"]>("medium");
  const [language, setLanguage] = useState<string>("English");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ProductAiResult | null>(null);
  const [use, setUse] = useState<Record<string, boolean>>({});

  const toggle = (part: ProductAiPart) => setParts((list) => (list.includes(part) ? list.filter((item) => item !== part) : [...list, part]));
  const close = () => {
    if (busy) return;
    setOpen(false);
    setResult(null);
    setError("");
  };

  async function run() {
    if (parts.length === 0) return setError("Choose at least one thing for the AI to write.");
    setBusy(true);
    setError("");
    const answer = await generateProductContentAction({ prompt, parts, tone, length, language, mode, current: readCurrent() }).catch(() => ({ ok: false as const, message: "A network error occurred or the answer was unreadable." }));
    setBusy(false);
    if (!answer.ok) return setError(answer.message);
    setResult(answer.data);
    setUse(Object.fromEntries(Object.keys(answer.data).map((key) => [key, true])));
  }

  function apply() {
    if (!result) return;
    const chosen = Object.fromEntries(Object.entries(result).filter(([key]) => use[key])) as ProductAiResult;
    if (Object.keys(chosen).length === 0) return setError("Tick at least one draft to use.");
    onApply(chosen);
    setOpen(false);
    setResult(null);
  }

  const row = (key: keyof ProductAiResult, label: string, body: ReactNode) => (
    <div className="border rounded p-2" data-testid={`ai-result-${key}`}>
      <div className="form-check mb-1">
        <input className="form-check-input" type="checkbox" id={`ai-use-${key}`} checked={Boolean(use[key])} onChange={(event) => setUse((map) => ({ ...map, [key]: event.target.checked }))} />
        <label className="form-check-label fw-semibold small" htmlFor={`ai-use-${key}`}>
          Use {label}
        </label>
      </div>
      <div className="small">{body}</div>
    </div>
  );

  return (
    <>
      <button type="button" className="btn btn-sm btn-light" onClick={() => setOpen(true)}>
        ✨ AI Assistant
      </button>
      {open ? (
        <Modal
          title="✨ Product AI Assistant"
          maxWidth={720}
          onClose={close}
          footer={
            result ? (
              <>
                <button type="button" className="btn btn-secondary text-white" disabled={busy} onClick={() => setResult(null)}>
                  Back
                </button>
                <button type="button" className="btn btn-outline-primary" disabled={busy} onClick={run}>
                  {busy ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : null}
                  Try Again
                </button>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={apply}>
                  Apply Selected
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-secondary text-white" disabled={busy} onClick={close}>
                  Close
                </button>
                <button type="button" className="btn btn-primary" disabled={busy || !ready} onClick={run}>
                  {busy ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                      Generating...
                    </>
                  ) : (
                    "Generate"
                  )}
                </button>
              </>
            )
          }
        >
          {!ready ? (
            <div className="alert alert-warning small mb-0">
              AI is not set up yet. Switch it on under the gear icon → <Link href="/admin/setting/credentials">Credentials Setting</Link> → AI.
            </div>
          ) : null}
          {result ? (
            <>
              <div className="small text-body-secondary">Tick the drafts you want. They go into the form; nothing is saved until you click Create or Update.</div>
              {result.name ? row("name", "Product Title", <strong>{result.name}</strong>) : null}
              {result.short ? row("short", "Short Description", <div className="ai-preview" dangerouslySetInnerHTML={{ __html: result.short }} />) : null}
              {result.long ? row("long", "Long Description", <div className="ai-preview" style={{ maxHeight: 220, overflowY: "auto" }} dangerouslySetInnerHTML={{ __html: result.long }} />) : null}
              {result.seo
                ? row(
                    "seo",
                    "SEO Meta Details",
                    <dl className="row mb-0">
                      <dt className="col-sm-4">Meta Title</dt>
                      <dd className="col-sm-8">{result.seo.metaTitle || "-"}</dd>
                      <dt className="col-sm-4">Meta Description</dt>
                      <dd className="col-sm-8">{result.seo.metaDescription || "-"}</dd>
                      <dt className="col-sm-4">Meta Keywords</dt>
                      <dd className="col-sm-8">{result.seo.metaKeywords || "-"}</dd>
                      <dt className="col-sm-4">Focus Keyword</dt>
                      <dd className="col-sm-8 mb-0">{result.seo.focusKeyword || "-"}</dd>
                    </dl>,
                  )
                : null}
              {result.tags?.length
                ? row(
                    "tags",
                    "Tags",
                    <div className="d-flex flex-wrap gap-1">
                      {result.tags.map((tag) => (
                        <span key={tag} className="badge bg-primary-subtle text-primary">
                          {tag}
                        </span>
                      ))}
                    </div>,
                  )
                : null}
              {result.categories?.length ? row("categories", "Category", result.categories.map((item) => item.name).join(", ")) : null}
              {result.brand ? row("brand", "Brand", result.brand.name) : null}
              {result.categories && result.categories.length === 0 ? <div className="small text-body-secondary">No existing category fits; none was chosen.</div> : null}
              {"brand" in result && !result.brand ? <div className="small text-body-secondary">No existing brand fits; none was chosen.</div> : null}
            </>
          ) : (
            <>
              <div className="d-flex gap-3" role="radiogroup" aria-label="What to do">
                <div className="form-check">
                  <input className="form-check-input" type="radio" id="ai-mode-write" checked={mode === "write"} onChange={() => setMode("write")} />
                  <label className="form-check-label" htmlFor="ai-mode-write">
                    Write new content
                  </label>
                </div>
                <div className="form-check">
                  <input className="form-check-input" type="radio" id="ai-mode-improve" checked={mode === "improve"} onChange={() => setMode("improve")} />
                  <label className="form-check-label" htmlFor="ai-mode-improve">
                    Improve what is written
                  </label>
                </div>
              </div>
              <div>
                <label className="form-label mb-1" htmlFor="ai-product-prompt">
                  {mode === "write" ? "Describe the product" : "What should change? (optional)"}
                </label>
                <textarea
                  id="ai-product-prompt"
                  className="form-control"
                  rows={4}
                  maxLength={3000}
                  placeholder={mode === "write" ? "E.g., Handmade ceramic coffee mug, 350 ml, matte blue glaze, dishwasher safe, for coffee lovers." : "E.g., Make it shorter and add a care section."}
                  value={prompt}
                  disabled={busy}
                  onChange={(event) => setPrompt(event.target.value)}
                />
                <div className="form-text">The title, descriptions, price and options already in the form are sent too.</div>
              </div>
              <div>
                <div className="form-label mb-1">Write</div>
                <div className="d-flex flex-wrap gap-3">
                  {PART_LABELS.filter(([part]) => (part === "categories" ? hasCategories : part === "brand" ? hasBrands : true)).map(([part, label]) => (
                    <div className="form-check" key={part}>
                      <input className="form-check-input" type="checkbox" id={`ai-part-${part}`} checked={parts.includes(part)} onChange={() => toggle(part)} />
                      <label className="form-check-label" htmlFor={`ai-part-${part}`}>
                        {label}
                      </label>
                    </div>
                  ))}
                </div>
              </div>
              <div className="row g-2">
                <div className="col-sm-4">
                  <label className="form-label mb-1" htmlFor="ai-tone">
                    Tone
                  </label>
                  <select id="ai-tone" className="form-select form-select-sm" value={tone} onChange={(event) => setTone(event.target.value)}>
                    {PRODUCT_AI_TONES.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </div>
                <div className="col-sm-4">
                  <label className="form-label mb-1" htmlFor="ai-length">
                    Description Length
                  </label>
                  <select id="ai-length" className="form-select form-select-sm" value={length} onChange={(event) => setLength(event.target.value as ProductAiRequest["length"])}>
                    {Object.keys(PRODUCT_AI_LENGTHS).map((item) => (
                      <option key={item} value={item}>
                        {item[0].toUpperCase() + item.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-sm-4">
                  <label className="form-label mb-1" htmlFor="ai-language">
                    Language
                  </label>
                  <select id="ai-language" className="form-select form-select-sm" value={language} onChange={(event) => setLanguage(event.target.value)}>
                    {PRODUCT_AI_LANGUAGES.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}
          {error ? (
            <div className="alert alert-danger small mb-0" role="alert">
              {error}
            </div>
          ) : null}
          <div className="form-text mt-0">AI writes a draft; check it before you save.</div>
        </Modal>
      ) : null}
    </>
  );
}
