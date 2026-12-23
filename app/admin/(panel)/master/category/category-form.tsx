"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FieldNote, FormMessage, SubmitButton, keptChecked, keptValue, useFormAction } from "@/components/admin/form";
import { ImageField } from "@/components/admin/image-field";
import { FormCard, TypeSelect } from "@/components/admin/master-ui";
import { saveCategoryAction } from "./actions";

export interface CategoryOption {
  id: string;
  name: string;
  type: string;
  parent: string | null;
}

export interface CategoryRecord {
  id: string;
  name: string;
  type: string;
  parent: string;
  isFeatured: boolean;
  image: { id: string; url: string } | null;
}

/** Categories of one type in tree order, each with its depth for indenting. */
function treeOrder(options: CategoryOption[], type: string, skip: string | undefined) {
  const ofType = options.filter((option) => option.type === type);
  const ids = new Set(ofType.map((option) => option.id));
  const out: Array<{ id: string; label: string }> = [];
  const walk = (parent: string | null, depth: number) => {
    for (const option of ofType.filter((item) => (parent === null ? !item.parent || !ids.has(item.parent) : item.parent === parent))) {
      // A category cannot become its own child, so its branch is left out.
      if (option.id === skip) continue;
      out.push({ id: option.id, label: `${"   ".repeat(depth)}${depth > 0 ? "↳ " : ""}${option.name}` });
      if (depth < 10) walk(option.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export function CategoryForm({
  record,
  types,
  options,
  fileAccess,
}: {
  record: CategoryRecord | null;
  types: string[];
  options: CategoryOption[];
  fileAccess: { canUpload: boolean; canDelete: boolean; siteUrl: string };
}) {
  const [state, action, fieldsKey] = useFormAction(saveCategoryAction);
  const errors = state.fieldErrors ?? {};
  const [type, setType] = useState(keptValue(state, "type", record?.type ?? ""));
  const parents = useMemo(() => treeOrder(options, type, record?.id), [options, type, record?.id]);

  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {record ? <input type="hidden" name="id" value={record.id} /> : null}
      <FormCard
        title={record ? "Edit Category Details" : "Main Details of Category"}
        footer={
          <>
            <SubmitButton>{record ? "Update" : "Submit"}</SubmitButton>
            <Link href="/admin/master/category" className="btn btn-secondary text-white">
              Cancel
            </Link>
          </>
        }
      >
        <div key={fieldsKey} className="u-stack">
          <div>
            <label htmlFor="name" className="form-label">
              Category Name <span className="text-danger">*</span> {record ? null : <span className="text-body-secondary small">(one per line)</span>}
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
            error={errors.type}
            onChange={setType}
          />
          <div>
            <label htmlFor="parent" className="form-label">
              Parent
            </label>
            <select id="parent" name="parent" className={`form-select ${errors.parent ? "is-invalid" : ""}`} disabled={!type || type === "other"} defaultValue={keptValue(state, "parent", record?.parent ?? "")} key={type}>
              {!type ? <option value="">Select a Type first</option> : type === "other" ? <option value="">N/A for new type</option> : <option value="">Select Parent (optional)</option>}
              {type && type !== "other"
                ? parents.map((parent) => (
                    <option key={parent.id} value={parent.id}>
                      {parent.label}
                    </option>
                  ))
                : null}
            </select>
            <FieldNote state={state} name="parent" />
          </div>
          <div className="form-check">
            <input type="checkbox" className="form-check-input" id="is_featured" name="is_featured" defaultChecked={keptChecked(state, "is_featured", record?.isFeatured ?? false)} />
            <label className="form-check-label" htmlFor="is_featured">
              Featured Category
            </label>
          </div>
          <div className="border rounded p-3">
            <div className="form-label">Featured Image</div>
            <ImageField name="featured_image" initial={record?.image ? [record.image] : []} access={fileAccess} />
          </div>
        </div>
      </FormCard>
    </form>
  );
}
