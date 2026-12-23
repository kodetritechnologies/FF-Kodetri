"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import { toast } from "@/lib/confirm";
import {
  CREDENTIALS,
  type CredentialDef,
  type CredentialKind,
  type CredentialView,
} from "@/lib/credentials-def";
import { saveCredentialAction, sendWhatsappTestAction, testAiAction } from "../actions";

function CredentialCard({
  def,
  view,
  readOnly,
}: {
  def: CredentialDef;
  view: CredentialView;
  readOnly: boolean;
}) {
  const [enabled, setEnabled] = useState(view.enabled);
  const [values, setValues] = useState(view.values);
  const [saved, setSaved] = useState(view.savedSecrets);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [testFor, setTestFor] = useState("admin");
  const [testing, setTesting] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("Say hello in one short sentence.");
  const [aiAnswer, setAiAnswer] = useState<{ ok: boolean; text: string } | null>(null);
  const id = (name: string) => `${def.kind}-${name}`;

  async function sendTest() {
    setTesting(true);
    const result = await sendWhatsappTestAction(testTo, testFor).catch(() => ({ ok: false, message: "The server could not be reached. Try again." }));
    setTesting(false);
    if (result.ok) toast("success", result.message);
    else void Swal.fire({ icon: "error", title: "Not sent", text: result.message, confirmButtonColor: "#1c4179" });
  }

  async function testAi() {
    setTesting(true);
    setAiAnswer(null);
    const result = await testAiAction(aiPrompt).catch(() => ({ ok: false, message: "The server could not be reached. Try again." }) as Awaited<ReturnType<typeof testAiAction>>);
    setTesting(false);
    setAiAnswer(result.ok ? { ok: true, text: `${result.answer}\n\n${result.model} · ${((result.ms ?? 0) / 1000).toFixed(1)} s` } : { ok: false, text: result.message });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await saveCredentialAction(def.kind, { enable: enabled, values }).catch(() => ({
      ok: false,
      message: "The server could not be reached. Try again.",
      errors: undefined,
    }));
    setSaving(false);
    setErrors(result.errors ?? {});
    if (result.ok) {
      toast("success", result.message);
      // Secrets typed now are saved; clear the boxes and show them as saved.
      const typedSecrets = def.fields
        .filter((field) => field.secret && String(values[field.name] ?? ""))
        .map((field) => field.name);
      setSaved((current) => [...new Set([...current, ...typedSecrets])]);
      setValues((current) =>
        Object.fromEntries(
          Object.entries(current).map(([name, value]) => [
            name,
            def.fields.find((field) => field.name === name)?.secret ? "" : value,
          ]),
        ),
      );
    } else
      void Swal.fire({
        icon: "error",
        title: "Not saved",
        text: result.message,
        confirmButtonColor: "#1c4179",
      });
  }

  return (
    <div className="col-md-6">
      <form className="card h-100" onSubmit={submit} noValidate>
        <div className="card-header card-header-dark d-flex align-items-center justify-content-between gap-2">
          <h6 className="mb-0">{def.title}</h6>
          <div className="form-check form-switch mb-0">
            <input
              className="form-check-input"
              type="checkbox"
              role="switch"
              id={id("enable")}
              aria-label={`Enable ${def.title}`}
              checked={enabled}
              disabled={readOnly}
              onChange={(event) => setEnabled(event.target.checked)}
            />
          </div>
        </div>
        <div className="card-body d-flex flex-column">
          <p className="small text-body-secondary">{def.note}</p>
          <fieldset
            className={`row g-3 credential-fields ${enabled ? "" : "is-off"}`}
            disabled={readOnly || !enabled}
          >
            {def.fields.map((field) =>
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
                </div>
              ) : (
                <div key={field.name} className={field.half ? "col-sm-6" : "col-12"}>
                  <label htmlFor={id(field.name)} className="form-label small">
                    {field.label}
                    {field.required ? <span className="text-danger"> *</span> : null}
                  </label>
                  {field.type === "select" ? (
                    <select
                      id={id(field.name)}
                      className={`form-select form-select-sm ${errors[field.name] ? "is-invalid" : ""}`}
                      value={String(values[field.name] ?? "")}
                      onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                    >
                      <option value="">Select…</option>
                      {(field.options ?? []).map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : (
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
                  )}
                  {errors[field.name] ? (
                    <div className="invalid-feedback">{errors[field.name]}</div>
                  ) : field.help ? (
                    <div className="form-text">{field.help}</div>
                  ) : null}
                </div>
              ),
            )}
          </fieldset>
          {def.kind === "whatsapp" && !readOnly && view.enabled ? (
            <div className="border rounded p-2 mt-3" data-testid="whatsapp-test">
              <div className="small fw-semibold mb-1">Send test message</div>
              <div className="d-flex flex-wrap gap-2">
                <input className="form-control form-control-sm" style={{ maxWidth: 200 }} placeholder="+919876543210" aria-label="Test number" value={testTo} onChange={(event) => setTestTo(event.target.value)} />
                <select className="form-select form-select-sm" style={{ maxWidth: 170 }} aria-label="Test as" value={testFor} onChange={(event) => setTestFor(event.target.value)}>
                  <option value="admin">As admin alert</option>
                  <option value="customer">As customer update</option>
                </select>
                <button type="button" className="btn btn-outline-success btn-sm" disabled={testing || !testTo.trim()} onClick={() => void sendTest()}>
                  {testing ? <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> : <i className="bi bi-whatsapp me-1" aria-hidden="true" />}
                  Send
                </button>
              </div>
              <div className="form-text">Uses the saved settings: save first after a change.</div>
            </div>
          ) : null}
          {def.kind === "ai" && !readOnly && view.enabled ? (
            <div className="border rounded p-2 mt-3" data-testid="ai-test">
              <div className="small fw-semibold mb-1">Test the AI</div>
              <div className="d-flex flex-wrap gap-2">
                <input className="form-control form-control-sm flex-grow-1" style={{ minWidth: 200 }} aria-label="Test prompt" value={aiPrompt} maxLength={1000} onChange={(event) => setAiPrompt(event.target.value)} />
                <button type="button" className="btn btn-outline-primary btn-sm" disabled={testing} onClick={() => void testAi()}>
                  {testing ? <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> : <i className="bi bi-chat-dots me-1" aria-hidden="true" />}
                  Test
                </button>
              </div>
              {aiAnswer ? (
                <div className={`small mt-2 p-2 rounded ${aiAnswer.ok ? "bg-success-subtle" : "bg-danger-subtle text-danger"}`} style={{ whiteSpace: "pre-wrap" }} data-testid="ai-test-answer">
                  {aiAnswer.text}
                </div>
              ) : null}
              <div className="form-text">Uses the saved settings: save first after a change.</div>
            </div>
          ) : null}
          {!readOnly ? (
            <div className="mt-auto pt-3">
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? (
                  <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                ) : null}
                {def.button}
              </button>
            </div>
          ) : null}
        </div>
      </form>
    </div>
  );
}

export function CredentialsForms({
  views,
  readOnly,
}: {
  views: Record<CredentialKind, CredentialView>;
  readOnly: boolean;
}) {
  return (
    <>
      <h3 className="mb-3">Credentials Setting</h3>
      <div className="row g-4">
        {CREDENTIALS.map((def) => (
          <CredentialCard key={def.kind} def={def} view={views[def.kind]} readOnly={readOnly} />
        ))}
      </div>
    </>
  );
}
