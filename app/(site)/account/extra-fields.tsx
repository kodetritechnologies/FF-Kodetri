"use client";

import type { FormState } from "@/lib/form-state";
import { extraInputName, extraOptionName, type RegisterField } from "@/lib/store/register-form-def";

/** The admin's extra register fields, as inputs of a website form (register or profile). */
export function ExtraFields({ fields, state, saved = {}, column = "" }: { fields: RegisterField[]; state: FormState; saved?: Record<string, unknown>; column?: string }) {
  if (fields.length === 0) return null;
  const typed = state.values;
  const textOf = (field: RegisterField) => {
    const name = extraInputName(field.key);
    if (typed) return typed[name] ?? "";
    const value = saved[field.key];
    return value === undefined || value === null ? "" : String(value);
  };
  const ticked = (name: string, fallback: boolean) => (typed ? typed[name] === "on" : fallback);
  const error = (field: RegisterField) => state.fieldErrors?.[extraInputName(field.key)];
  const star = (field: RegisterField) => (field.required ? <span className="text-danger"> *</span> : null);

  return (
    <>
      {fields.map((field) => {
        const name = extraInputName(field.key);
        const id = `xf-${field.key}`;
        const savedList = Array.isArray(saved[field.key]) ? (saved[field.key] as unknown[]).map(String) : [];
        let input: React.ReactNode;
        if (field.type === "agree") {
          input = (
            <div className="form-check">
              <input className="form-check-input" type="checkbox" id={id} name={name} defaultChecked={ticked(name, saved[field.key] === true)} />
              <label className="form-check-label small" htmlFor={id}>
                {field.placeholder || field.label}
                {star(field)}
              </label>
            </div>
          );
        } else if (field.type === "checkbox" || field.type === "radio") {
          input = (
            <fieldset>
              <legend className="form-label fs-6">
                {field.label}
                {star(field)}
              </legend>
              {field.options.map((option, index) => {
                const optionId = `${id}-${index}`;
                return (
                  <div className="form-check" key={option}>
                    {field.type === "checkbox" ? (
                      <input className="form-check-input" type="checkbox" id={optionId} name={extraOptionName(field.key, index)} defaultChecked={ticked(extraOptionName(field.key, index), savedList.includes(option))} />
                    ) : (
                      <input className="form-check-input" type="radio" id={optionId} name={name} value={option} defaultChecked={textOf(field) === option} />
                    )}
                    <label className="form-check-label" htmlFor={optionId}>
                      {option}
                    </label>
                  </div>
                );
              })}
            </fieldset>
          );
        } else {
          const label = (
            <label htmlFor={id} className="form-label">
              {field.label}
              {star(field)}
            </label>
          );
          const common = { id, name, defaultValue: textOf(field), placeholder: field.placeholder || undefined };
          input =
            field.type === "textarea" ? (
              <>
                {label}
                <textarea {...common} className="form-control" rows={3} maxLength={2000} />
              </>
            ) : field.type === "select" ? (
              <>
                {label}
                <select id={id} name={name} className="form-select" defaultValue={textOf(field)}>
                  <option value="">{field.placeholder || "Choose…"}</option>
                  {field.options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <>
                {label}
                <input
                  {...common}
                  className="form-control"
                  maxLength={250}
                  type={field.type === "phone" ? "tel" : field.type === "number" ? "number" : field.type === "email" ? "email" : field.type === "date" ? "date" : "text"}
                  inputMode={field.type === "phone" ? "tel" : undefined}
                  step={field.type === "number" ? "any" : undefined}
                />
              </>
            );
        }
        return (
          <div key={field.key} className={column || undefined}>
            {input}
            {error(field) ? <div className="invalid-feedback d-block">{error(field)}</div> : null}
          </div>
        );
      })}
    </>
  );
}
