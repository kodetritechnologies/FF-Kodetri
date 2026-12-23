"use client";

import { useActionState, useRef, useState } from "react";
import { createCustomerTicketAction } from "./actions";

export function NewTicketForm() {
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(createCustomerTicketAction, { ok: false, message: "" });
  const formRef = useRef<HTMLFormElement>(null);

  const showForm = open && !state.ok;

  const handleSubmit = (formData: FormData) => {
    formAction(formData);
  };

  return (
    <div className="mb-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h2 className="h5 mb-0">Support Tickets</h2>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setOpen((prev) => !prev)}
        >
          <i className={`bi bi-${showForm ? "x-lg" : "plus-lg"} me-1`} aria-hidden="true" />
          {showForm ? "Cancel" : "New Ticket"}
        </button>
      </div>

      {state.message ? (
        <div className={`alert alert-${state.ok ? "success" : "danger"} alert-dismissible fade show`} role="alert">
          {state.message}
        </div>
      ) : null}

      {showForm ? (
        <div className="card shadow-sm mb-4">
          <div className="card-header bg-light fw-semibold">Raise a Support Ticket</div>
          <div className="card-body">
            <form ref={formRef} action={handleSubmit}>
              <div className="mb-3">
                <label htmlFor="ticket-subject" className="form-label small fw-semibold">
                  Subject <span className="text-danger">*</span>
                </label>
                <input
                  id="ticket-subject"
                  name="subject"
                  type="text"
                  required
                  maxLength={200}
                  className="form-control"
                  placeholder="Brief summary of your question or issue"
                />
              </div>

              <div className="mb-3">
                <label htmlFor="ticket-priority" className="form-label small fw-semibold">
                  Priority
                </label>
                <select id="ticket-priority" name="priority" className="form-select" defaultValue="medium">
                  <option value="low">Low - General query</option>
                  <option value="medium">Medium - Normal assistance</option>
                  <option value="high">High - Urgent issue</option>
                </select>
              </div>

              <div className="mb-3">
                <label htmlFor="ticket-message" className="form-label small fw-semibold">
                  Message <span className="text-danger">*</span>
                </label>
                <textarea
                  id="ticket-message"
                  name="message"
                  rows={4}
                  required
                  maxLength={10000}
                  className="form-control"
                  placeholder="Describe your issue or question in detail..."
                />
              </div>

              <div className="d-flex justify-content-end gap-2">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isPending}>
                  {isPending ? "Submitting..." : "Submit Ticket"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
