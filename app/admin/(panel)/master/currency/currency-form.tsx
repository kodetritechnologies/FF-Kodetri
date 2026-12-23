"use client";

import Link from "next/link";
import { FieldNote, FormMessage, SubmitButton, keptChecked, keptValue, useFormAction } from "@/components/admin/form";
import { FormCard } from "@/components/admin/master-ui";
import { saveCurrencyAction } from "./actions";

export interface CurrencyRecord {
  id: string;
  name: string;
  code: string;
  symbol: string;
  icon: string;
  isDefault: boolean;
}

export function CurrencyForm({ record }: { record: CurrencyRecord | null }) {
  const [state, action, fieldsKey] = useFormAction(saveCurrencyAction);
  const errors = state.fieldErrors ?? {};
  const field = (name: keyof CurrencyRecord, label: string, placeholder: string, required: boolean, maxLength: number) => (
    <div>
      <label htmlFor={name} className="form-label">
        {label} {required ? <span className="text-danger">*</span> : null}
      </label>
      <input id={name} name={name} className={`form-control ${errors[name] ? "is-invalid" : ""}`} placeholder={placeholder} maxLength={maxLength} defaultValue={keptValue(state, name, String(record?.[name] ?? ""))} />
      <FieldNote state={state} name={name} />
    </div>
  );
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {record ? <input type="hidden" name="id" value={record.id} /> : null}
      <FormCard
        title={record ? "Edit Currency" : "Create Currency"}
        footer={
          <>
            <SubmitButton>{record ? "Update" : "Submit"}</SubmitButton>
            <Link href="/admin/master/currency" className="btn btn-secondary text-white">
              {record ? "Cancel" : "Reset"}
            </Link>
          </>
        }
      >
        <div key={fieldsKey} className="u-stack">
          {field("name", "Currency Name", "e.g., Indian Rupee", true, 150)}
          {field("code", "Currency Code", "e.g., INR", true, 3)}
          {field("symbol", "Symbol", "e.g., ₹", true, 10)}
          {field("icon", "Icon", "bi-currency-rupee", false, 50)}
          <div>
            <div className="form-check">
              <input type="checkbox" className="form-check-input" id="is_default" name="is_default" defaultChecked={keptChecked(state, "is_default", record?.isDefault ?? false)} />
              <label className="form-check-label" htmlFor="is_default">
                Set as Default Currency
              </label>
            </div>
            <FieldNote state={state} name="is_default" />
          </div>
        </div>
      </FormCard>
    </form>
  );
}
