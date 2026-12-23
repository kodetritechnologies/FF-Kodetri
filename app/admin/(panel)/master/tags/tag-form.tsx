"use client";

import Link from "next/link";
import { FieldNote, FormMessage, SubmitButton, keptValue, useFormAction } from "@/components/admin/form";
import { FormCard, TypeSelect } from "@/components/admin/master-ui";
import { saveTagsAction } from "./actions";

export function TagForm({ record, types }: { record: { id: string; name: string; type: string } | null; types: string[] }) {
  const [state, action, fieldsKey] = useFormAction(saveTagsAction);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {record ? <input type="hidden" name="id" value={record.id} /> : null}
      <FormCard
        title={record ? "Edit Tag" : "Create Tags"}
        footer={
          <>
            <SubmitButton>{record ? "Update" : "Create"}</SubmitButton>
            <Link href="/admin/master/tags" className="btn btn-light border">
              Cancel
            </Link>
          </>
        }
      >
        <div key={fieldsKey}>
          <label htmlFor="name" className="form-label">
            Tag Name{record ? "" : "(s)"} <span className="text-danger">*</span>
          </label>
          {record ? (
            <input id="name" name="name" className={`form-control ${errors.name ? "is-invalid" : ""}`} placeholder="Enter tag name" maxLength={100} defaultValue={keptValue(state, "name", record.name)} />
          ) : (
            <textarea id="name" name="name" rows={4} className={`form-control ${errors.name ? "is-invalid" : ""}`} placeholder="One per line" defaultValue={keptValue(state, "name", "")} />
          )}
          <FieldNote state={state} name="name" />
        </div>
        <TypeSelect
          key={`type-${fieldsKey}`}
          types={types.map((type) => ({ value: type, label: type }))}
          value={keptValue(state, "type", record?.type ?? "")}
          placeholder="Select type"
          otherLabel="other"
          otherBoxLabel="Please specify type"
          otherPlaceholder="Please specify type"
          error={errors.type}
        />
      </FormCard>
    </form>
  );
}
