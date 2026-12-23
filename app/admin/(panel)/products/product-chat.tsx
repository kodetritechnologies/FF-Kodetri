"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/admin/modal";
import { toast } from "@/lib/confirm";
import type { ChatMessage, ChatProductRow, ChatProposal } from "@/lib/store/product-chat";
import { applyProductChatAction, productChatAction } from "./chat-actions";

interface Entry extends ChatMessage {
  products?: ChatProductRow[];
  proposal?: ChatProposal | null;
  /** "applied" / "cancelled" once the admin chose. */
  outcome?: string;
  steps?: string[];
  error?: boolean;
}

const EXAMPLES = ["Which products are out of stock?", "Show me the draft products", "Put Linen Shirt on sale for 999"];

/** Products → AI Chat: ask about products, and create or change them after a confirmation. */
export function ProductChat({ symbol, canCreate, canUpdate }: { symbol: string; canCreate: boolean; canUpdate: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [entries, busy]);
  const money = (value: number | null) => (value === null ? "—" : `${symbol}${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);

  const send = async (message: string) => {
    const question = message.trim().slice(0, 2000);
    if (!question || busy) return;
    const next: Entry[] = [...entries, { role: "admin", text: question }];
    setEntries(next);
    setText("");
    setBusy(true);
    const answer = await productChatAction(next.filter((entry) => !entry.error).map(({ role, text: body }) => ({ role, text: body }))).catch(() => null);
    setBusy(false);
    if (!answer || !answer.ok) {
      setEntries([...next, { role: "assistant", text: answer?.message || "Something went wrong. Please try again.", error: true }]);
      return;
    }
    setEntries([...next, { role: "assistant", text: answer.reply, products: answer.products, proposal: answer.proposal, steps: answer.steps }]);
  };

  const decide = async (index: number, apply: boolean) => {
    const entry = entries[index];
    if (!entry?.proposal) return;
    if (!apply) {
      setEntries(entries.map((item, i) => (i === index ? { ...item, outcome: "cancelled" } : item)));
      return;
    }
    setBusy(true);
    const result = await applyProductChatAction(entry.proposal).catch(() => ({ ok: false, message: "Something went wrong.", id: undefined }));
    setBusy(false);
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) {
      setEntries([
        ...entries.map((item, i) => (i === index ? { ...item, outcome: "applied" } : item)),
        // Tell the assistant on the next message what happened.
        { role: "assistant", text: `${result.message}${result.id ? ` (id ${result.id})` : ""}` },
      ]);
      router.refresh();
    }
  };

  const allowed = (proposal: ChatProposal) => (proposal.kind === "create" ? canCreate : canUpdate);

  return (
    <>
      <button type="button" className="btn btn-outline-primary" onClick={() => setOpen(true)} data-testid="product-chat-open">
        <i className="bi bi-chat-dots me-1" aria-hidden="true" /> AI Chat
      </button>
      {open ? (
        <Modal
          title="Product AI Chat"
          maxWidth={760}
          onClose={() => !busy && setOpen(false)}
          footer={
            <form
              className="d-flex gap-2 w-100"
              onSubmit={(event) => {
                event.preventDefault();
                void send(text);
              }}
            >
              <input className="form-control" placeholder="Ask about your products, or ask for a change..." value={text} onChange={(event) => setText(event.target.value)} maxLength={2000} aria-label="Message" disabled={busy} />
              <button type="submit" className="btn btn-primary text-nowrap" disabled={busy || !text.trim()}>
                {busy ? <span className="spinner-border spinner-border-sm" aria-hidden="true" /> : <i className="bi bi-send" aria-hidden="true" />} Send
              </button>
              {entries.length ? (
                <button type="button" className="btn btn-outline-secondary text-nowrap" disabled={busy} onClick={() => setEntries([])}>
                  New chat
                </button>
              ) : null}
            </form>
          }
        >
          <div data-testid="product-chat" style={{ minHeight: 260 }}>
            {!entries.length ? (
              <div className="text-body-secondary small">
                <p className="mb-2">Ask the assistant to find products, check stock and prices, or create and change products. Every change is shown first and saved only when you press Apply.</p>
                <div className="d-flex flex-wrap gap-2">
                  {EXAMPLES.map((example) => (
                    <button key={example} type="button" className="btn btn-sm btn-light" onClick={() => void send(example)}>
                      {example}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {entries.map((entry, index) => (
              <div key={index} className={`d-flex mb-3 ${entry.role === "admin" ? "justify-content-end" : ""}`}>
                <div className={`rounded-3 p-2 px-3 ${entry.role === "admin" ? "bg-primary text-white" : entry.error ? "bg-danger-subtle" : "bg-body-tertiary"}`} style={{ maxWidth: "88%" }} data-testid={entry.role === "admin" ? "chat-admin" : "chat-assistant"}>
                  {entry.steps?.length ? <div className="small text-body-secondary mb-1">{entry.steps.join(" · ")}</div> : null}
                  <div style={{ whiteSpace: "pre-wrap" }}>{entry.text}</div>
                  {entry.products?.length ? (
                    <div className="table-responsive mt-2">
                      <table className="table table-sm small mb-0 bg-white" data-testid="chat-products">
                        <thead>
                          <tr>
                            <th>Product</th>
                            <th>SKU</th>
                            <th>Status</th>
                            <th className="text-end">Price</th>
                            <th className="text-end">Stock</th>
                          </tr>
                        </thead>
                        <tbody>
                          {entry.products.map((row) => (
                            <tr key={row.id}>
                              <td>
                                <Link href={`/admin/products/${row.id}/edit`}>{row.name}</Link>
                              </td>
                              <td>{row.sku || "—"}</td>
                              <td className="text-capitalize">{row.status.replace(/_/g, " ")}</td>
                              <td className="text-end text-nowrap">
                                {row.salePrice !== null ? (
                                  <>
                                    <s className="text-body-secondary">{money(row.price)}</s> {money(row.salePrice)}
                                  </>
                                ) : (
                                  money(row.price)
                                )}
                                {row.type === "variable" ? <span className="text-body-secondary"> +</span> : null}
                              </td>
                              <td className="text-end">{row.stock === null ? "Unlimited" : row.stock}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                  {entry.proposal ? (
                    <div className="card mt-2 border-warning" data-testid="chat-proposal">
                      <div className="card-body p-2 small">
                        <div className="fw-semibold mb-1">{entry.proposal.kind === "create" ? `New product: ${entry.proposal.name}` : `Change ${entry.proposal.name}`}</div>
                        <ul className="mb-2 ps-3">
                          {entry.proposal.lines.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                        {entry.outcome ? (
                          <span className={`badge ${entry.outcome === "applied" ? "bg-success" : "bg-secondary"}`}>{entry.outcome === "applied" ? "Applied" : "Cancelled"}</span>
                        ) : allowed(entry.proposal) ? (
                          <div className="d-flex gap-2">
                            <button type="button" className="btn btn-sm btn-success text-white" disabled={busy} onClick={() => void decide(index, true)}>
                              Apply
                            </button>
                            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => void decide(index, false)}>
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="text-danger">You do not have permission to {entry.proposal.kind === "create" ? "create" : "change"} products.</span>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            {busy ? (
              <div className="text-body-secondary small">
                <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                Thinking...
              </div>
            ) : null}
            <div ref={end} />
          </div>
        </Modal>
      ) : null}
    </>
  );
}
