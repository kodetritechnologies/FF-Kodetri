"use client";

import { useState, type ReactNode } from "react";
import {
  paymentGatewayDef,
  type PaymentGatewayId,
  type PaymentGatewayView,
} from "@/lib/payment-gateways";

export type PaymentSaveResult = {
  ok: boolean;
  message: string;
  errors?: Record<string, string>;
};

export type PaymentSaveFn = (
  id: PaymentGatewayId,
  payload: { enable: boolean; values: Record<string, string> },
) => Promise<PaymentSaveResult>;

type Flash = { kind: "success" | "danger"; text: string } | null;

function GatewayCard({
  id,
  view,
  readOnly,
  onSave,
  onFlash,
}: {
  id: PaymentGatewayId;
  view: PaymentGatewayView;
  readOnly: boolean;
  onSave: PaymentSaveFn;
  onFlash: (flash: Flash) => void;
}) {
  const def = paymentGatewayDef(id)!;
  const [enabled, setEnabled] = useState(view.enabled);
  const [savedOn, setSavedOn] = useState(view.enabled);
  const [values, setValues] = useState(view.values);
  const [saved, setSaved] = useState(view.savedSecrets);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const inputId = (key: string) => `${id}-${key}`;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await onSave(id, { enable: enabled, values }).catch(() => ({
      ok: false,
      message: "The server could not be reached. Try again.",
      errors: undefined,
    }));
    setSaving(false);
    setErrors(result.errors ?? {});
    onFlash({ kind: result.ok ? "success" : "danger", text: result.message });
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (!result.ok) return;
    setSavedOn(enabled);
    const typedSecrets = def.fields
      .filter((field) => field.secret && values[field.key])
      .map((field) => field.key);
    setSaved((current) => [...new Set([...current, ...typedSecrets])]);
    setValues((current) =>
      Object.fromEntries(
        Object.entries(current).map(([key, value]) => [
          key,
          def.fields.find((field) => field.key === key)?.secret ? "" : value,
        ]),
      ),
    );
  }

  return (
    <div className="col-md-6 mb-4">
      <form onSubmit={submit} noValidate>
        <div className="card payment-card h-100">
          <div
            className="card-header d-flex justify-content-between align-items-center"
            style={savedOn ? { backgroundColor: "#d1e7dd" } : undefined}
          >
            <div className="d-flex align-items-center gap-2 fw-medium">
              {def.icon ? (
                <i className={`bi bi-${def.icon} payment-brand-icon`} aria-hidden="true" />
              ) : null}
              {def.mark ? (
                <span
                  className="payment-mark"
                  style={{ backgroundColor: def.mark.color }}
                  aria-hidden="true"
                >
                  {def.mark.text}
                </span>
              ) : null}
              {def.name}
            </div>
            <div className="form-check form-switch mb-0">
              <input
                className="form-check-input"
                type="checkbox"
                role="switch"
                aria-label={`Enable ${def.name}`}
                checked={enabled}
                disabled={readOnly}
                onChange={(event) => setEnabled(event.target.checked)}
              />
            </div>
          </div>
          <div className="card-body">
            {def.fields.map((field) => (
              <div key={field.key} className="my-2">
                <label htmlFor={inputId(field.key)} className="form-label">
                  {field.label}
                </label>
                {field.options ? (
                  <select
                    id={inputId(field.key)}
                    className="form-select"
                    value={values[field.key]}
                    disabled={readOnly}
                    onChange={(event) =>
                      setValues((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                  >
                    {field.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={inputId(field.key)}
                    type={field.secret ? "password" : "text"}
                    autoComplete={field.secret ? "new-password" : "off"}
                    className={`form-control ${errors[field.key] ? "is-invalid" : ""}`}
                    placeholder={
                      field.secret && saved.includes(field.key)
                        ? "Saved — leave empty to keep"
                        : field.placeholder
                    }
                    value={values[field.key] ?? ""}
                    readOnly={readOnly}
                    onChange={(event) =>
                      setValues((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                  />
                )}
                {errors[field.key] ? (
                  <div className="invalid-feedback">{errors[field.key]}</div>
                ) : null}
              </div>
            ))}
            {!readOnly ? (
              <button type="submit" className="btn btn-primary mt-4" disabled={saving}>
                {saving ? "Saving..." : def.button}
              </button>
            ) : null}
          </div>
        </div>
      </form>
    </div>
  );
}

/** Shared gateway configuration grid rendered for Website Admin and Super Admin panels. */
export function PaymentGatewayGrid({
  title = "Payment Gateway",
  gateways,
  views,
  readOnly = false,
  banner,
  onSave,
}: {
  title?: string;
  gateways: PaymentGatewayId[];
  views: Record<PaymentGatewayId, PaymentGatewayView>;
  readOnly?: boolean;
  banner?: ReactNode;
  onSave: PaymentSaveFn;
}) {
  const [flash, setFlash] = useState<Flash>(null);
  return (
    <div className="mb-4">
      {flash ? (
        <div
          className={`alert alert-${flash.kind} alert-dismissible fade show mt-3`}
          role={flash.kind === "danger" ? "alert" : "status"}
        >
          {flash.text}
          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={() => setFlash(null)}
          />
        </div>
      ) : null}
      {title ? <h3 className="mb-3 card-title">{title}</h3> : null}
      {banner}
      <div className="row">
        {gateways.map((id) => (
          <GatewayCard
            key={id}
            id={id}
            view={views[id]}
            readOnly={readOnly}
            onSave={onSave}
            onFlash={setFlash}
          />
        ))}
      </div>
    </div>
  );
}
