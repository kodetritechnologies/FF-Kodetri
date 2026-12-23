"use client";

import Link from "next/link";
import { superSaveLanguageAction } from "@/app/super-admin/(panel)/masters-actions";
import {
  FieldNote,
  FormMessage,
  SubmitButton,
  keptChecked,
  keptValue,
  useFormAction,
} from "@/components/admin/form";

export interface EditableLanguage {
  id: string;
  name: string;
  code: string;
  isDefault: boolean;
}

export function PlatformLanguageEditorCard({ editing }: { editing: EditableLanguage | null }) {
  const [state, action, fieldsKey] = useFormAction(superSaveLanguageAction);
  const errors = state.fieldErrors ?? {};

  return (
    <div className="card">
      <div className="card-header d-flex justify-content-between align-items-center">
        <span className="fw-semibold">
          {editing ? `Edit Language: ${editing.name}` : "Add Language"}
        </span>
        {editing ? (
          <Link href="/super-admin/languages" className="btn btn-outline-secondary btn-sm">
            Cancel Edit
          </Link>
        ) : null}
      </div>
      <div className="card-body">
        <form action={action} noValidate>
          <FormMessage state={state} />
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <div key={`${editing?.id ?? "new"}:${fieldsKey}`} className="u-stack">
            <div>
              <label htmlFor="lang-name" className="form-label">
                Language Name <span className="text-danger">*</span>
              </label>
              <input
                id="lang-name"
                name="name"
                className={`form-control ${errors.name ? "is-invalid" : ""}`}
                placeholder="e.g., English"
                maxLength={100}
                defaultValue={keptValue(state, "name", editing?.name ?? "")}
              />
              <FieldNote state={state} name="name" />
            </div>

            <div>
              <label htmlFor="lang-code" className="form-label">
                Language Code <span className="text-danger">*</span>
              </label>
              <input
                id="lang-code"
                name="code"
                className={`form-control ${errors.code ? "is-invalid" : ""}`}
                placeholder="e.g., en"
                maxLength={10}
                defaultValue={keptValue(state, "code", editing?.code ?? "")}
              />
              <FieldNote state={state} name="code" hint="Format: xx (e.g., en) or xx-XX (e.g., en-US)" />
            </div>

            <div>
              <div className="form-check">
                <input
                  type="checkbox"
                  className="form-check-input"
                  id="lang-default"
                  name="is_default"
                  defaultChecked={keptChecked(state, "is_default", editing?.isDefault ?? false)}
                />
                <label className="form-check-label" htmlFor="lang-default">
                  Set as Default Language
                </label>
              </div>
              <FieldNote state={state} name="is_default" />
            </div>
          </div>

          <div className="mt-3 d-flex gap-2">
            <SubmitButton>{editing ? "Update Language" : "Save Language"}</SubmitButton>
            {editing ? (
              <Link href="/super-admin/languages" className="btn btn-outline-secondary">
                Cancel
              </Link>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
