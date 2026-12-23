"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Swal from "sweetalert2";
import { saveCustomFieldAction } from "@/app/admin/(panel)/custom-fields/actions";
import { confirmDialog, toast } from "@/lib/confirm";
import { CF_NAME, CUSTOM_FIELD_MODULES, CUSTOM_FIELD_TYPES, FILE_RETURN_TYPES, type CustomFieldDef } from "@/lib/custom-fields/types";

const nameFrom = (label: string) =>
  label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^(\d)/, "f_$1")
    .slice(0, 50);

const newField = (): CustomFieldDef & { auto: boolean } => ({
  id: `cf_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  label: "",
  name: "",
  type: "text",
  default_value: "",
  required: false,
  char_limit: 0,
  file_return_type: "url",
  upload_length: 10,
  max_size_mb: 0,
  auto: true,
});

type Row = CustomFieldDef & { auto?: boolean };

/** Create or edit a Custom Field group: its name, the module it belongs to, and its fields. */
export function CustomFieldEditor({ initial }: { initial: { id: string; name: string; module: string; fields: CustomFieldDef[] } }) {
  const router = useRouter();
  const editing = initial.id !== "";
  const savedIds = new Set(initial.fields.map((field) => field.id));
  const [name, setName] = useState(initial.name);
  const [module, setModule] = useState(initial.module);
  const [fields, setFields] = useState<Row[]>(initial.fields);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const update = (id: string, patch: Partial<Row>) => setFields((current) => current.map((field) => (field.id === id ? { ...field, ...patch } : field)));
  const move = (index: number, delta: number) =>
    setFields((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  async function remove(field: Row) {
    if (savedIds.has(field.id) && !(await confirmDialog({ title: "Remove Field?", text: "Values already saved on pages or blogs are kept, but no longer shown.", confirmText: "Yes, remove it", danger: true }))) return;
    setFields((current) => current.filter((item) => item.id !== field.id));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const problems: Record<string, string> = {};
    if (!name.trim()) problems.name = "Group name is required";
    if (!module) problems.module = "Module is required";
    fields.forEach((field, index) => {
      if (!field.label.trim()) problems[`${field.id}:label`] = `Field #${index + 1}: Display Label is required`;
      if (!CF_NAME.test(field.name)) problems[`${field.id}:name`] = `Field #${index + 1}: Field Name (ID) may only use lowercase letters, numbers and _`;
      else if (fields.some((other) => other.id !== field.id && other.name === field.name)) problems[`${field.id}:name`] = `Field #${index + 1}: this Field Name is used twice`;
    });
    if (fields.length === 0) problems.fields = "Add at least one field.";
    setErrors(problems);
    if (Object.keys(problems).length) {
      await Swal.fire({ icon: "warning", title: "Missing Information", html: Object.values(problems).map((line) => `<div>${line.replace(/</g, "&lt;")}</div>`).join(""), confirmButtonColor: "#1c4179" });
      return;
    }
    setSaving(true);
    const result = await saveCustomFieldAction({ id: initial.id, name, module, fields: fields.map((field) => ({ ...field, auto: undefined })) }).catch(() => ({ ok: false, message: "Something went wrong. Please try again.", id: undefined }));
    setSaving(false);
    if (!result.ok) {
      await Swal.fire({ icon: "error", title: "Failed", html: result.message.split("\n").map((line) => `<div>${line.replace(/</g, "&lt;")}</div>`).join(""), confirmButtonColor: "#1c4179" });
      return;
    }
    toast("success", result.message);
    if (!editing && result.id) router.push(`/admin/custom-fields/${result.id}/edit`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="row g-3">
      <div className="col-md-8">
        <div className="card mb-3">
          <div className="card-header card-header-dark">Field Group Details</div>
          <div className="card-body row g-3">
            <div className="col-md-6">
              <label className="form-label" htmlFor="cf-group-name">
                Group Name<span className="text-danger"> *</span>
              </label>
              <input id="cf-group-name" className={`form-control${errors.name ? " is-invalid" : ""}`} placeholder="e.g., Product Specifications" value={name} maxLength={150} onChange={(event) => setName(event.target.value)} />
              {errors.name ? <div className="invalid-feedback">{errors.name}</div> : null}
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="cf-module">
                Module<span className="text-danger"> *</span>
              </label>
              <select id="cf-module" className={`form-select${errors.module ? " is-invalid" : ""}`} value={module} onChange={(event) => setModule(event.target.value)}>
                <option value="" disabled>
                  Select Module
                </option>
                {CUSTOM_FIELD_MODULES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <div className={errors.module ? "invalid-feedback d-block" : "form-text"}>{errors.module || "Select which module these custom fields will be available for."}</div>
            </div>
          </div>
        </div>

        <div className="card mb-3">
          <div className="card-header card-header-dark d-flex align-items-center justify-content-between">
            <span>Fields</span>
            <button type="button" className="btn btn-sm btn-warning" onClick={() => setFields((current) => [...current, newField()])}>
              <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Add Field
            </button>
          </div>
          <div className="card-body">
            {fields.length === 0 ? (
              <div className={`text-center py-4 ${errors.fields ? "text-danger" : "text-body-secondary"}`}>
                <i className="bi bi-ui-checks fs-2 d-block mb-2" aria-hidden="true" />
                No fields added yet. Click &quot;Add Field&quot; to start.
              </div>
            ) : null}
            {fields.map((field, index) => {
              const locked = savedIds.has(field.id);
              return (
                <div key={field.id} className="border rounded p-3 mb-3 bg-body-tertiary">
                  <div className="d-flex align-items-center gap-1 mb-2">
                    <span className="badge bg-secondary">Field #{index + 1}</span>
                    <span className="ms-auto" />
                    <button type="button" className="btn btn-sm btn-ghost-secondary" aria-label="Move up" title="Move up" disabled={index === 0} onClick={() => move(index, -1)}>
                      <i className="bi bi-arrow-up" aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-sm btn-ghost-secondary" aria-label="Move down" title="Move down" disabled={index === fields.length - 1} onClick={() => move(index, 1)}>
                      <i className="bi bi-arrow-down" aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-sm btn-ghost-danger" aria-label={`Remove field ${index + 1}`} title="Remove Field" onClick={() => remove(field)}>
                      <i className="bi bi-trash-fill" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="row g-2">
                    <div className="col-md-3">
                      <label className="form-label small">Field Type</label>
                      <select className="form-select form-select-sm" value={field.type} aria-label={`Field Type ${index + 1}`} onChange={(event) => update(field.id, { type: event.target.value as CustomFieldDef["type"] })}>
                        {CUSTOM_FIELD_TYPES.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small">Display Label</label>
                      <input
                        className={`form-control form-control-sm${errors[`${field.id}:label`] ? " is-invalid" : ""}`}
                        placeholder="e.g., Color"
                        aria-label={`Display Label ${index + 1}`}
                        value={field.label}
                        onChange={(event) => update(field.id, { label: event.target.value, ...(field.auto && !locked ? { name: nameFrom(event.target.value) } : {}) })}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small">Field Name (ID)</label>
                      <input
                        className={`form-control form-control-sm${errors[`${field.id}:name`] ? " is-invalid" : ""}`}
                        placeholder="e.g., color"
                        aria-label={`Field Name ${index + 1}`}
                        value={field.name}
                        readOnly={locked}
                        title={locked ? "Field Name (ID) cannot be changed after creation to prevent data loss." : undefined}
                        onChange={(event) => update(field.id, { auto: false, name: event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 50) })}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small">Default Value</label>
                      <input className="form-control form-control-sm" placeholder="Optional" aria-label={`Default Value ${index + 1}`} value={field.default_value} disabled={field.type === "file"} onChange={(event) => update(field.id, { default_value: event.target.value })} />
                    </div>
                  </div>
                  {field.type === "file" ? (
                    <div className="border rounded bg-white p-2 mt-2">
                      <div className="small fw-semibold mb-2">
                        <i className="bi bi-file-earmark-arrow-up me-1" aria-hidden="true" /> File Upload Configuration
                      </div>
                      <div className="row g-2">
                        <div className="col-md-6">
                          <label className="form-label small">Return Value Type</label>
                          <select className="form-select form-select-sm" value={field.file_return_type} onChange={(event) => update(field.id, { file_return_type: event.target.value as CustomFieldDef["file_return_type"] })}>
                            {FILE_RETURN_TYPES.map((item) => (
                              <option key={item.value} value={item.value}>
                                {item.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        {field.file_return_type === "array" ? (
                          <div className="col-md-3">
                            <label className="form-label small">Max Files</label>
                            <input type="number" min={1} max={50} className="form-control form-control-sm" value={field.upload_length || ""} placeholder="10" onChange={(event) => update(field.id, { upload_length: Number(event.target.value) })} />
                          </div>
                        ) : null}
                        <div className="col-md-3">
                          <label className="form-label small">Max Size (MB)</label>
                          <input type="number" min={0} max={100} className="form-control form-control-sm" value={field.max_size_mb || ""} placeholder="e.g., 5" onChange={(event) => update(field.id, { max_size_mb: Number(event.target.value) })} />
                        </div>
                      </div>
                    </div>
                  ) : null}
                  <div className="d-flex flex-wrap align-items-center gap-4 mt-2">
                    <label className="form-check-label small">
                      <input type="checkbox" className="form-check-input me-1" checked={field.required} onChange={(event) => update(field.id, { required: event.target.checked })} />
                      Required Field
                    </label>
                    {field.type === "text" || field.type === "textarea" ? (
                      <label className="d-flex align-items-center gap-2 small">
                        Character Limit:
                        <input type="number" min={0} className="form-control form-control-sm" style={{ width: 100 }} placeholder="Max" value={field.char_limit || ""} onChange={(event) => update(field.id, { char_limit: Number(event.target.value) })} />
                      </label>
                    ) : null}
                    <span className="ms-auto small text-body-secondary">
                      On the website: <code>[custom-field name=&quot;{field.name || "…"}&quot;]</code>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="col-md-4">
        <div className="card position-sticky" style={{ top: 72 }}>
          <div className="card-header card-header-dark">Actions</div>
          <div className="card-body">
            <p className="small text-body-secondary">Configure your custom field group and click save to apply changes. The fields appear on the edit screen of every {module === "blog" ? "blog post" : "page"}.</p>
            <div className="d-flex gap-2">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : null}
                {editing ? "Update" : "Submit"}
              </button>
              <Link href="/admin/custom-fields" className="btn btn-danger text-white">
                Cancel
              </Link>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
