"use client";

import { useMemo, useState } from "react";
import { CancelButton } from "@/components/admin/cancel-button";
import { FieldNote, FormMessage, SubmitButton, keptChecked, keptValue, useFormAction } from "@/components/admin/form";
import { ImageField } from "@/components/admin/image-field";
import { FormCard, TypeSelect } from "@/components/admin/master-ui";
import { saveRegionAction } from "./actions";

const REGION_TYPES = ["country", "state", "province", "city", "district"];

export interface RegionOption {
  id: string;
  name: string;
  type: string;
  parent: string | null;
}

export interface RegionRecord {
  id: string;
  name: string;
  type: string;
  parent: string;
  currency: string;
  isFeatured: boolean;
  image: { id: string; url: string } | null;
}

/** Every region in tree order, indented, leaving out `skip` and its branch. */
function treeOrder(options: RegionOption[], skip: string | undefined) {
  const ids = new Set(options.map((option) => option.id));
  const out: Array<{ id: string; label: string }> = [];
  const walk = (parent: string | null, depth: number) => {
    for (const option of options.filter((item) => (parent === null ? !item.parent || !ids.has(item.parent) : item.parent === parent))) {
      if (option.id === skip) continue;
      out.push({ id: option.id, label: `${"   ".repeat(depth)}${depth > 0 ? "↳ " : ""}${option.name} (${option.type})` });
      if (depth < 10) walk(option.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export function RegionForm({
  record,
  options,
  currencies,
  extraTypes,
  fileAccess,
}: {
  record: RegionRecord | null;
  options: RegionOption[];
  currencies: Array<{ id: string; label: string }>;
  /** Types already used that are not in the standard list. */
  extraTypes: string[];
  fileAccess: { canUpload: boolean; canDelete: boolean; siteUrl: string };
}) {
  const [state, action, fieldsKey] = useFormAction(saveRegionAction);
  const errors = state.fieldErrors ?? {};
  const [type, setType] = useState(keptValue(state, "type", record?.type ?? ""));
  const parents = useMemo(() => treeOrder(options, record?.id), [options, record?.id]);
  const types = [...REGION_TYPES, ...extraTypes.filter((item) => !REGION_TYPES.includes(item))];

  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {record ? <input type="hidden" name="id" value={record.id} /> : null}
      <FormCard
        title={record ? "Edit Region Details" : "Main Details of Region"}
        footer={
          <>
            <SubmitButton>{record ? "Update" : "Submit"}</SubmitButton>
            <CancelButton href="/admin/master/region" tone="danger" />
          </>
        }
      >
        <div key={fieldsKey} className="u-stack">
          <div>
            <label htmlFor="name" className="form-label">
              Region Name <span className="text-danger">*</span> {record ? null : <span className="text-body-secondary small">(one per line)</span>}
            </label>
            <textarea
              id="name"
              name="name"
              rows={record ? 1 : 3}
              style={record ? { resize: "none" } : undefined}
              className={`form-control ${errors.name ? "is-invalid" : ""}`}
              defaultValue={keptValue(state, "name", record?.name ?? "")}
              onKeyDown={(event) => {
                if (record && event.key === "Enter") event.preventDefault();
              }}
            />
            <FieldNote state={state} name="name" />
          </div>
          <TypeSelect
            types={types.map((item) => ({ value: item, label: item[0].toUpperCase() + item.slice(1) }))}
            value={type}
            otherLabel="Other (Specify)"
            otherPlaceholder="e.g., Province"
            error={errors.type}
            onChange={setType}
          />
          <div>
            <label htmlFor="parent" className="form-label">
              Parent Region
            </label>
            <select id="parent" name="parent" className={`form-select ${errors.parent ? "is-invalid" : ""}`} disabled={!type} defaultValue={keptValue(state, "parent", record?.parent ?? "")}>
              <option value="">{type ? "Select Parent (optional)" : "Select a Type first"}</option>
              {type
                ? parents.map((parent) => (
                    <option key={parent.id} value={parent.id}>
                      {parent.label}
                    </option>
                  ))
                : null}
            </select>
            <FieldNote state={state} name="parent" />
          </div>
          {type === "country" ? (
            <div>
              <label htmlFor="currency" className="form-label">
                Currency <span className="text-danger">*</span>
              </label>
              <select id="currency" name="currency" className={`form-select ${errors.currency ? "is-invalid" : ""}`} defaultValue={keptValue(state, "currency", record?.currency ?? "")}>
                <option value="">Select Currency...</option>
                {currencies.map((currency) => (
                  <option key={currency.id} value={currency.id}>
                    {currency.label}
                  </option>
                ))}
              </select>
              <FieldNote state={state} name="currency" />
            </div>
          ) : null}
          <div className="form-check">
            <input type="checkbox" className="form-check-input" id="is_featured" name="is_featured" defaultChecked={keptChecked(state, "is_featured", record?.isFeatured ?? false)} />
            <label className="form-check-label" htmlFor="is_featured">
              Featured Region
            </label>
          </div>
          <div className="card">
            <div className="card-header bg-white fw-semibold">Featured Image</div>
            <div className="card-body">
              <ImageField name="featured_image" initial={record?.image ? [record.image] : []} access={fileAccess} />
            </div>
          </div>
        </div>
      </FormCard>
    </form>
  );
}
