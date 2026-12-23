"use client";

import Link from "next/link";
import { FieldNote, FormMessage, SubmitButton, keptChecked, keptValue, useFormAction } from "@/components/admin/form";
import { FormCard, TypeSelect } from "@/components/admin/master-ui";
import { STATUS_COLORS } from "@/lib/master/status-colors";
import { saveStatusAction } from "./actions";

export interface StatusRecord {
  id: string;
  name: string;
  type: string;
  color: string;
  shortDescr: string;
  isDefault: boolean;
  isSystem: boolean;
}

export function StatusForm({ record, types }: { record: StatusRecord | null; types: string[] }) {
  const [state, action, fieldsKey] = useFormAction(saveStatusAction);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {record ? <input type="hidden" name="id" value={record.id} /> : null}
      <FormCard
        title={record ? "Edit Status" : "Create Status"}
        footer={
          <>
            <SubmitButton>{record ? "Update" : "Create"}</SubmitButton>
            <Link href="/admin/master/status" className="btn btn-secondary text-white">
              Cancel
            </Link>
          </>
        }
      >
        <div key={fieldsKey} className="u-stack">
          <div>
            <label htmlFor="name" className="form-label">
              Status Name <span className="text-danger">*</span>
            </label>
            <input id="name" name="name" className={`form-control ${errors.name ? "is-invalid" : ""}`} placeholder="e.g., In Progress" maxLength={50} defaultValue={keptValue(state, "name", record?.name ?? "")} />
            <FieldNote state={state} name="name" />
          </div>
          {record?.isSystem ? (
            <div>
              <label className="form-label">Type</label>
              <input className="form-control" value={record.type} disabled />
              <input type="hidden" name="type" value={record.type} />
              <div className="form-text">Built-in statuses stay in their type.</div>
            </div>
          ) : (
            <TypeSelect
              types={types.map((type) => ({ value: type, label: type }))}
              value={keptValue(state, "type", record?.type ?? "")}
              placeholder="Select type"
              otherLabel="other"
              otherBoxLabel="Please specify type"
              otherPlaceholder="Please specify type"
              error={errors.type}
            />
          )}
          <div>
            <label htmlFor="color" className="form-label">
              Select Color <span className="text-danger">*</span>
            </label>
            <select id="color" name="color" className={`form-select ${errors.color ? "is-invalid" : ""}`} defaultValue={keptValue(state, "color", record?.color && (STATUS_COLORS as readonly string[]).includes(record.color) ? record.color : "")}>
              <option value="">-- Select Color --</option>
              {STATUS_COLORS.map((color) => (
                <option key={color} value={color}>
                  {color[0].toUpperCase() + color.slice(1)}
                </option>
              ))}
            </select>
            <FieldNote state={state} name="color" />
          </div>
          <div>
            <label htmlFor="short_descr" className="form-label">
              Short Description
            </label>
            <input id="short_descr" name="short_descr" className="form-control" placeholder="Short description" maxLength={200} defaultValue={keptValue(state, "short_descr", record?.shortDescr ?? "")} />
            <FieldNote state={state} name="short_descr" />
          </div>
          <div className="form-check">
            <input type="checkbox" className="form-check-input" id="is_default" name="is_default" defaultChecked={keptChecked(state, "is_default", record?.isDefault ?? false)} />
            <label className="form-check-label" htmlFor="is_default">
              Set as Default
            </label>
          </div>
        </div>
      </FormCard>
    </form>
  );
}
