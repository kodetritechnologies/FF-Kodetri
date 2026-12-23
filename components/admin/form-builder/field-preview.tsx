"use client";

import Link from "next/link";
import type { FormField } from "@/lib/forms/fields";

const FALLBACK_SYMBOLS: Record<string, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };
export const currencySymbol = (
  code = "INR",
  symbols: Record<string, string> = FALLBACK_SYMBOLS,
) => symbols[code] ?? FALLBACK_SYMBOLS[code] ?? `${code} `;

/** How a field looks on the builder canvas: the real control, disabled. */
export function FieldPreview({
  field,
  hideLabels,
  recaptchaReady,
  defaultCurrency = "INR",
  currencySymbols = FALLBACK_SYMBOLS,
}: {
  field: FormField;
  hideLabels: boolean;
  recaptchaReady: boolean;
  defaultCurrency?: string;
  currencySymbols?: Record<string, string>;
}) {
  if (field.type === "header") {
    const Tag = (field.subtype ?? "h3") as "h1";
    return <Tag className="mb-0">{field.content}</Tag>;
  }
  if (field.type === "paragraph")
    return <p className="mb-0" dangerouslySetInnerHTML={{ __html: field.content ?? "" }} />;
  if (field.type === "submit")
    return (
      <button type="button" className="btn btn-primary" disabled>
        {field.value || "Submit"}
      </button>
    );
  if (field.type === "captcha") {
    return (
      <div className="fb-captcha">
        <i className="bi bi-shield-check me-2" aria-hidden="true" />
        <strong>Google reCAPTCHA v3</strong>{" "}
        {recaptchaReady ? (
          <span className="badge bg-success">Keys Configured</span>
        ) : (
          <Link
            href="/admin/setting/credentials"
            className="badge bg-warning text-dark text-decoration-none"
          >
            Keys Not Set — Manage in Credentials Settings
          </Link>
        )}
        <div className="small text-body-secondary mt-1">
          Invisible captcha — Action: <code>{field.captcha_action || "submit"}</code>
        </div>
      </div>
    );
  }

  const label = (
    <div className="d-flex flex-wrap align-items-center gap-1 mb-1">
      {!hideLabels ? (
        <span className="form-label mb-0">
          {field.label}
          {field.required ? <span className="text-danger"> *</span> : null}
        </span>
      ) : (
        <span className="badge bg-secondary">Label Hidden</span>
      )}
      {field.searchable ? (
        <span className="badge bg-info text-dark">
          <i className="bi bi-search me-1" aria-hidden="true" />
          Searchable
        </span>
      ) : null}
      {!field.allow_export ? (
        <span className="badge bg-light text-dark border">No Export</span>
      ) : null}
      {field.options_source?.startsWith("categories") ? (
        <span className="badge bg-primary-subtle text-primary-emphasis border">
          Master → Category ({field.options_source.split(":")[1] || "all"})
        </span>
      ) : null}
      {field.type === "hidden" ? (
        <span className="badge bg-light text-dark border">Hidden: {field.value || "(empty)"}</span>
      ) : null}
    </div>
  );

  let control: React.ReactNode;
  const options = field.options ?? [];
  const activeCurrency = field.currency || defaultCurrency;
  const priced = (option: { label: string; price?: string }) =>
    field.enable_prices && option.price
      ? `${option.label} (${currencySymbol(activeCurrency, currencySymbols)}${option.price})`
      : option.label;
  switch (field.type) {
    case "textarea":
      control = (
        <textarea
          className="form-control"
          rows={field.rows ?? 3}
          placeholder={field.placeholder}
          disabled
        />
      );
      break;
    case "select":
      control = (
        <select className="form-select" disabled>
          <option>{field.placeholder || "Select an option"}</option>
          {options.map((option) => (
            <option key={option.value}>{priced(option)}</option>
          ))}
        </select>
      );
      break;
    case "radio":
    case "checkbox":
      control = (
        <div>
          {options.map((option) => (
            <div key={option.value} className="form-check">
              <input className="form-check-input" type={field.type} disabled />
              <span className="form-check-label">{priced(option)}</span>
            </div>
          ))}
        </div>
      );
      break;
    case "autocomplete":
      control = (
        <input
          className="form-control"
          placeholder={field.placeholder || "Start typing..."}
          disabled
        />
      );
      break;
    case "fileupload":
    case "image":
      control = <input type="file" className="form-control" disabled />;
      break;
    case "color":
      control = (
        <input
          type="color"
          className="form-control form-control-color"
          value={field.value}
          disabled
          readOnly
        />
      );
      break;
    case "hidden":
      control = null;
      break;
    case "price":
      control = (
        <div className="input-group">
          <span className="input-group-text">{currencySymbol(activeCurrency, currencySymbols)}</span>
          <input className="form-control" placeholder={field.placeholder} disabled />
        </div>
      );
      break;
    case "total":
      control = (
        <div className="alert alert-info mb-0 py-2">
          <strong>Total: {currencySymbol(activeCurrency, currencySymbols)}0.00</strong>
        </div>
      );
      break;
    default:
      control = (
        <input
          type={field.type}
          className="form-control"
          placeholder={field.placeholder}
          disabled
        />
      );
  }
  return (
    <div>
      {label}
      {control}
    </div>
  );
}
