"use client";

import Link from "next/link";
import { FieldNote, FormMessage, SubmitButton, keptChecked, keptValue, useFormAction } from "@/components/admin/form";
import { FormCard, TypeSelect } from "@/components/admin/master-ui";
import { saveUnitAction } from "./actions";

export interface UnitRecord {
  id: string;
  name: string;
  symbol: string;
  type: string;
  conversionFactor: number;
  isDefault: boolean;
}

export function UnitForm({ record, types }: { record: UnitRecord | null; types: string[] }) {
  const [state, action, fieldsKey] = useFormAction(saveUnitAction);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {record ? <input type="hidden" name="id" value={record.id} /> : null}
      <FormCard
        title={record ? "Edit Unit" : "Create Unit"}
        footer={
          <>
            <SubmitButton>{record ? "Update" : "Submit"}</SubmitButton>
            <Link href="/admin/master/unit" className="btn btn-secondary text-white">
              Cancel
            </Link>
          </>
        }
      >
        <div key={fieldsKey} className="u-stack">
          <div>
            <label htmlFor="name" className="form-label">
              Unit Name <span className="text-danger">*</span>
            </label>
            <input id="name" name="name" className={`form-control ${errors.name ? "is-invalid" : ""}`} placeholder="e.g., Kilogram" maxLength={50} defaultValue={keptValue(state, "name", record?.name ?? "")} />
            <FieldNote state={state} name="name" />
          </div>
          <div>
            <label htmlFor="symbol" className="form-label">
              Symbol <span className="text-danger">*</span>
            </label>
            <input id="symbol" name="symbol" className={`form-control ${errors.symbol ? "is-invalid" : ""}`} placeholder="e.g., kg" maxLength={10} defaultValue={keptValue(state, "symbol", record?.symbol ?? "")} />
            <FieldNote state={state} name="symbol" />
          </div>
          <TypeSelect
            label="Select Type"
            types={types.map((type) => ({ value: type, label: type[0].toUpperCase() + type.slice(1) }))}
            value={keptValue(state, "type", record?.type ?? "")}
            otherLabel="Other (Specify)"
            otherPlaceholder="e.g., Weight"
            error={errors.type}
          />
          <div>
            <label htmlFor="conversion_factor" className="form-label">
              Conversion Factor
            </label>
            <input id="conversion_factor" name="conversion_factor" type="number" step="any" min="0" className={`form-control ${errors.conversion_factor ? "is-invalid" : ""}`} placeholder="1.0" defaultValue={keptValue(state, "conversion_factor", record ? String(record.conversionFactor) : "")} />
            <FieldNote state={state} name="conversion_factor" hint="Factor to convert to base unit (1 for base unit)" />
          </div>
          <div className="form-check">
            <input type="checkbox" className="form-check-input" id="is_default" name="is_default" defaultChecked={keptChecked(state, "is_default", record?.isDefault ?? false)} />
            <label className="form-check-label" htmlFor="is_default">
              Set as Default Unit
            </label>
          </div>
        </div>
      </FormCard>
    </form>
  );
}
