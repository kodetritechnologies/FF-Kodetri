"use client";

import Link from "next/link";
import { useState } from "react";
import Swal from "sweetalert2";
import { AiGenerateButton } from "@/components/admin/ai-generate";
import { RichText } from "@/components/admin/rich-text";
import { generateFormEmailsAction } from "@/lib/ai-generate";
import { saveFormEmailAction } from "../../actions";

type Field = { key: string; label: string };

function Variables({ fields }: { fields: Field[] }) {
  return (
    <div className="small text-body-secondary mt-2">
      You can use: <code>{"{{all_fields}}"}</code> (every answer as a table),{" "}
      <code>{"{{form_name}}"}</code>, <code>{"{{site_name}}"}</code>
      {fields.map((field) => (
        <span key={field.key}>
          , <code title={field.label}>{`{{${field.key}}}`}</code>
        </span>
      ))}
    </div>
  );
}

function sample(text: string, fields: Field[], formName: string): string {
  const values: Record<string, string> = {
    form_name: formName,
    site_name: "Your website",
    all_fields: `<table class="table table-sm table-bordered mb-0">${fields.map((field) => `<tr><th>${field.label}</th><td>…</td></tr>`).join("")}</table>`,
  };
  for (const field of fields) values[field.key] = `[${field.label}]`;
  return text.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (match, key: string) => values[key] ?? match);
}

