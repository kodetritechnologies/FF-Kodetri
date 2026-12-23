"use client";

import { useRef, useState } from "react";
import { CancelButton } from "@/components/admin/cancel-button";
import { FieldNote, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { RichText } from "@/components/admin/rich-text";
import { saveFaqAction } from "./actions";

interface Item {
  key: number;
  ques: string;
  ans: string;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[_\s]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function FaqForm({
  siteUrl,
  faq,
}: {
  siteUrl: string;
  faq?: { id: string; title: string; slug: string; items: Array<{ ques: string; ans: string }> };
}) {
  const [state, action] = useFormAction(saveFaqAction);
  const nextKey = useRef(faq?.items.length ?? 1);
  const [title, setTitle] = useState(faq?.title ?? "");
  const [slug, setSlug] = useState(faq?.slug ?? "");
  const [items, setItems] = useState<Item[]>(
    faq?.items.length ? faq.items.map((item, index) => ({ key: index, ...item })) : [{ key: 0, ques: "", ans: "" }],
  );

  const patch = (key: number, change: Partial<Item>) =>
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...change } : item)));

  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {faq ? <input type="hidden" name="id" value={faq.id} /> : null}
      <input type="hidden" name="question_answers" value={JSON.stringify(items.map(({ ques, ans }) => ({ ques, ans })))} />

      <div className="row g-3">
        <div className="col-lg-7">
          <div className="card">
            <div className="card-header card-header-dark">Main Details of FAQs</div>
            <div className="card-body">
              <label htmlFor="title" className="form-label">
                FAQ Title <span className="text-danger">*</span>
              </label>
              <input
                id="title"
                name="title"
                className={`form-control ${state.fieldErrors?.title ? "is-invalid" : ""}`}
                placeholder="FAQ title"
                maxLength={200}
                value={title}
                onChange={(event) => {
                  const value = event.target.value;
                  // While creating, the slug follows the title; when editing, only if it is empty.
                  if (!faq || slug === "") setSlug(slugify(value));
                  setTitle(value);
                }}
              />
              <FieldNote state={state} name="title" />
            </div>
          </div>

          <div className="card mt-3">
            <div className="card-header card-header-dark d-flex align-items-center justify-content-between">
              <span>List of Q&amp;A&apos;s</span>
              <button
                type="button"
                className="btn btn-sm btn-light"
                onClick={() => setItems((list) => [...list, { key: nextKey.current++, ques: "", ans: "" }])}
              >
                + Add New
              </button>
            </div>
            <div className="card-body u-stack">
              {items.length === 0 ? <p className="text-body-secondary mb-0">No questions yet. Use &quot;+ Add New&quot;.</p> : null}
              {items.map((item, index) => (
                <div key={item.key} className="qa-item">
                  <button type="button" className="btn-close" aria-label={`Remove question ${index + 1}`} onClick={() => setItems((list) => list.filter((entry) => entry.key !== item.key))} />
                  <label htmlFor={`ques-${item.key}`} className="form-label">
                    Question <span className="text-danger">*</span>
                  </label>
                  <input id={`ques-${item.key}`} className="form-control mb-3" placeholder="Your Question" maxLength={500} value={item.ques} onChange={(event) => patch(item.key, { ques: event.target.value })} />
                  <RichText defaultValue={item.ans} onChange={(html) => patch(item.key, { ans: html })} ariaLabel={`Answer ${index + 1}`} />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="col-lg-5">
          <div className="card">
            <div className="card-header card-header-dark">Slug</div>
            <div className="card-body">
              <input
                name="slug"
                aria-label="Slug"
                className={`form-control ${state.fieldErrors?.slug ? "is-invalid" : ""}`}
                placeholder="url-friendly-slug"
                maxLength={100}
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                onBlur={() => setSlug((value) => slugify(value))}
              />
              <FieldNote state={state} name="slug" />
              <div className="form-text text-break">
                {siteUrl}/faq/{slug || "your-faq-slug"}
              </div>
            </div>
            <div className="card-footer bg-white d-flex gap-2">
              <SubmitButton>{faq ? "Update" : "Submit"}</SubmitButton>
              <CancelButton href="/admin/faq" tone="danger" />
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
