"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import Swal from "sweetalert2";
import { saveRecordAction } from "@/app/admin/(panel)/dynamic-module/[slug]/actions";
import { CkField } from "@/components/admin/ck-field";
import { FilePickerModal, ImageField, type FieldFile } from "@/components/admin/image-field";
import { CONFIRM_COLOUR, toast } from "@/lib/confirm";
import { fieldTitle, valueFields, type ModuleColumn, type ModuleField } from "@/lib/modules/fields";
import { CategoryTree, MultiPick, RegionPicker, type Choice, type RegionNode } from "./pickers";

export interface RecordFormData {
  id: string;
  slug: string;
  status: string;
  values: Record<string, unknown>;
  /** Password fields that already hold a value. */
  savedPasswords: string[];
}

const inputName = (field: ModuleField) => `f:${field.name}`;
const asList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : value === null || value === undefined || value === "" ? [] : String(value).split(",").filter(Boolean);

/** Fields whose form value is a list. */
const isListField = (field: ModuleField) =>
  field.type === "checkbox" ||
  field.type === "category" ||
  field.type === "region" ||
  (field.type === "dropdown" && field.multiple === true) ||
  (field.type === "attachment" && (field.attachment_type === "images" || field.attachment_type === "documents"));

export function RecordForm({
  moduleSlug,
  moduleName,
  type,
  layout,
  statusColumn,
  record,
  choices,
  regions,
  files,
  access,
  licenseKey,
  listHref,
  canSave,
}: {
  moduleSlug: string;
  moduleName: string;
  type: "single_page" | "multi_page";
  layout: ModuleColumn[];
  statusColumn: boolean;
  record: RecordFormData | null;
  /** Options of predefined dropdowns and categories, by field name. */
  choices: Record<string, Choice[]>;
  /** Chosen regions (with their parents), by field name. */
  regions: Record<string, RegionNode[]>;
  /** Chosen files, by field name. */
  files: Record<string, FieldFile[]>;
  access: { canUpload: boolean; canDelete: boolean; siteUrl: string };
  licenseKey: string;
  listHref: string;
  canSave: boolean;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<{ resolve: (url: string | null) => void } | null>(null);
  const isEdit = Boolean(record?.id);
  const values = record?.values ?? {};
  const fields = valueFields(layout);
  const today = new Date().toISOString().slice(0, 10);

  const pickImage = () => new Promise<string | null>((resolve) => setPicker({ resolve }));

  /** The starting value of a field: the saved one, or the field's default for a new record. */
  function start(field: ModuleField): unknown {
    if (record) return values[field.name];
    if (field.type === "datepicker" && field.default_value === "today") return today;
    if (field.type === "switch") return field.default_value === "yes";
    if (field.type === "checkbox") return field.default_value ? [field.default_value] : [];
    return field.default_value;
  }

  function collect(): Record<string, unknown> {
    const data = new FormData(form.current!);
    const out: Record<string, unknown> = {};
    for (const field of fields) {
      const name = inputName(field);
      if (field.type === "switch") out[field.name] = data.get(name) === "yes";
      else if (isListField(field)) out[field.name] = data.getAll(name).flatMap((item) => String(item).split(",")).filter(Boolean);
      else out[field.name] = String(data.get(name) ?? "");
    }
    return out;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSave) return;
    const collected = collect();
    const problems: Record<string, string> = {};
    for (const field of fields) {
      const value = collected[field.name];
      const empty = value === "" || (Array.isArray(value) && value.length === 0);
      const keepsPassword = field.type === "input" && field.input_type === "password" && record?.savedPasswords.includes(field.name);
      if (field.required && field.type !== "switch" && empty && !keepsPassword) problems[field.name] = `${fieldTitle(field)} is required`;
      else if (field.type === "input" && field.input_type === "email" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value)))
        problems[field.name] = "Please enter a valid email address";
    }
    setErrors(problems);
    if (Object.keys(problems).length) {
      form.current?.querySelector(".is-invalid, .border-danger")?.scrollIntoView({ behavior: "smooth", block: "center" });
      await Swal.fire({ icon: "warning", title: "Missing Information", html: Object.values(problems).map((line) => `<div>${line.replace(/</g, "&lt;")}</div>`).join(""), confirmButtonColor: CONFIRM_COLOUR });
      return;
    }
    const data = new FormData(form.current!);
    setSaving(true);
    let result: Awaited<ReturnType<typeof saveRecordAction>>;
    try {
      result = await saveRecordAction(moduleSlug, { id: record?.id ?? "", slug: String(data.get("slug") ?? ""), status: String(data.get("status") ?? "active"), values: collected });
    } catch {
      result = { ok: false, message: "Something went wrong. Please try again." };
    }
    setSaving(false);
    if (!result.ok) {
      setErrors(result.errors ?? {});
      await Swal.fire({ icon: "error", title: "Failed", html: result.message.split("\n").map((line) => `<div>${line.replace(/</g, "&lt;")}</div>`).join(""), confirmButtonColor: CONFIRM_COLOUR });
      return;
    }
    if (!isEdit && type === "multi_page") {
      await Swal.fire({ icon: "success", title: "Success!", text: result.message, timer: 1400, showConfirmButton: false });
      router.push(listHref);
      router.refresh();
      return;
    }
    toast("success", result.message);
    if (!isEdit && result.id) router.replace(`${listHref}/${result.id}/edit`);
    router.refresh();
  }

  function control(field: ModuleField) {
    const name = inputName(field);
    const id = field.html_id || `dm-${field.name}`;
    const invalid = Boolean(errors[field.name]);
    const extra = field.class_name;
    const value = start(field);
    const textClass = `form-control ${invalid ? "is-invalid" : ""} ${extra}`;
    const selectClass = `form-select ${invalid ? "is-invalid" : ""} ${extra}`;
    const options: Choice[] = (field.options ?? []).map((option) => ({ id: option.key, name: option.value }));

    switch (field.type) {
      case "input": {
        const kind = field.input_type ?? "text";
        if (kind === "password")
          return (
            <input
              id={id}
              name={name}
              type="password"
              autoComplete="new-password"
              className={textClass}
              placeholder={record?.savedPasswords.includes(field.name) ? "Saved. Leave blank to keep it" : field.label}
            />
          );
        return (
          <input
            id={id}
            name={name}
            type={kind === "number" ? "number" : kind}
            step={kind === "number" ? "any" : undefined}
            min={kind === "number" && !field.allow_negative ? 0 : undefined}
            className={textClass}
            placeholder={field.label}
            defaultValue={value === null || value === undefined ? "" : String(value)}
            maxLength={kind === "number" ? undefined : 2000}
          />
        );
      }
      case "textarea":
        return <textarea id={id} name={name} rows={4} className={textClass} placeholder={field.label} defaultValue={String(value ?? "")} />;
      case "ckeditor":
        return <CkField name={name} defaultValue={String(value ?? "")} licenseKey={licenseKey} pickImage={pickImage} ariaLabel={fieldTitle(field)} invalid={invalid} />;
      case "datepicker":
        return <input id={id} name={name} type="date" className={textClass} min={field.disable_past ? today : undefined} defaultValue={String(value ?? "")} />;
      case "switch":
        return (
          <div className="form-check form-switch">
            <input id={id} name={name} type="checkbox" value="yes" className={`form-check-input ${extra}`} defaultChecked={value === true} />
            <label className="form-check-label" htmlFor={id}>
              Yes
            </label>
          </div>
        );
      case "radio":
        return (
          <div className={`d-flex flex-wrap gap-3 ${invalid ? "text-danger" : ""}`}>
            {options.map((option) => (
              <label key={option.id} className="form-check-label">
                <input type="radio" name={name} value={option.id} className={`form-check-input me-1 ${extra}`} defaultChecked={String(value ?? "") === option.id} />
                {option.name}
              </label>
            ))}
          </div>
        );
      case "checkbox": {
        const picked = asList(value);
        return (
          <div className={`d-flex flex-wrap gap-3 ${invalid ? "text-danger" : ""}`}>
            {options.map((option) => (
              <label key={option.id} className="form-check-label">
                <input type="checkbox" name={name} value={option.id} className={`form-check-input me-1 ${extra}`} defaultChecked={picked.includes(option.id)} />
                {option.name}
              </label>
            ))}
          </div>
        );
      }
      case "dropdown": {
        const list = field.dropdown_type === "predefined" ? (choices[field.name] ?? []) : options;
        if (field.multiple) return <MultiPick id={id} name={name} options={list} initial={asList(value)} placeholder={`Select ${fieldTitle(field)}`} invalid={invalid} />;
        return (
          <select id={id} name={name} className={selectClass} defaultValue={String(asList(value)[0] ?? "")}>
            <option value="">Select {fieldTitle(field)}</option>
            {list.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        );
      }
      case "category": {
        const nodes = choices[field.name] ?? [];
        if (field.display === "tree") return <CategoryTree name={name} nodes={nodes} initial={asList(value)} multiple={field.multiple === true} />;
        if (field.multiple) return <MultiPick id={id} name={name} options={nodes} initial={asList(value)} placeholder="Select categories" invalid={invalid} />;
        return (
          <select id={id} name={name} className={selectClass} defaultValue={asList(value)[0] ?? ""}>
            <option value="">Select category</option>
            {nodes.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        );
      }
      case "region":
        return <RegionPicker field={field} name={name} initial={regions[field.name] ?? []} invalid={invalid} />;
      case "attachment": {
        const kind = field.attachment_type ?? "image";
        const multiple = kind === "images" || kind === "documents";
        const label = { image: "Choose Image", images: "Choose Images", documents: "Choose Documents", audio: "Choose Audio File", video: "Choose Video File" }[kind];
        return (
          <div className={invalid ? "border border-danger rounded p-2" : ""}>
            <ImageField name={name} initial={files[field.name] ?? []} multiple={multiple} imagesOnly={kind === "image" || kind === "images"} access={access} buttonLabel={label} />
            <div className="form-text">
              Up to {field.max_size_kb} KB. Allowed: {(field.mime_types ?? []).map((mime) => mime.split("/")[1]).join(", ")}
            </div>
          </div>
        );
      }
      default:
        return null;
    }
  }

  return (
    <form ref={form} onSubmit={submit} noValidate>
      {type === "multi_page" && isEdit ? (
        <div className="card mb-3">
          <div className="card-body row g-3 align-items-end">
            <div className="col-md-6">
              <label className="form-label" htmlFor="dm-slug">
                Slug
              </label>
              <div className="input-group has-validation">
                <span className="input-group-text">/</span>
                <input id="dm-slug" name="slug" className={`form-control ${errors.slug ? "is-invalid" : ""}`} defaultValue={record?.slug} maxLength={90} />
                {errors.slug ? <div className="invalid-feedback">{errors.slug}</div> : null}
              </div>
              <div className="form-text">The record&apos;s address. Leave it as it is unless you need to change links.</div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="row g-3">
        {layout.map((column) => (
          <div key={column.id} className={`col-md-${column.size}`}>
            {column.sections.map((section) => (
              <div key={section.id} className="card dm-section mb-3">
                <div className="card-header fw-semibold">{section.title}</div>
                <div className="card-body">
                  {section.rows.map((row) => (
                    <div key={row.id} className="row g-3 mb-3">
                      {row.cells.map((cell) => {
                        const field = cell.field;
                        if (!field) return <div key={cell.id} className={`col-md-${cell.size}`} />;
                        if (field.type === "button")
                          return (
                            <div key={cell.id} className={`col-md-${cell.size} d-flex align-items-end`}>
                              {field.button_type === "link" && field.link ? (
                                <a href={field.link} target="_blank" rel="noreferrer" id={field.html_id || undefined} className={`btn btn-outline-primary ${field.class_name}`}>
                                  {field.label}
                                </a>
                              ) : (
                                <button type="button" id={field.html_id || undefined} className={`btn btn-outline-secondary ${field.class_name}`}>
                                  {field.label}
                                </button>
                              )}
                            </div>
                          );
                        const id = field.html_id || `dm-${field.name}`;
                        return (
                          <div key={cell.id} className={`col-md-${cell.size}`}>
                            <label className="form-label" htmlFor={id}>
                              {fieldTitle(field)}
                              {field.required ? <span className="text-danger"> *</span> : null}
                            </label>
                            {control(field)}
                            {errors[field.name] ? <div className="invalid-feedback d-block">{errors[field.name]}</div> : field.description ? <div className="form-text">{field.description}</div> : null}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="card mb-4">
        <div className="card-body d-flex flex-wrap align-items-center gap-2">
          {statusColumn ? (
            <label className="d-flex align-items-center gap-2 me-3">
              <span className="fw-medium">Status</span>
              <select name="status" className="form-select w-auto" defaultValue={record?.status ?? "active"}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
          ) : null}
          {canSave ? (
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : null}
              {isEdit ? "Update Record" : "Submit"}
            </button>
          ) : (
            <span className="text-body-secondary">You can view this record but not change it.</span>
          )}
          {type === "multi_page" ? (
            <Link href={listHref} className="btn btn-secondary text-white">
              Cancel
            </Link>
          ) : null}
          <span className="ms-auto small text-body-secondary">{moduleName}</span>
        </div>
      </div>

      {picker ? (
        <FilePickerModal
          multiple={false}
          imagesOnly
          access={access}
          onPick={(picked) => {
            picker.resolve(picked[0]?.url ?? null);
            setPicker(null);
          }}
          onClose={() => {
            picker.resolve(null);
            setPicker(null);
          }}
        />
      ) : null}
    </form>
  );
}