export function EmailForms({
  id,
  formName,
  visitorEnabled,
  fields,
  admin,
  customer,
  defaultTo,
  aiReady = false,
}: {
  id: string;
  formName: string;
  visitorEnabled: boolean;
  fields: Field[];
  admin: { to: string; subject: string; body: string };
  customer: { subject: string; body: string };
  defaultTo: string;
  /** AI is set up under Credentials Setting. */
  aiReady?: boolean;
}) {
  const [adminValues, setAdmin] = useState(admin);
  const [customerValues, setCustomer] = useState(customer);
  // New keys re-create the editors with the text the AI wrote.
  const [editorKey, setEditorKey] = useState(0);

  async function generate(prompt: string): Promise<string | null> {
    const result = await generateFormEmailsAction(id, prompt);
    if (!result.ok) return result.message;
    setCustomer((current) => ({ ...current, ...result.data.customer }));
    setAdmin((current) => ({ ...current, ...result.data.admin }));
    setEditorKey((value) => value + 1);
    void Swal.fire({ icon: "success", title: "Generated!", text: "AI successfully generated the templates. Check them and save each one.", timer: 2000, showConfirmButton: false });
    return null;
  }
  const [saving, setSaving] = useState<"" | "admin" | "customer">("");

  async function save(which: "admin" | "customer") {
    setSaving(which);
    const result = await saveFormEmailAction(
      id,
      which,
      which === "admin" ? adminValues : customerValues,
    ).catch(() => ({ ok: false, message: "The server could not be reached. Try again." }));
    setSaving("");
    void Swal.fire({
      icon: result.ok ? "success" : "error",
      title: result.ok ? "Success!" : "Save Failed",
      text: result.message,
      confirmButtonColor: "#1c4179",
    });
  }

  return (
    <>
      <ul className="nav nav-tabs justify-content-center mb-3">
        <li className="nav-item">
          <Link className="nav-link" href={`/admin/forms/${id}/edit`}>
            Form Builder
          </Link>
        </li>
        <li className="nav-item">
          <span className="nav-link active">Main Email / Visitor Email</span>
        </li>
      </ul>
      <div className="d-flex justify-content-end mb-3">
        <AiGenerateButton
          ready={aiReady}
          title="AI Generate"
          label="🤖 AI Generate"
          className="btn btn-warning"
          placeholder={`E.g., A friendly thank-you for the ${formName} form, and a short alert for our team.`}
          generate={generate}
        />
      </div>

      <div className="row g-3 mb-4">
        <div className="col-lg-6">
          <div className="card">
            <div className="card-header card-header-dark fw-semibold">Customer Email Settings</div>
            <div className="card-body u-stack">
              {!visitorEnabled ? (
                <div className="alert alert-warning small mb-0">
                  &quot;Send Email to Visitor&quot; is off on the Form Builder tab, so this email is
                  not sent.
                </div>
              ) : null}
              <div>
                <label className="form-label" htmlFor="ce-subject">
                  Email Subject
                </label>
                <input
                  id="ce-subject"
                  className="form-control"
                  placeholder="Thank you for contacting us"
                  value={customerValues.subject}
                  onChange={(event) =>
                    setCustomer((current) => ({ ...current, subject: event.target.value }))
                  }
                />
              </div>
              <div>
                <div className="form-label">Email Body</div>
                <RichText
                  key={`c${editorKey}`}
                  defaultValue={customerValues.body}
                  ariaLabel="Customer email body"
                  onChange={(html) => setCustomer((current) => ({ ...current, body: html }))}
                />
                <Variables fields={fields} />
              </div>
              <div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={saving === "customer"}
                  onClick={() => void save("customer")}
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card mail-preview">
            <div className="card-header bg-white fw-semibold">
              <i className="bi bi-envelope-open me-1" aria-hidden="true" /> Customer Email Preview
            </div>
            <div className="card-body">
              <p className="mb-2">
                <strong>Subject:</strong>{" "}
                {customerValues.subject
                  ? sample(customerValues.subject, fields, formName)
                  : "(No subject — a standard thank-you subject is used)"}
              </p>
              <div
                className="mail-preview-body"
                dangerouslySetInnerHTML={{
                  __html: customerValues.body
                    ? sample(customerValues.body, fields, formName)
                    : "<p class='text-body-secondary mb-0'>No content — a standard thank-you message with the answers is sent.</p>",
                }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-6">
          <div className="card">
            <div className="card-header card-header-dark fw-semibold">
              Admin / Owner Email Settings
            </div>
            <div className="card-body u-stack">
              <div>
                <label className="form-label" htmlFor="ae-to">
                  Send To
                </label>
                <input
                  id="ae-to"
                  className="form-control"
                  placeholder={defaultTo}
                  value={adminValues.to}
                  onChange={(event) =>
                    setAdmin((current) => ({ ...current, to: event.target.value }))
                  }
                />
                <div className="form-text">
                  Leave empty to use the form&apos;s Email ({defaultTo}).
                </div>
              </div>
              <div>
                <label className="form-label" htmlFor="ae-subject">
                  Email Subject
                </label>
                <input
                  id="ae-subject"
                  className="form-control"
                  placeholder={`New Submission: ${formName}`}
                  value={adminValues.subject}
                  onChange={(event) =>
                    setAdmin((current) => ({ ...current, subject: event.target.value }))
                  }
                />
              </div>
              <div>
                <div className="form-label">Email Body</div>
                <RichText
                  key={`a${editorKey}`}
                  defaultValue={adminValues.body}
                  ariaLabel="Admin email body"
                  onChange={(html) => setAdmin((current) => ({ ...current, body: html }))}
                />
                <Variables fields={fields} />
              </div>
              <div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={saving === "admin"}
                  onClick={() => void save("admin")}
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card mail-preview">
            <div className="card-header bg-white fw-semibold">
              <i className="bi bi-bell me-1" aria-hidden="true" /> Admin Email Preview
            </div>
            <div className="card-body">
              <p className="mb-1">
                <strong>To:</strong> {adminValues.to || defaultTo || "(Not set)"}
              </p>
              <p className="mb-2">
                <strong>Subject:</strong>{" "}
                {adminValues.subject
                  ? sample(adminValues.subject, fields, formName)
                  : `New Submission: ${formName}`}
              </p>
              <div
                className="mail-preview-body"
                dangerouslySetInnerHTML={{
                  __html: adminValues.body
                    ? sample(adminValues.body, fields, formName)
                    : "<p class='text-body-secondary mb-0'>No content — the standard email with every answer is sent.</p>",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
