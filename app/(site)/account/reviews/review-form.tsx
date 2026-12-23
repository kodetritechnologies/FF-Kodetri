"use client";

import { useActionState, useEffect, useState } from "react";
import { submitReviewAction, type ReviewState } from "./actions";

interface PurchasedItem {
  id: string;
  name: string;
}

export function ReviewForm({ purchasedItems }: { purchasedItems: PurchasedItem[] }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [state, formAction, isPending] = useActionState(submitReviewAction, {} as ReviewState);
  const [hiddenState, setHiddenState] = useState<ReviewState | null>(null);

  useEffect(() => {
    if (!state.ok && !state.error) return;
    const timer = window.setTimeout(() => setHiddenState(state), 1000);
    return () => window.clearTimeout(timer);
  }, [state]);

  const alertVisible = hiddenState !== state;
  const showSuccess = alertVisible && state.ok;

  return (
    <div className="card mb-4 shadow-sm border-0">
      <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
        <h2 className="h6 mb-0 fw-bold">Write a Product Review</h2>
        <button
          type="button"
          className="btn btn-sm btn-outline-primary"
          onClick={() => setOpen(!open)}
        >
          {open ? "Cancel" : "+ New Review"}
        </button>
      </div>

      {open && (
        <div className="card-body">
          {showSuccess && (
            <div className="alert alert-success d-flex align-items-center" role="alert">
              <i className="bi bi-check-circle-fill me-2" />
              <div>Thank you! Your review has been submitted successfully.</div>
            </div>
          )}

          {alertVisible && state.error && !showSuccess && (
            <div className="alert alert-danger" role="alert">
              {state.error}
            </div>
          )}

          <form action={formAction}>
            {purchasedItems.length > 0 && (
              <div className="mb-3">
                <label htmlFor="productId" className="form-label small fw-semibold">
                  Select Product
                </label>
                <select id="productId" name="productId" className="form-select">
                  <option value="">General Shop Review / Not listed</option>
                  {purchasedItems.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mb-3">
              <label className="form-label small fw-semibold d-block">Rating</label>
              <div className="d-flex gap-2 align-items-center">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className="btn btn-link p-0 text-warning text-decoration-none"
                    onClick={() => setRating(star)}
                    aria-label={`${star} star`}
                  >
                    <i className={`bi bi-star${star <= rating ? "-fill" : ""} fs-4`} />
                  </button>
                ))}
                <span className="ms-2 small text-muted">({rating} of 5 stars)</span>
                <input type="hidden" name="rating" value={rating} />
              </div>
            </div>

            <div className="mb-3">
              <label htmlFor="title" className="form-label small fw-semibold">
                Headline / Title (optional)
              </label>
              <input
                id="title"
                name="title"
                type="text"
                className="form-control"
                placeholder="e.g. Great quality, fits perfectly!"
                maxLength={200}
              />
            </div>

            <div className="mb-3">
              <label htmlFor="comment" className="form-label small fw-semibold">
                Your Review <span className="text-danger">*</span>
              </label>
              <textarea
                id="comment"
                name="comment"
                rows={4}
                className={`form-control ${state.fieldErrors?.comment ? "is-invalid" : ""}`}
                placeholder="Write your feedback about this product..."
                maxLength={2000}
                required
              />
              {state.fieldErrors?.comment && (
                <div className="invalid-feedback">{state.fieldErrors.comment}</div>
              )}
            </div>

            <button type="submit" disabled={isPending} className="btn btn-primary">
              {isPending ? "Submitting..." : "Submit Review"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

