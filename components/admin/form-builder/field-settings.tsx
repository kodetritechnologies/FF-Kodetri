"use client";

import { useState } from "react";
import { OPTION_TYPES, SEARCHABLE_TYPES, type FormField } from "@/lib/forms/fields";

const FALLBACK_CURRENCIES = ["INR", "USD", "EUR", "GBP"];
const toValue = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
const NO_PLACEHOLDER = [
  "hidden",
  "submit",
  "total",
  "captcha",
  "radio",
  "checkbox",
  "fileupload",
  "image",
  "color",
  "date",
  "time",
  "datetime-local",
  "month",
  "week",
];

/** "Configure {Type}" popup: the settings of one field. */
export function FieldSettings({
  field,
  hideLabels,
  currencies = FALLBACK_CURRENCIES,
  defaultCurrency = "INR",
  categoryTypes = ["tour", "product", "blog"],
  onSave,
  onClose,
}: {
  field: FormField;
  hideLabels: boolean;
  currencies?: string[];
  defaultCurrency?: string;
  categoryTypes?: string[];
  onSave: (field: FormField) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<FormField>({
    ...field,
    currency: field.currency || defaultCurrency,
    options: field.options?.map((option) => ({ ...option })),
  });
  const currencyChoices = [...new Set([defaultCurrency, ...currencies, ...(draft.currency ? [draft.currency] : [])])];
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (change: Partial<FormField>) => setDraft((current) => ({ ...current, ...change }));
  const content = draft.type === "header" || draft.type === "paragraph";
  const title = draft.type.charAt(0).toUpperCase() + draft.type.slice(1).replace("-local", "");

  function save() {
    const next: Record<string, string> = {};
    if (content && !String(draft.content ?? "").trim())
      next.content = "Content is required for header/paragraph";
    if (
      !content &&
      draft.type !== "submit" &&
      draft.type !== "captcha" &&
      draft.type !== "hidden"
    ) {
      if (!hideLabels && !draft.label.trim()) next.label = "Field Label is required";
      if (hideLabels && !NO_PLACEHOLDER.includes(draft.type) && !draft.placeholder.trim())
        next.placeholder = "Placeholder is required when Labels are hidden.";
    }
    if (draft.name && !/^[a-zA-Z][\w]*$/.test(draft.name))
      next.name = "Use letters, numbers and _ only, starting with a letter (no spaces).";
    if (
      OPTION_TYPES.includes(draft.type) &&
      !draft.options_source &&
      (draft.options ?? []).some((option) => !option.label.trim())
    )
      next.options = "Every option needs a label.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    onSave({
      ...draft,
      options: draft.options?.map((option) => ({
        ...option,
        value: option.value || toValue(option.label),
      })),
    });
  }

  const input = (
    key: keyof FormField,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
    help?: string,
  ) => (
    <div className="col-md-6">
      <label className="form-label" htmlFor={`fs-${String(key)}`}>
        {label}
      </label>
      <input
        id={`fs-${String(key)}`}
        className={`form-control ${errors[key as string] ? "is-invalid" : ""}`}
        value={String(draft[key] ?? "")}
        onChange={(event) => set({ [key]: event.target.value } as Partial<FormField>)}
        {...props}
      />
      {errors[key as string] ? (
        <div className="invalid-feedback">{errors[key as string]}</div>
      ) : help ? (
        <div className="form-text">{help}</div>
      ) : null}
    </div>
  );
  const toggle = (key: keyof FormField, label: string, help?: string) => (
    <div className="col-md-6">
      <div className="form-check form-switch mt-md-4">
        <input
          id={`fs-${String(key)}`}
          className="form-check-input"
          type="checkbox"
          role="switch"
          checked={draft[key] === true}
          onChange={(event) => set({ [key]: event.target.checked } as Partial<FormField>)}
        />
        <label className="form-check-label" htmlFor={`fs-${String(key)}`}>
          {label}
        </label>
      </div>
      {help ? <div className="form-text">{help}</div> : null}
    </div>
  );

  return (
    <div
      className="modal-backdrop-lite"
      role="dialog"
      aria-modal="true"
      aria-label={`Configure ${title}`}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <div
        className="modal-dialog modal-lg modal-dialog-scrollable w-100"
        style={{ maxWidth: 820, margin: 0 }}
      >
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title">Configure {title}</h5>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>
          <div className="modal-body">
            <div className="row g-3">
              {draft.type === "header" ? (
                <>
                  <div className="col-md-4">
                    <label className="form-label" htmlFor="fs-subtype">
                      Header Type
                    </label>
                    <select
                      id="fs-subtype"
                      className="form-select"
                      value={draft.subtype}
                      onChange={(event) => set({ subtype: event.target.value })}
                    >
                      {["h1", "h2", "h3", "h4", "h5", "h6"].map((tag) => (
                        <option key={tag} value={tag}>
                          {tag.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-8">
                    <label className="form-label" htmlFor="fs-content">
                      Header Content <span className="text-danger">*</span>
                    </label>
                    <input
                      id="fs-content"
                      className={`form-control ${errors.content ? "is-invalid" : ""}`}
                      value={draft.content ?? ""}
                      onChange={(event) => set({ content: event.target.value })}
                    />
                    {errors.content ? (
                      <div className="invalid-feedback">{errors.content}</div>
                    ) : null}
                  </div>
                </>
              ) : draft.type === "paragraph" ? (
                <div className="col-12">
                  <label className="form-label" htmlFor="fs-content">
                    Paragraph Content <span className="text-danger">*</span>
                  </label>
                  <textarea
                    id="fs-content"
                    rows={4}
                    className={`form-control ${errors.content ? "is-invalid" : ""}`}
                    value={draft.content ?? ""}
                    onChange={(event) => set({ content: event.target.value })}
                  />
                  {errors.content ? <div className="invalid-feedback">{errors.content}</div> : null}
                </div>
              ) : (
                <>
                  {draft.type !== "captcha"
                    ? input("label", "Field Label *" + (hideLabels ? " (hidden on the form)" : ""))
                    : null}
                  {draft.type !== "submit" && draft.type !== "captcha"
                    ? input(
                        "name",
                        "Field Name",
                        { placeholder: "made from the label" },
                        "Internal field name (no spaces). Leave empty to make it from the label.",
                      )
                    : null}
                  {input("field_id", "Field ID (Optional)", { placeholder: "Custom ID" })}
                  {input("field_class", "Field Class (Optional)", {
                    placeholder: "Custom CSS Class",
                  })}
                  {!NO_PLACEHOLDER.includes(draft.type)
                    ? input("placeholder", hideLabels ? "Placeholder Text *" : "Placeholder Text")
                    : null}
                  {!["hidden", "submit", "total", "captcha"].includes(draft.type)
                    ? toggle("required", "Required Field")
                    : null}
                  {SEARCHABLE_TYPES.includes(draft.type)
                    ? toggle(
                        "searchable",
                        "Searchable (by Admin)",
                        "Lets you search submissions by this field.",
                      )
                    : null}
                  {!["submit", "captcha"].includes(draft.type)
                    ? toggle("allow_export", "Allowed to Export", "Included in the CSV download.")
                    : null}
                  {draft.type === "textarea"
                    ? input("rows", "Rows", { type: "number", min: 1, max: 30 })
                    : null}
                  {draft.type === "number" ? (
                    <>
                      {input("min", "Minimum Value", { type: "number" })}
                      {input("max", "Maximum Value", { type: "number" })}
                      {input("step", "Step", { type: "number", step: "any" })}
                    </>
                  ) : null}
                  {draft.type === "fileupload" || draft.type === "image" ? (
                    <>
                      {input(
                        "accept",
                        "Accept File Types",
                        { placeholder: ".pdf, image/*" },
                        "e.g., .pdf, image/*, .docx. Leave empty for any allowed file.",
                      )}
                      {toggle("multiple", "Allow Multiple Files")}
                    </>
                  ) : null}
                  {draft.type === "hidden" ? input("value", "Value") : null}
                  {draft.type === "submit" ? input("value", "Button Text") : null}
                  {draft.type === "color"
                    ? input("value", "Default Color", { type: "color" })
                    : null}
                  {draft.type === "captcha"
                    ? input(
                        "captcha_action",
                        "reCAPTCHA Action Name",
                        { placeholder: "e.g. submit, contact, login" },
                        "Action name sent to Google for scoring (e.g. submit, contact, login)",
                      )
                    : null}
                  {draft.type === "price" || draft.type === "total" ? (
                    <div className="col-md-6">
                      <label className="form-label" htmlFor="fs-currency">
                        Currency
                      </label>
                      <select
                        id="fs-currency"
                        className="form-select"
                        value={draft.currency}
                        onChange={(event) => set({ currency: event.target.value })}
                      >
                        {currencyChoices.map((code) => (
                          <option key={code}>{code}</option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  {draft.type === "price"
                    ? input("min", "Minimum Price", { type: "number", min: 0, step: "0.01" })
                    : null}
                </>
              )}

              {OPTION_TYPES.includes(draft.type) ? (
                <div className="col-12">
                  <div className="row g-2 mb-3">
                    <div className="col-md-6">
                      <label className="form-label" htmlFor="fs-options-source">
                        Options Source
                      </label>
                      <select
                        id="fs-options-source"
                        className="form-select"
                        value={draft.options_source ? "categories" : ""}
                        onChange={(event) =>
                          set({
                            options_source: event.target.value
                              ? `categories:${categoryTypes[0] || "all"}`
                              : "",
                            enable_prices: event.target.value ? false : draft.enable_prices,
                          })
                        }
                      >
                        <option value="">Manual options</option>
                        <option value="categories">Master → Category</option>
                      </select>
                    </div>
                    {draft.options_source?.startsWith("categories") ? (
                      <div className="col-md-6">
                        <label className="form-label" htmlFor="fs-category-type">
                          Category Type
                        </label>
                        <select
                          id="fs-category-type"
                          className="form-select"
                          value={draft.options_source.split(":")[1] || "all"}
                          onChange={(event) =>
                            set({ options_source: `categories:${event.target.value}` })
                          }
                        >
                          <option value="all">All types</option>
                          {categoryTypes.map((type) => (
                            <option key={type} value={type}>
                              {type[0].toUpperCase() + type.slice(1)}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}
                  </div>
                  {draft.options_source?.startsWith("categories") ? (
                    <div className="alert alert-info small mb-0">
                      Options load automatically from <strong>Master → Category</strong>.
                    </div>
                  ) : (
                    <>
                      <div className="form-check form-switch mb-2">
                        <input
                          id="fs-prices"
                          className="form-check-input"
                          type="checkbox"
                          role="switch"
                          checked={draft.enable_prices === true}
                          onChange={(event) =>
                            set({
                              enable_prices: event.target.checked,
                              options: event.target.checked
                                ? draft.options
                                : draft.options?.map(({ label, value }) => ({ label, value })),
                            })
                          }
                        />
                        <label className="form-check-label" htmlFor="fs-prices">
                          Enable Prices for Options
                        </label>
                        <div className="form-text">Toggle to show/hide price fields for options</div>
                      </div>
                      <div className="form-label">Options</div>
                      <table className="table table-sm align-middle">
                        <thead>
                          <tr>
                            <th>
                              Label <span className="text-danger">*</span>
                            </th>
                            <th>
                              Value <span className="text-danger">*</span>
                            </th>
                            {draft.enable_prices ? (
                              <th>
                                Price{" "}
                                <select
                                  className="form-select form-select-sm d-inline-block w-auto ms-1"
                                  aria-label="Currency"
                                  value={draft.currency}
                                  onChange={(event) => set({ currency: event.target.value })}
                                >
                                  {currencyChoices.map((code) => (
                                    <option key={code}>{code}</option>
                                  ))}
                                </select>
                              </th>
                            ) : null}
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {(draft.options ?? []).map((option, index) => {
                            const update = (change: Partial<typeof option>) =>
                              set({
                                options: (draft.options ?? []).map((item, position) =>
                                  position === index ? { ...item, ...change } : item,
                                ),
                              });
                            return (
                              <tr key={index}>
                                <td>
                                  <input
                                    className="form-control form-control-sm"
                                    aria-label={`Option ${index + 1} label`}
                                    value={option.label}
                                    onChange={(event) => update({ label: event.target.value })}
                                  />
                                </td>
                                <td>
                                  <input
                                    className="form-control form-control-sm"
                                    aria-label={`Option ${index + 1} value`}
                                    placeholder={toValue(option.label)}
                                    value={option.value}
                                    onChange={(event) => update({ value: event.target.value })}
                                  />
                                </td>
                                {draft.enable_prices ? (
                                  <td>
                                    <input
                                      className="form-control form-control-sm"
                                      type="number"
                                      step="0.01"
                                      min={0}
                                      aria-label={`Option ${index + 1} price`}
                                      value={option.price ?? ""}
                                      onChange={(event) => update({ price: event.target.value })}
                                    />
                                  </td>
                                ) : null}
                                <td className="text-end">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-danger"
                                    aria-label="Remove option"
                                    disabled={(draft.options ?? []).length <= 1}
                                    onClick={() =>
                                      set({
                                        options: (draft.options ?? []).filter(
                                          (_, position) => position !== index,
                                        ),
                                      })
                                    }
                                  >
                                    <i className="bi bi-trash" aria-hidden="true" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      {errors.options ? (
                        <div className="text-danger small mb-2">{errors.options}</div>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() =>
                          set({
                            options: [
                              ...(draft.options ?? []),
                              { label: `Option ${(draft.options ?? []).length + 1}`, value: "" },
                            ],
                          })
                        }
                      >
                        <i className="bi bi-plus-lg me-1" aria-hidden="true" />
                        Add Option
                      </button>
                    </>
                  )}
                </div>
              ) : null}
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={save}>
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
