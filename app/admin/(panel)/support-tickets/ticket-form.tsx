"use client";

import { CancelButton } from "@/components/admin/cancel-button";
import { FieldNote, FormField, FormMessage, SubmitButton, keptValue, useFormAction } from "@/components/admin/form";
import { createTicketAction } from "./actions";

export function TicketForm() {
  const [state, action, fieldsKey] = useFormAction(createTicketAction);
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <div className="row g-3" key={fieldsKey}>
        <div className="col-lg-8">
          <div className="card">
            <div className="card-header card-header-dark">Ticket Information</div>
            <div className="card-body u-stack">
              <FormField name="subject" label="Subject" state={state} required maxLength={200} placeholder="Short summary of the problem" />
              <div>
                <label htmlFor="message" className="form-label">
                  Message <span className="text-danger">*</span>
                </label>
                <textarea id="message" name="message" rows={6} className={`form-control ${state.fieldErrors?.message ? "is-invalid" : ""}`} defaultValue={keptValue(state, "message", "")} />
                <FieldNote state={state} name="message" />
              </div>
              <div className="u-grid-3">
                <FormField name="name" label="Submitter Name" state={state} required maxLength={200} />
                <FormField name="email" label="Email" type="email" state={state} />
                <FormField name="phone" label="Phone" type="tel" state={state} />
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card">
            <div className="card-header card-header-dark">Manage Ticket</div>
            <div className="card-body u-stack">
              <FormField name="ticket_type" label="Ticket Type" state={state} defaultValue="support" required maxLength={60} />
              <div>
                <label htmlFor="priority" className="form-label">
                  Priority
                </label>
                <select id="priority" name="priority" className="form-select" defaultValue={keptValue(state, "priority", "medium")}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>
            <div className="card-footer bg-white d-flex gap-2">
              <SubmitButton>Submit</SubmitButton>
              <CancelButton href="/admin/support-tickets" />
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
