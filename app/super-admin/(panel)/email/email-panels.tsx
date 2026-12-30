"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Swal from "sweetalert2";
import { FieldNote, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { RichText } from "@/components/admin/rich-text";
import { CREDENTIALS, type CredentialView } from "@/lib/credentials-def";
import { toast } from "@/lib/confirm";
import {
  PLATFORM_MAIL_TEMPLATE_TYPES,
  PLATFORM_SYSTEM_MAIL_TYPES,
  platformTemplateTypeLabel,
} from "@/lib/platform/mail-templates-def";
import {
  saveSuperMailTemplateAction,
  saveSuperSmtpAction,
  sendSuperTestEmailAction,
} from "../settings-actions";

const SMTP_DEF = CREDENTIALS.find((item) => item.kind === "smtp")!;

export function SuperSmtpSettingsForm({
  view,
}: {
  view: CredentialView;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(view.enabled);
  const [values, setValues] = useState(view.values);
  const [saved, setSaved] = useState(view.savedSecrets);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const id = (name: string) => `super-smtp-${name}`;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await saveSuperSmtpAction({ enable: enabled, values }).catch(() => ({
      ok: false,
      message: "The server could not be reached. Try again.",
      errors: undefined,
    }));
    setSaving(false);
    setErrors(result.errors ?? {});
    if (result.ok) {
      toast("success", result.message);
      const typedSecrets = SMTP_DEF.fields
        .filter((field) => field.secret && String(values[field.name] ?? ""))
        .map((field) => field.name);
      setSaved((current) => [...new Set([...current, ...typedSecrets])]);
      setValues((current) =>
        Object.fromEntries(
          Object.entries(current).map(([name, value]) => [
            name,
            SMTP_DEF.fields.find((field) => field.name === name)?.secret ? "" : value,
          ]),
        ),
      );
      router.refresh();
    } else {
      void Swal.fire({
        icon: "error",
        title: "Not saved",
        text: result.message,
        confirmButtonColor: "#1d4a26",
      });
    }
  }

  return (
    <form className="card h-100" onSubmit={submit} noValidate>
      <div className="card-header card-header-dark d-flex align-items-center justify-content-between gap-2">
        <div className="d-flex align-items-center gap-2">
          <i className="bi bi-envelope-at" aria-hidden="true" />
          <h6 className="mb-0">{SMTP_DEF.title}</h6>
        </div>
        <div className="form-check form-switch mb-0">
          <input
            className="form-check-input"
            type="checkbox"
            role="switch"
            id={id("enable")}
            aria-label="Enable Super Admin SMTP"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
        </div>
      </div>
      <div className="card-body d-flex flex-column">
        <div className="alert alert-info small mb-3">
          When switched on, Admin registration verification OTPs, Admin login OTPs, Super Admin
          login OTPs, and platform password resets use these SMTP credentials (instead of{" "}
          <code>.env</code>).
        </div>
        <fieldset
          className={`row g-3 credential-fields ${enabled ? "" : "is-off"}`}
          disabled={!enabled}
        >
          {SMTP_DEF.fields.map((field) =>
            field.type === "switch" ? (
              <div key={field.name} className="col-12">
                <div className="form-check form-switch">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    role="switch"
                    id={id(field.name)}
                    checked={values[field.name] === true}
                    onChange={(event) =>
                      setValues((current) => ({ ...current, [field.name]: event.target.checked }))
                    }
                  />
                  <label className="form-check-label" htmlFor={id(field.name)}>
                    {field.label}
                  </label>
                </div>
                {field.help ? <div className="form-text">{field.help}</div> : null}
              </div>
            ) : (
              <div key={field.name} className={field.half ? "col-sm-6" : "col-12"}>
                <label htmlFor={id(field.name)} className="form-label small">
                  {field.label}
                  {field.required ? <span className="text-danger"> *</span> : null}
                </label>
                <input
                  id={id(field.name)}
                  type={field.type}
                  className={`form-control form-control-sm ${errors[field.name] ? "is-invalid" : ""}`}
                  placeholder={
                    field.secret && saved.includes(field.name)
                      ? "Saved — leave empty to keep"
                      : field.placeholder
                  }
                  autoComplete={field.secret ? "new-password" : "off"}
                  value={String(values[field.name] ?? "")}
                  onChange={(event) =>
                    setValues((current) => ({ ...current, [field.name]: event.target.value }))
                  }
                />
                {errors[field.name] ? (
                  <div className="invalid-feedback">{errors[field.name]}</div>
                ) : field.help ? (
                  <div className="form-text">{field.help}</div>
                ) : null}
              </div>
            ),
          )}
        </fieldset>
        <div className="mt-auto pt-3">
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
            {saving ? (
              <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
            ) : null}
            {SMTP_DEF.button}
          </button>
        </div>
      </div>
    </form>
  );
}

export function SuperTestEmailForm({ defaultEmail }: { defaultEmail: string }) {
  const [state, action, fieldsKey, pending] = useFormAction(sendSuperTestEmailAction);
  return (
    <form key={fieldsKey} action={action} className="u-stack" noValidate>
      <FormMessage state={state} />
      <div>
        <label htmlFor="super-test-to" className="form-label small">
          Recipient email address
        </label>
        <input
          id="super-test-to"
          name="to"
          type="email"
          className={`form-control form-control-sm ${state.fieldErrors?.to ? "is-invalid" : ""}`}
          defaultValue={defaultEmail}
          placeholder="admin@example.com"
          required
        />
        <FieldNote state={state} name="to" />
      </div>
      <div>
        <SubmitButton className="btn-sm" variant="outline">
          {pending ? "Sending..." : "Send test email"}
        </SubmitButton>
      </div>
    </form>
  );
}

export interface SuperTemplateEditValues {
  id: string;
  title: string;
  type: string;
  subject: string;
  content: string;
  status: string;
}

export function SuperMailTemplateEditor({
  template,
}: {
  template?: SuperTemplateEditValues | null;
}) {
  const [state, action, fieldsKey, pending] = useFormAction(saveSuperMailTemplateAction);
  const errors = state.fieldErrors ?? {};
  const presetTypes: readonly string[] = PLATFORM_MAIL_TEMPLATE_TYPES;
  const initialIsPreset = !template?.type || presetTypes.includes(template.type);

  const [title, setTitle] = useState(template?.title ?? "");
  const [typeSelect, setTypeSelect] = useState(
    template ? (initialIsPreset ? template.type : "other") : "admin_login_otp",
  );
  const [otherType, setOtherType] = useState(
    template && !initialIsPreset ? template.type : "",
  );
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [content, setContent] = useState(template?.content ?? "");
  const [status, setStatus] = useState(template?.status ?? "active");

  const effectiveType = typeSelect === "other" ? otherType.trim().toLowerCase() : typeSelect;
  const system = PLATFORM_SYSTEM_MAIL_TYPES[effectiveType];

  const sample: Record<string, string> = {
    name: "Asha",
    email: "admin@yourstore.com",
    code: "123456",
    minutes: "10",
    link: "https://example.com/admin/reset-password?token=demo",
    site_name: "Alpha Lifestyle",
    url: "https://alpha.kodetri.com",
    admin_url: "https://alpha.kodetri.com/admin/login",
  };
  const fill = (text: string) =>
    text.replace(
      /\{\{\s*([a-z_]+)\s*\}\}/gi,
      (match, key: string) => sample[key.toLowerCase()] ?? match,
    );
  const empty = !content || content.replace(/<[^>]*>/g, "").trim() === "";

  return (
    <div className="row g-4 mb-4">
      <div className="col-lg-6">
        <form action={action} noValidate>
          <FormMessage state={state} />
          {template ? <input type="hidden" name="id" value={template.id} /> : null}
          <div key={`${fieldsKey}-${template?.id ?? "new"}`} className="card">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span className="fw-semibold">
                {template ? "Edit Platform Mail Template" : "Create Platform Mail Template"}
              </span>
              {template ? (
                <Link
                  href="/super-admin/email?tab=templates"
                  className="btn btn-sm btn-outline-light"
                >
                  + New Template
                </Link>
              ) : null}
            </div>
            <div className="card-body u-stack">
              <div>
                <label htmlFor="superTplTitle" className="form-label small">
                  Title <span className="text-danger">*</span>
                </label>
                <input
                  id="superTplTitle"
                  name="title"
                  className={`form-control form-control-sm ${errors.title ? "is-invalid" : ""}`}
                  placeholder="e.g., Admin Login OTP Email"
                  maxLength={200}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
                <FieldNote state={state} name="title" />
              </div>

              <div className="row g-2">
                <div className="col-sm-8">
                  <label htmlFor="superTplType" className="form-label small">
                    Type <span className="text-danger">*</span>
                  </label>
                  <select
                    id="superTplType"
                    name="type"
                    className={`form-select form-select-sm ${errors.type ? "is-invalid" : ""}`}
                    value={typeSelect}
                    onChange={(event) => setTypeSelect(event.target.value)}
                  >
                    {PLATFORM_MAIL_TEMPLATE_TYPES.map((item) => (
                      <option key={item} value={item} className="text-capitalize">
                        {platformTemplateTypeLabel(item)}
                      </option>
                    ))}
                    <option value="other">Other</option>
                  </select>
                  <FieldNote state={state} name="type" />
                </div>
                <div className="col-sm-4">
                  <label htmlFor="superTplStatus" className="form-label small">
                    Status
                  </label>
                  <select
                    id="superTplStatus"
                    name="status"
                    className="form-select form-select-sm"
                    value={status}
                    onChange={(event) => setStatus(event.target.value)}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {typeSelect === "other" ? (
                <div>
                  <label htmlFor="superTplOtherType" className="form-label small">
                    Custom Type Name <span className="text-danger">*</span>
                  </label>
                  <input
                    id="superTplOtherType"
                    name="other_type"
                    className={`form-control form-control-sm ${errors.other_type ? "is-invalid" : ""}`}
                    placeholder="e.g., billing_receipt"
                    value={otherType}
                    onChange={(event) => setOtherType(event.target.value)}
                  />
                  <FieldNote state={state} name="other_type" />
                </div>
              ) : null}

              {system ? (
                <div className="alert alert-info small mb-0">
                  <div className="fw-semibold mb-1">{system.label}</div>
                  While active, Super Admin uses this template instead of the built-in copy.
                  Variables:
                  <ul className="mb-0 mt-1">
                    {Object.entries(system.variables).map(([key, label]) => (
                      <li key={key}>
                        <code>{`{{${key}}}`}</code> — {label}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div>
                <label htmlFor="superTplSubject" className="form-label small">
                  Subject Line <span className="text-danger">*</span>
                </label>
                <input
                  id="superTplSubject"
                  name="subject"
                  className={`form-control form-control-sm ${errors.subject ? "is-invalid" : ""}`}
                  placeholder="e.g., {{code}} is your Admin sign-in OTP"
                  maxLength={300}
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                />
                <FieldNote state={state} name="subject" />
              </div>

              <div>
                <div className="form-label small">
                  Message Body <span className="text-danger">*</span>
                </div>
                <RichText
                  key={template?.id ?? "new"}
                  name="content"
                  defaultValue={content}
                  minHeight={220}
                  ariaLabel="Platform mail body"
                  onChange={setContent}
                />
                <FieldNote state={state} name="content" />
              </div>

              <div>
                <SubmitButton className="btn-sm">
                  {pending
                    ? "Saving..."
                    : template
                      ? "Update Template"
                      : "Create Template"}
                </SubmitButton>
              </div>
            </div>
          </div>
        </form>
      </div>

      <div className="col-lg-6">
        <div className="card mail-preview h-100">
          <div className="card-header bg-white fw-semibold">
            <i className="bi bi-eye me-1" aria-hidden="true" /> Live Preview
          </div>
          <div className="card-body">
            <h6>
              <strong>
                <i className="bi bi-envelope me-1" aria-hidden="true" />{" "}
                {title || "Platform Mail Template"}
              </strong>
            </h6>
            {subject ? (
              <p className="text-body-secondary mb-2">
                <strong>Subject:</strong> {fill(subject)}
              </p>
            ) : null}
            <div className="mail-preview-body p-0 overflow-hidden">
              {empty ? (
                <p className="text-body-secondary text-center py-5 mb-0 px-3">
                  Start typing in the editor to see how OTP / platform emails look...
                </p>
              ) : (
                <div style={{ background: "#f3f6f4", padding: 16 }}>
                  <div
                    style={{
                      background: "#ffffff",
                      border: "1px solid #dce4de",
                      borderRadius: 10,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        background: "linear-gradient(135deg, #1d4a26 0%, #2f6b3a 100%)",
                        padding: "12px 18px",
                        borderBottom: "3px solid #f0c35a",
                        color: "#ffffff",
                        fontWeight: 700,
                        fontSize: 14,
                      }}
                    >
                      Platform Control
                    </div>
                    <div
                      style={{ padding: "18px 18px", fontSize: 14, lineHeight: 1.6 }}
                      dangerouslySetInnerHTML={{ __html: fill(content) }}
                    />
                    <div
                      style={{
                        padding: "10px 18px",
                        background: "#f8fbf8",
                        borderTop: "1px solid #e6ede7",
                        fontSize: 11,
                        color: "#5c6f62",
                      }}
                    >
                      Automated platform notification. Never share OTP codes with anyone.
                    </div>
                  </div>
                </div>
              )}
            </div>
            {system ? (
              <div className="small text-body-secondary mt-2">
                Placeholders previewed with sample values.
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
