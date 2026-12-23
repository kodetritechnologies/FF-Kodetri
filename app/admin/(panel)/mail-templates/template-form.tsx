"use client";

import { useState } from "react";
import {
  FieldNote,
  FormMessage,
  SubmitButton,
  keptValue,
  useFormAction,
} from "@/components/admin/form";
import { AiGenerateButton } from "@/components/admin/ai-generate";
import { RichText } from "@/components/admin/rich-text";
import { generateMailTemplateAction } from "@/lib/ai-generate";
import { SYSTEM_MAIL_TYPES, typeLabel } from "@/lib/mail-template-types";
import { saveMailTemplateAction } from "./actions";

interface TemplateValues {
  id: string;
  title: string;
  type: string;
  subject: string;
  content: string;
  status: string;
}

export function MailTemplateForm({
  types,
  template,
  aiReady = false,
}: {
  types: string[];
  template?: TemplateValues;
  /** AI is set up under Credentials Setting. */
  aiReady?: boolean;
}) {
  const [state, action, fieldsKey] = useFormAction(saveMailTemplateAction);
  const kept = (name: string, saved: string) => keptValue(state, name, saved);
  const errors = state.fieldErrors ?? {};
  const [title, setTitle] = useState(kept("title", template?.title ?? ""));
  const [type, setType] = useState(kept("type", template?.type ?? ""));
  const [subject, setSubject] = useState(kept("subject", template?.subject ?? ""));
  const [content, setContent] = useState(kept("content", template?.content ?? ""));
  // A new key re-creates the editor with the text the AI wrote.
  const [editorKey, setEditorKey] = useState(0);

  async function generate(prompt: string): Promise<string | null> {
    const result = await generateMailTemplateAction(prompt, type);
    if (!result.ok) return result.message;
    setSubject(result.data.subject);
    if (!title.trim()) setTitle(result.data.title);
    setContent(result.data.html);
    setEditorKey((value) => value + 1);
    return null;
  }
  const system = SYSTEM_MAIL_TYPES[type];
  // Sample values so the preview reads like a real email.
  const sample: Record<string, string> = {
    name: "Asha",
    email: "asha@example.com",
    link: "https://example.com/link",
    days: "7",
    site_name: "Your website",
  };
  const fill = (text: string) =>
    text.replace(
      /\{\{\s*([a-z_]+)\s*\}\}/gi,
      (match, key: string) => sample[key.toLowerCase()] ?? match,
    );
  const empty = !content || content.replace(/<[^>]*>/g, "").trim() === "";

  return (
    <div className="row g-4">
      <div className="col-lg-6">
        <form action={action} noValidate>
          <FormMessage state={state} />
          {template ? <input type="hidden" name="id" value={template.id} /> : null}
          <div key={fieldsKey} className="card">
            <div className="card-header card-header-dark fw-semibold">
              {template ? "Edit Email Template" : "Create Email Template"}
            </div>
            <div className="card-body u-stack">
              <div>
                <label htmlFor="templateTitle" className="form-label">
                  Title <span className="text-danger">*</span>
                </label>
                <input
                  id="templateTitle"
                  name="title"
                  className={`form-control ${errors.title ? "is-invalid" : ""}`}
                  placeholder="Enter template title"
                  maxLength={200}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
                <FieldNote state={state} name="title" />
              </div>
              <div>
                <label htmlFor="templateType" className="form-label">
                  Type <span className="text-danger">*</span>
                </label>
                <select
                  id="templateType"
                  name="type"
                  className={`form-select ${errors.type ? "is-invalid" : ""}`}
                  value={type}
                  onChange={(event) => setType(event.target.value)}
                >
                  <option value="">Select Type</option>
                  {types.map((item) => (
                    <option key={item} value={item} className="text-capitalize">
                      {typeLabel(item)}
                    </option>
                  ))}
                  <option value="other">Other</option>
                </select>
                <FieldNote state={state} name="type" />
              </div>
              {type === "other" ? (
                <div>
                  <label htmlFor="otherTemplateType" className="form-label">
                    Specify New Type Name <span className="text-danger">*</span>
                  </label>
                  <input
                    id="otherTemplateType"
                    name="other_type"
                    className={`form-control ${errors.other_type ? "is-invalid" : ""}`}
                    placeholder="e.g., feedback_response"
                    defaultValue={kept("other_type", "")}
                  />
                  <FieldNote state={state} name="other_type" />
                </div>
              ) : null}
              <div>
                <label htmlFor="templateStatus" className="form-label">
                  Status
                </label>
                <select
                  id="templateStatus"
                  name="status"
                  className="form-select"
                  defaultValue={kept("status", template?.status ?? "active")}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              {system ? (
                <div className="alert alert-info small mb-0">
                  <div className="fw-semibold mb-1">{system.label}</div>
                  While this template is active, the system sends it instead of its built-in email.
                  You can use:
                  <ul className="mb-0 mt-1">
                    {Object.entries(system.variables).map(([key, label]) => (
                      <li key={key}>
                        <code>{`{{${key}}}`}</code> — {label}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="d-flex align-items-center justify-content-between">
                <h6 className="mb-0">
                  <strong>
                    <i className="bi bi-envelope me-1" aria-hidden="true" /> Email Content
                  </strong>
                </h6>
                <AiGenerateButton ready={aiReady} placeholder="E.g., Write a welcome email for new customers with a 10% discount offer." generate={generate} />
              </div>
              <div>
                <label htmlFor="emailSubject" className="form-label">
                  Subject Line <span className="text-danger">*</span>
                </label>
                <input
                  id="emailSubject"
                  name="subject"
                  className={`form-control ${errors.subject ? "is-invalid" : ""}`}
                  placeholder="Enter email subject line"
                  maxLength={300}
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                />
                <FieldNote state={state} name="subject" />
              </div>
              <div>
                <div className="form-label">
                  Message Body <span className="text-danger">*</span>
                </div>
                <RichText
                  key={editorKey}
                  name="content"
                  defaultValue={content}
                  minHeight={240}
                  ariaLabel="Message body"
                  onChange={setContent}
                />
                <FieldNote state={state} name="content" />
              </div>
              <div>
                <SubmitButton>{template ? "Update Template" : "Create Template"}</SubmitButton>
              </div>
            </div>
          </div>
        </form>
      </div>

      <div className="col-lg-6">
        <div className="card mail-preview">
          <div className="card-header bg-white fw-semibold">
            <i className="bi bi-eye me-1" aria-hidden="true" /> Preview
          </div>
          <div className="card-body">
            <h6>
              <strong>
                <i className="bi bi-envelope me-1" aria-hidden="true" />{" "}
                {title || "Your Template Title"}
              </strong>
            </h6>
            {subject ? (
              <p className="text-body-secondary mb-2">
                <strong>Subject:</strong> {fill(subject)}
              </p>
            ) : null}
            <div className="mail-preview-body">
              {empty ? (
                <p className="text-body-secondary text-center py-5 mb-0">
                  Start typing in the editor to see the preview here...
                </p>
              ) : (
                // The editor's own HTML; it is cleaned on the server when saved.
                <div dangerouslySetInnerHTML={{ __html: fill(content) }} />
              )}
            </div>
            {system ? (
              <div className="small text-body-secondary mt-2">
                Variables are shown with sample values.
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
