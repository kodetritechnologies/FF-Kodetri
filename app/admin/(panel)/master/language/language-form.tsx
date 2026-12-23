"use client";

import Link from "next/link";
import { FieldNote, FormMessage, SubmitButton, keptValue, useFormAction } from "@/components/admin/form";
import { FormCard } from "@/components/admin/master-ui";
import { saveLanguageAction } from "./actions";

export function LanguageForm({ record }: { record: { id: string; name: string; code: string; direction: string } | null }) {
  const [state, action, fieldsKey] = useFormAction(saveLanguageAction);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {record ? <input type="hidden" name="id" value={record.id} /> : null}
      <FormCard
        title={record ? "Edit Language" : "Create Language"}
        footer={
          <>
            <SubmitButton>{record ? "Update" : "Submit"}</SubmitButton>
            {record ? (
              <Link href="/admin/master/language" className="btn btn-secondary text-white">
                Cancel
              </Link>
            ) : (
              <button type="reset" className="btn btn-secondary text-white">
                Cancel
              </button>
            )}
          </>
        }
      >
        <div key={fieldsKey} className="u-stack">
          <div>
            <label htmlFor="name" className="form-label">
              Language Name <span className="text-danger">*</span>
            </label>
            <input id="name" name="name" className={`form-control ${errors.name ? "is-invalid" : ""}`} placeholder="e.g., English" maxLength={100} defaultValue={keptValue(state, "name", record?.name ?? "")} />
            <FieldNote state={state} name="name" />
          </div>
          <div>
            <label htmlFor="code" className="form-label">
              Language Code <span className="text-danger">*</span>
            </label>
            <input id="code" name="code" className={`form-control ${errors.code ? "is-invalid" : ""}`} placeholder="e.g., en" maxLength={7} defaultValue={keptValue(state, "code", record?.code ?? "")} />
            <FieldNote state={state} name="code" hint="Format: xx (e.g., en) or xx-XX (e.g., en-US)" />
          </div>
          <div>
            <label htmlFor="direction" className="form-label">
              Direction <span className="text-danger">*</span>
            </label>
            <select id="direction" name="direction" className={`form-select ${errors.direction ? "is-invalid" : ""}`} defaultValue={keptValue(state, "direction", record?.direction ?? "")}>
              <option value="">-- Select Direction --</option>
              <option value="ltr">LTR (Left-to-Right)</option>
              <option value="rtl">RTL (Right-to-Left)</option>
            </select>
            <FieldNote state={state} name="direction" />
          </div>
        </div>
      </FormCard>
    </form>
  );
}
