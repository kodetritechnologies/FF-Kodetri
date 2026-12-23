"use client";

import { useEffect, useRef, useState } from "react";
import { fieldKey, type FormField, type FormRow } from "@/lib/forms/fields";

const FALLBACK_SYMBOLS: Record<string, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };
const symbol = (code: string, symbols: Record<string, string> = FALLBACK_SYMBOLS) =>
  symbols[code] ?? FALLBACK_SYMBOLS[code] ?? `${code} `;

interface SelectOption {
  label: string;
  value: string;
  price?: string;
}

function FormSelect({
  id,
  name,
  placeholder,
  ariaLabel,
  invalid,
  options,
  enablePrices,
  currencySymbol,
  onValueChange,
}: {
  id: string;
  name: string;
  placeholder: string;
  ariaLabel?: string;
  invalid: string;
  options: SelectOption[];
  enablePrices?: boolean;
  currencySymbol: string;
  onValueChange: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(event: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const formatOption = (opt: SelectOption) =>
    enablePrices && opt.price ? `${opt.label} (${currencySymbol}${opt.price})` : opt.label;
  const activeOption = options.find((opt) => opt.value === value);
  const currentText = activeOption ? formatOption(activeOption) : placeholder;

  function choose(nextValue: string) {
    setValue(nextValue);
    setOpen(false);
    if (selectRef.current) selectRef.current.value = nextValue;
    window.setTimeout(onValueChange, 0);
  }

  return (
    <div
      ref={boxRef}
      className={`sa-select-wrap nice-select wide form-select ${invalid} ${open ? "open" : ""} ${!value ? "is-placeholder" : ""}`}
    >
      <select
        ref={selectRef}
        name={name}
        value={value}
        onChange={(e) => choose(e.target.value)}
        aria-hidden="true"
        tabIndex={-1}
        className="visually-hidden"
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => (
          <option
            key={opt.value}
            value={opt.value}
            data-price={enablePrices ? opt.price : undefined}
          >
            {formatOption(opt)}
          </option>
        ))}
      </select>
      <button
        id={id}
        type="button"
        className="nice-select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="current">{currentText}</span>
      </button>
      <ul className="list" role="listbox" aria-labelledby={id}>
        {options.length === 0 ? (
          <li role="option" aria-selected={false} aria-disabled="true" className="option disabled">
            No options available
          </li>
        ) : (
          options.map((opt) => {
            const selected = value === opt.value;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={selected}
                tabIndex={0}
                className={`option ${selected ? "selected focus" : ""}`}
                onClick={() => choose(opt.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    choose(opt.value);
                  }
                }}
              >
                {formatOption(opt)}
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

export interface PublicForm {
  slug: string;
  wrapperId: string;
  wrapperClass: string;
  hideLabels: boolean;
  rows: FormRow[];
  /** reCAPTCHA keys are set and the form has a Captcha field. */
  captcha: boolean;
  captchaAction: string;
  defaultCurrency?: string;
  currencySymbols?: Record<string, string>;
  submitClass?: string;
}

/** A Form Builder form on the website. Sends with fetch and shows errors next to the fields. */
export function BuiltForm({ form }: { form: PublicForm }) {
  const element = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [done, setDone] = useState("");
  const [sending, setSending] = useState(false);
  const [total, setTotal] = useState(0);
  const [resetCount, setResetCount] = useState(0);
  const prefix = form.wrapperId || form.slug;
  const defaultCurrency = form.defaultCurrency || "INR";
  const symbols = form.currencySymbols ?? FALLBACK_SYMBOLS;
  const themedContact = /\bcontact-form\b/.test(form.wrapperClass);
  const submitClass = form.submitClass || (themedContact ? "th-btn style3" : "btn btn-primary");

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(""), 1000);
    return () => window.clearTimeout(timer);
  }, [done]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 1000);
    return () => window.clearTimeout(timer);
  }, [message]);

  function recalc() {
    const root = element.current;
    if (!root) return;
    let sum = 0;
    root
      .querySelectorAll<HTMLInputElement>("input.calculation-input")
      .forEach((input) => (sum += Number(input.value) || 0));
    root
      .querySelectorAll<HTMLInputElement>("input[data-price]:checked")
      .forEach((input) => (sum += Number(input.dataset.price) || 0));
    root
      .querySelectorAll<HTMLSelectElement>("select")
      .forEach((select) => (sum += Number(select.selectedOptions[0]?.dataset.price) || 0));
    setTotal(sum);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const root = event.currentTarget;
    setSending(true);
    setMessage("");
    setDone("");
    const data = new FormData(root);
    const missingSelects: Record<string, string> = {};
    for (const row of form.rows) {
      for (const col of row.columns) {
        for (const field of col.fields) {
          if (field.type === "select" && field.required) {
            const key = fieldKey(field);
            if (!String(data.get(key) ?? "").trim()) {
              missingSelects[key] = `Please select ${field.label || "an option"}.`;
            }
          }
        }
      }
    }
    if (Object.keys(missingSelects).length > 0) {
      setErrors(missingSelects);
      setSending(false);
      return;
    }
    if (form.captcha) {
      // Set by /site/recaptcha.js while reCAPTCHA is switched on.
      const getToken = (window as Window & { siteRecaptchaToken?: () => Promise<string> })
        .siteRecaptchaToken;
      data.set("g-recaptcha-response", getToken ? await getToken() : "");
    }
    try {
      const response = await fetch(`/api/forms/${encodeURIComponent(form.slug)}`, {
        method: "POST",
        body: data,
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.ok) {
        root.reset();
        setResetCount((c) => c + 1);
        setTotal(0);
        setErrors({});
        setDone(result.data?.message || "Form submitted successfully!");
        return;
      }
      const details = result?.error?.details;
      setErrors(
        details && typeof details === "object" && !("retryAfterSeconds" in details)
          ? (details as Record<string, string>)
          : {},
      );
      setMessage(result?.error?.message || "The form could not be sent. Please try again.");
    } catch {
      setMessage("The form could not be sent. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  const renderField = (field: FormField) => {
    const key = fieldKey(field);
    const id = field.field_id || `${prefix}-${field.id}`;
    const error = errors[key];
    const invalid = error ? "is-invalid" : "";
    const label =
      !form.hideLabels &&
      !["header", "paragraph", "submit", "hidden", "captcha", "total"].includes(field.type) ? (
        <label
          htmlFor={["radio", "checkbox"].includes(field.type) ? undefined : id}
          className="form-label"
        >
          {field.label}
          {field.required ? <span className="text-danger"> *</span> : null}
        </label>
      ) : null;
    const note = error ? <div className="invalid-feedback d-block">{error}</div> : null;
    const common = {
      id,
      name: key,
      required: field.required,
      "aria-invalid": error ? true : undefined,
      "aria-label": form.hideLabels ? field.label : undefined,
    };
    const options = field.options ?? [];
    const activeCurrency = field.currency || defaultCurrency;
    const priced = (option: { label: string; price?: string }) =>
      field.enable_prices && option.price
        ? `${option.label} (${symbol(activeCurrency, symbols)}${option.price})`
        : option.label;
    let control: React.ReactNode;
    switch (field.type) {
      case "header": {
        const Tag = (field.subtype ?? "h3") as "h3";
        return <Tag className={`form-header ${field.field_class}`}>{field.content}</Tag>;
      }
      case "paragraph":
        return (
          <p
            className={`form-paragraph ${field.field_class}`}
            dangerouslySetInnerHTML={{ __html: field.content ?? "" }}
          />
        );
      case "hidden":
        return <input type="hidden" name={key} value={field.value ?? ""} />;
      case "captcha":
        return null;
      case "submit":
        return (
          <div className={`mb-3 ${field.field_class}`}>
            <button
              type="submit"
              id={field.field_id || undefined}
              className={submitClass}
              disabled={sending}
            >
              {sending ? (
                <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
              ) : null}
              {field.value || "Submit"}
            </button>
          </div>
        );
      case "textarea":
        control = (
          <textarea
            {...common}
            className={`form-control ${invalid}`}
            rows={field.rows ?? 3}
            placeholder={field.placeholder}
          />
        );
        break;
      case "select":
        control = (
          <FormSelect
            key={`${field.id}-${resetCount}`}
            id={id}
            name={key}
            placeholder={field.placeholder || "Select an option"}
            ariaLabel={form.hideLabels ? field.label : undefined}
            invalid={invalid}
            options={options}
            enablePrices={field.enable_prices}
            currencySymbol={symbol(activeCurrency, symbols)}
            onValueChange={recalc}
          />
        );
        break;
      case "radio":
      case "checkbox":
        control = (
          <div role={field.type === "radio" ? "radiogroup" : "group"} aria-label={field.label}>
            {options.map((option, index) => (
              <div key={option.value} className="form-check">
                <input
                  className={`form-check-input ${invalid}`}
                  type={field.type}
                  id={`${id}-${index}`}
                  name={key}
                  value={option.value}
                  required={field.type === "radio" && field.required}
                  data-price={field.enable_prices ? option.price : undefined}
                  onChange={recalc}
                />
                <label className="form-check-label" htmlFor={`${id}-${index}`}>
                  {priced(option)}
                </label>
              </div>
            ))}
          </div>
        );
        break;
      case "autocomplete":
        control = (
          <>
            <input
              {...common}
              list={`${id}-list`}
              className={`form-control ${invalid}`}
              placeholder={field.placeholder}
              autoComplete="off"
            />
            <datalist id={`${id}-list`}>
              {options.map((option) => (
                <option key={option.value} value={option.label} />
              ))}
            </datalist>
          </>
        );
        break;
      case "fileupload":
      case "image":
        control = (
          <input
            {...common}
            type="file"
            className={`form-control ${invalid}`}
            accept={field.accept || undefined}
            multiple={field.multiple}
          />
        );
        break;
      case "color":
        control = (
          <input
            {...common}
            type="color"
            className="form-control form-control-color"
            defaultValue={field.value || "#000000"}
          />
        );
        break;
      case "price":
        control = (
          <div className="input-group has-validation">
            <span className="input-group-text">{symbol(activeCurrency, symbols)}</span>
            <input
              {...common}
              type="number"
              step="0.01"
              min={field.min || 0}
              className={`form-control calculation-input ${invalid}`}
              placeholder={field.placeholder}
              onInput={recalc}
            />
          </div>
        );
        break;
      case "total":
        return (
          <div className={`alert alert-info ${field.field_class}`}>
            <strong>
              {field.label || "Total"}: {symbol(activeCurrency, symbols)}
              {total.toFixed(2)}
            </strong>
          </div>
        );
      default:
        control = (
          <input
            {...common}
            type={field.type}
            className={`form-control ${invalid}`}
            placeholder={field.placeholder}
            min={field.min || undefined}
            max={field.max || undefined}
            step={field.step || undefined}
            autoComplete={
              field.type === "email" ? "email" : field.type === "tel" ? "tel" : undefined
            }
          />
        );
    }
    return (
      <div className={`mb-3 ${field.field_class}`}>
        {label}
        {control}
        {note}
      </div>
    );
  };

  return (
    <form
      ref={element}
      id={prefix}
      className={`dynamic-form ${form.wrapperClass} ${form.hideLabels ? "global-hide-labels" : ""}`}
      onSubmit={submit}
      noValidate={false}
      encType="multipart/form-data"
    >
      {done ? (
        <div className="alert alert-success mb-3" role="status">
          <i className="bi bi-check-circle me-2" aria-hidden="true" />
          {done}
        </div>
      ) : null}
      {message ? (
        <div className="alert alert-danger mb-3" role="alert">
          {message}
        </div>
      ) : null}
      {/* People never see this box; bots that fill every field give themselves away. */}
      <div
        aria-hidden="true"
        style={{ position: "absolute", left: "-9999px", width: 1, height: 1, overflow: "hidden" }}
      >
        <label>
          Leave this empty
          <input type="text" name="_website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {form.rows.map((row) => (
        <div key={row.id} className="row">
          {row.columns.map((column) => (
            <div key={column.id} className={`col-md-${column.width}`}>
              {column.fields.map((field) => (
                <div key={field.id}>{renderField(field)}</div>
              ))}
            </div>
          ))}
        </div>
      ))}
      {form.rows.every((row) =>
        row.columns.every((column) => column.fields.every((field) => field.type !== "submit")),
      ) ? (
        <button type="submit" className={submitClass} disabled={sending}>
          {sending ? (
            <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
          ) : null}
          Submit
        </button>
      ) : null}
    </form>
  );
}
