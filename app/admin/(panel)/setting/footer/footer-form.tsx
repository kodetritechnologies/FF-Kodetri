"use client";

import { useRef, useState } from "react";
import Swal from "sweetalert2";
import { RichText } from "@/components/admin/rich-text";
import { saveFooterSectionsAction } from "../actions";

const MAX_CARDS = 5;

interface Card {
  key: number;
  title: string;
  content: string;
  titleError?: boolean;
  contentError?: boolean;
}

const isEmptyHtml = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .trim() === "";

export function FooterSectionsForm({
  initial,
  readOnly,
}: {
  initial: Array<{ title: string; content: string }>;
  readOnly: boolean;
}) {
  const nextKey = useRef(initial.length);
  const [cards, setCards] = useState<Card[]>(
    initial.map((section, index) => ({ key: index, ...section })),
  );
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);

  const update = (key: number, change: Partial<Card>) =>
    setCards((current) =>
      current.map((card) => (card.key === key ? { ...card, ...change } : card)),
    );

  function add() {
    if (cards.length >= MAX_CARDS) return;
    setCards((current) => [...current, { key: nextKey.current++, title: "", content: "" }]);
  }

  async function remove(key: number) {
    const answer = await Swal.fire({
      title: "Remove Section?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      confirmButtonText: "Yes, remove it!",
    });
    if (answer.isConfirmed) setCards((current) => current.filter((card) => card.key !== key));
  }

  function dropOn(target: number) {
    if (dragging === null || dragging === target) return;
    setCards((current) => {
      const from = current.findIndex((card) => card.key === dragging);
      const to = current.findIndex((card) => card.key === target);
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  async function save() {
    const checked = cards.map((card) => ({
      ...card,
      titleError: !card.title.trim(),
      contentError: isEmptyHtml(card.content),
    }));
    setCards(checked);
    if (checked.some((card) => card.titleError || card.contentError)) {
      void Swal.fire({
        icon: "warning",
        title: "Required Fields",
        text: "Please fill all titles and content.",
      });
      return;
    }
    setSaving(true);
    const result = await saveFooterSectionsAction(
      checked.map(({ title, content }) => ({ title, content })),
    ).catch(() => ({ ok: false, message: "The server could not be reached. Try again." }));
    setSaving(false);
    if (result.ok)
      void Swal.fire({ icon: "success", title: "Saved!", timer: 1500, showConfirmButton: false });
    else void Swal.fire({ icon: "error", title: "Error", text: result.message });
  }

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <h3 className="mt-3 mb-0">Footer Settings</h3>
        {!readOnly ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />{" "}
                Saving...
              </>
            ) : (
              <>
                <i className="bi bi-save me-2" aria-hidden="true" />
                Save All Changes
              </>
            )}
          </button>
        ) : null}
      </div>

      <div className="row">
        {cards.map((card) => (
          <div
            key={card.key}
            className={`col-lg-6 mb-4 footer-card-item ${dragging === card.key ? "is-dragging" : ""}`}
            onDragOver={(event) => {
              if (dragging !== null) event.preventDefault();
            }}
            onDrop={(event) => {
              event.preventDefault();
              dropOn(card.key);
              setDragging(null);
            }}
          >
            <div className="card h-100">
              <div className="card-header card-header-dark d-flex align-items-center gap-2">
                {!readOnly ? (
                  <span
                    className="footer-drag-handle"
                    title="Drag to reorder"
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", String(card.key));
                      setDragging(card.key);
                    }}
                    onDragEnd={() => setDragging(null)}
                  >
                    <i className="bi bi-grip-vertical fs-4" aria-hidden="true" />
                  </span>
                ) : null}
                <input
                  type="text"
                  className={`form-control footer-title-input ${card.titleError ? "is-invalid" : ""}`}
                  value={card.title}
                  placeholder="Enter Section Title Here..."
                  aria-label="Section title"
                  maxLength={100}
                  readOnly={readOnly}
                  onChange={(event) =>
                    update(card.key, { title: event.target.value, titleError: false })
                  }
                />
                {!readOnly ? (
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    aria-label="Remove section"
                    onClick={() => void remove(card.key)}
                  />
                ) : null}
              </div>
              <div className={`card-body ${card.contentError ? "footer-editor-invalid" : ""}`}>
                <RichText
                  defaultValue={card.content}
                  ariaLabel={`${card.title || "Section"} content`}
                  onChange={(html) => update(card.key, { content: html, contentError: false })}
                />
              </div>
            </div>
          </div>
        ))}

        {!readOnly && cards.length < MAX_CARDS ? (
          <div className="col-lg-6 mb-4">
            <button type="button" className="footer-add-card" onClick={add}>
              <i className="bi bi-plus-circle footer-add-icon" aria-hidden="true" />
              <span className="h3 mt-3 mb-0">Add More Section</span>
            </button>
          </div>
        ) : null}
      </div>
      {cards.length === 0 && readOnly ? (
        <p className="text-body-secondary">No footer sections yet.</p>
      ) : null}
    </div>
  );
}
