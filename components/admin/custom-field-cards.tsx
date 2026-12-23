"use client";

import { keptValue } from "@/components/admin/form";
import { ImageField } from "@/components/admin/image-field";
import type { FormState } from "@/lib/form-state";
import type { CustomFieldGroupView } from "@/lib/custom-fields/types";

/**
 * The Custom Field groups of a page or blog form, one card each. Inputs are named
 * "cf:<field name>"; the server checks them again when the form is saved.
 */
export function CustomFieldCards({
  groups,
  state,
  fileAccess,
}: {
  groups: CustomFieldGroupView[];
  state: FormState;
  fileAccess: { canUpload: boolean; canDelete: boolean; siteUrl: string };
}) {
  const errors = state.fieldErrors ?? {};
  return (
    <>
      {groups.map((group) => (
        <div key={group.id} className="card mb-3">
          <div className="card-header card-header-dark">{group.name}</div>
          <div className="card-body">
            <div className="row g-3">
              {group.fields.map((field) => {
                const name = `cf:${field.name}`;
                const id = `cf-${field.name}`;
                const error = errors[name];
                const invalid = error ? " is-invalid" : "";
                return (
                  <div key={field.id} className={field.type === "textarea" || field.type === "file" ? "col-12" : "col-md-6"}>
                    <label className="form-label fw-semibold small text-secondary" htmlFor={field.type === "file" ? undefined : id}>
                      {field.label}
                      {field.required ? <span className="text-danger"> *</span> : null}
                    </label>
                    {field.type === "textarea" ? (
                      <textarea id={id} name={name} rows={4} className={`form-control${invalid}`} maxLength={field.char_limit || undefined} defaultValue={keptValue(state, name, field.value)} />
                    ) : field.type === "file" ? (
                      <div className={error ? "border border-danger rounded p-2" : ""}>
                        <ImageField
                          name={name}
                          initial={field.files}
                          multiple={field.file_return_type === "array"}
                          imagesOnly={false}
                          access={fileAccess}
                          buttonLabel={field.file_return_type === "array" ? `Browse Files (max ${field.upload_length || 10})` : "Browse Files"}
                        />
                      </div>
                    ) : (
                      <input
                        id={id}
                        name={name}
                        type={field.type === "number" ? "number" : "text"}
                        step={field.type === "number" ? "any" : undefined}
                        className={`form-control${invalid}`}
                        maxLength={field.type === "text" && field.char_limit ? field.char_limit : undefined}
                        defaultValue={keptValue(state, name, field.value)}
                      />
                    )}
                    {error ? (
                      <div className="invalid-feedback d-block">{error}</div>
                    ) : field.char_limit ? (
                      <div className="form-text">Max {field.char_limit} chars.</div>
                    ) : field.type === "file" && field.max_size_mb ? (
                      <div className="form-text">Up to {field.max_size_mb} MB per file.</div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
