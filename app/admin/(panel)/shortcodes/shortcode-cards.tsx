"use client";

import { useState } from "react";
import { Modal } from "@/components/admin/modal";
import { toast } from "@/lib/confirm";
import type { ShortcodeDef } from "@/lib/shortcodes-catalog";

type Items = Record<NonNullable<ShortcodeDef["source"]>, Array<{ label: string; code: string }>>;

const EMPTY: Record<NonNullable<ShortcodeDef["source"]>, string> = {
  sliders: "No sliders yet: add one in CMS → Slider.",
  faqs: "No FAQs yet: add one in CMS → FAQ.",
  forms: "No forms yet: build one in Builders → Form Builder.",
  modules: 'No module has "Show on Website" on.',
  customFields: "No Custom Fields yet: add a group in Builders → Custom Field.",
};

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-sm btn-outline-primary text-nowrap"
      aria-label={`Copy ${text}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          toast("error", "Copy failed. Select the text and copy it by hand.");
        }
      }}
    >
      <i className={`bi ${done ? "bi-check2" : "bi-clipboard"} me-1`} aria-hidden="true" />
      {done ? "Copied" : label}
    </button>
  );
}

export function ShortcodeCards({
  shortcodes,
  items,
}: {
  shortcodes: ShortcodeDef[];
  items: Items;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const current = shortcodes.find((shortcode) => shortcode.name === open) ?? null;
  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">Shortcodes</h1>
          <div className="small text-body-secondary">
            Use these shortcodes in page and blog content to add dynamic content.
          </div>
        </div>
      </div>

      <div className="row g-3 mb-4">
        {shortcodes.map((shortcode) => (
          <div className="col-md-6 col-xl-4" key={shortcode.name}>
            <div className="card h-100" id={shortcode.name} data-testid="shortcode-card">
              <div className="card-body d-flex flex-column">
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <code className="fs-6">[{shortcode.name}]</code>
                  <span className="small text-body-secondary">{shortcode.title}</span>
                </div>
                <p className="small text-body-secondary mt-2 mb-3">{shortcode.description}</p>
                <div className="mt-auto d-flex gap-2">
                  <CopyButton text={shortcode.example} label="Copy example" />
                  <button
                    type="button"
                    className="btn btn-sm btn-light border"
                    aria-haspopup="dialog"
                    onClick={() => setOpen(shortcode.name)}
                  >
                    View Details
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {current ? (
        <Modal
          title={`[${current.name}] Shortcode`}
          onClose={() => setOpen(null)}
          footer={
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(null)}>
              Close
            </button>
          }
        >
          <div className="u-stack" data-testid="shortcode-details">
            <div>
              <div className="fw-semibold small mb-1">Parameters</div>
              <table className="table table-sm small mb-0">
                <thead>
                  <tr>
                    <th>Parameter</th>
                    <th>Type</th>
                    <th>Default</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {current.params.map((param) => (
                    <tr key={param.name}>
                      <td>
                        <code>{param.name}</code>
                        {param.required ? <span className="text-danger"> *</span> : null}
                      </td>
                      <td>{param.type}</td>
                      <td>{param.default || "—"}</td>
                      <td>{param.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <div className="fw-semibold small mb-1">Example Usage</div>
              <div className="d-flex gap-2 align-items-center">
                <code className="flex-grow-1 bg-body-tertiary border rounded px-2 py-1">
                  {current.example}
                </code>
                <CopyButton text={current.example} label="Copy to Clipboard" />
              </div>
            </div>
            {current.source ? (
              <div>
                <div className="fw-semibold small mb-1">Ready to copy</div>
                {items[current.source].length === 0 ? (
                  <div className="small text-body-secondary">{EMPTY[current.source]}</div>
                ) : (
                  <ul
                    className="list-unstyled mb-0 u-stack"
                    style={{ maxHeight: 220, overflowY: "auto" }}
                  >
                    {items[current.source].map((item) => (
                      <li
                        key={item.code}
                        className="d-flex align-items-center justify-content-between gap-2 small"
                        data-testid="ready-item"
                      >
                        <span className="text-truncate" title={item.label}>
                          {item.label}
                          <br />
                          <code>{item.code}</code>
                        </span>
                        <CopyButton text={item.code} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </div>
        </Modal>
      ) : null}

      <div className="card">
        <div className="card-header bg-white fw-semibold">How to Use Shortcodes</div>
        <div className="card-body">
          <ol className="mb-0 small">
            <li>Copy the shortcode (or one of the ready-made ones above).</li>
            <li>
              Paste it into a page or blog post: in the grid editor, in a column, or on its own line
              in the content.
            </li>
            <li>Change the parameters as needed, for example another slug.</li>
            <li>Save and preview: the website shows the slider, form or list in its place.</li>
          </ol>
          <p className="small text-body-secondary mt-2 mb-0">
            In the visual page editor, use its Slider, FAQ, Form and Blog blocks instead. Theme
            templates show the same content with data-source attributes (see themes/README.md).
          </p>
        </div>
      </div>
    </>
  );
}
