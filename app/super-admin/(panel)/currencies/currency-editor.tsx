"use client";

import Link from "next/link";
import { superSaveCurrencyAction } from "@/app/super-admin/(panel)/masters-actions";
import {
  FieldNote,
  FormMessage,
  SubmitButton,
  keptChecked,
  keptValue,
  useFormAction,
} from "@/components/admin/form";

export interface EditableCurrency {
  id: string;
  name: string;
  code: string;
  symbol: string;
  icon: string;
  isDefault: boolean;
}

export function PlatformCurrencyEditorCard({ editing }: { editing: EditableCurrency | null }) {
  const [state, action, fieldsKey] = useFormAction(superSaveCurrencyAction);
  const errors = state.fieldErrors ?? {};

  const field = (
    name: keyof EditableCurrency,
    label: string,
    placeholder: string,
    required: boolean,
    maxLength: number,
  ) => (
    <div>
      <label htmlFor={`cur-${name}`} className="form-label">
        {label} {required ? <span className="text-danger">*</span> : null}
      </label>
      <input
        id={`cur-${name}`}
        name={name}
        className={`form-control ${errors[name] ? "is-invalid" : ""}`}
        placeholder={placeholder}
        maxLength={maxLength}
        defaultValue={keptValue(state, name, String(editing?.[name] ?? ""))}
      />
      <FieldNote state={state} name={name} />
    </div>
  );

  return (
    <div className="card">
      <div className="card-header d-flex justify-content-between align-items-center">
        <span className="fw-semibold">
          {editing ? `Edit Currency: ${editing.code}` : "Add Currency"}
        </span>
        {editing ? (
          <Link href="/super-admin/currencies" className="btn btn-outline-secondary btn-sm">
            Cancel Edit
          </Link>
        ) : null}
      </div>
      <div className="card-body">
        <form action={action} noValidate>
          <FormMessage state={state} />
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <div key={`${editing?.id ?? "new"}:${fieldsKey}`} className="u-stack">
            {field("name", "Currency Name", "e.g., Indian Rupee", true, 150)}
            {field("code", "Currency Code", "e.g., INR", true, 3)}
            {field("symbol", "Symbol", "e.g., ₹", true, 10)}
            {field("icon", "Icon", "e.g., bi-currency-rupee", false, 50)}
            <div>
              <div className="form-check">
                <input
                  type="checkbox"
                  className="form-check-input"
                  id="cur-default"
                  name="is_default"
                  defaultChecked={keptChecked(state, "is_default", editing?.isDefault ?? false)}
                />
                <label className="form-check-label" htmlFor="cur-default">
                  Set as Default Currency
                </label>
              </div>
              <FieldNote state={state} name="is_default" />
            </div>
          </div>

          <div className="mt-3 d-flex gap-2">
            <SubmitButton>{editing ? "Update Currency" : "Save Currency"}</SubmitButton>
            {editing ? (
              <Link href="/super-admin/currencies" className="btn btn-outline-secondary">
                Cancel
              </Link>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
