"use client";

import Link from "next/link";
import { useMemo } from "react";
import { superSaveTimezoneAction } from "@/app/super-admin/(panel)/masters-actions";
import {
  FieldNote,
  FormMessage,
  SubmitButton,
  keptChecked,
  keptValue,
  useFormAction,
} from "@/components/admin/form";

export interface EditableTimezone {
  id: string;
  name: string;
  label: string;
  isDefault: boolean;
}

export function PlatformTimezoneEditorCard({ editing }: { editing: EditableTimezone | null }) {
  const [state, action, fieldsKey] = useFormAction(superSaveTimezoneAction);
  const errors = state.fieldErrors ?? {};
  const ianaZones = useMemo(() => {
    try {
      return Intl.supportedValuesOf("timeZone");
    } catch {
      return ["UTC"];
    }
  }, []);

  return (
    <div className="card">
      <div className="card-header d-flex justify-content-between align-items-center">
        <span className="fw-semibold">
          {editing ? `Edit Timezone: ${editing.name}` : "Add Timezone"}
        </span>
        {editing ? (
          <Link href="/super-admin/timezones" className="btn btn-outline-secondary btn-sm">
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
              <label htmlFor="tz-name" className="form-label">
                IANA Timezone <span className="text-danger">*</span>
              </label>
              <input
                id="tz-name"
                name="name"
                list="iana-timezones-list"
                className={`form-control ${errors.name ? "is-invalid" : ""}`}
                placeholder="e.g., Asia/Kolkata"
                maxLength={80}
                defaultValue={keptValue(state, "name", editing?.name ?? "")}
              />
              <datalist id="iana-timezones-list">
                {ianaZones.map((zone) => (
                  <option key={zone} value={zone} />
                ))}
              </datalist>
              <FieldNote
                state={state}
                name="name"
                hint="Start typing an IANA timezone name (e.g., Asia/Kolkata, Europe/London)."
              />
            </div>

            <div>
              <label htmlFor="tz-label" className="form-label">
                Display Label
              </label>
              <input
                id="tz-label"
                name="label"
                className={`form-control ${errors.label ? "is-invalid" : ""}`}
                placeholder="e.g., Asia/Kolkata (IST, UTC+05:30)"
                maxLength={140}
                defaultValue={keptValue(state, "label", editing?.label ?? "")}
              />
              <FieldNote state={state} name="label" hint="Defaults to the timezone identifier if blank." />
            </div>

            <div>
              <div className="form-check">
                <input
                  type="checkbox"
                  className="form-check-input"
                  id="tz-default"
                  name="is_default"
                  defaultChecked={keptChecked(state, "is_default", editing?.isDefault ?? false)}
                />
                <label className="form-check-label" htmlFor="tz-default">
                  Set as Default Timezone
                </label>
              </div>
              <FieldNote state={state} name="is_default" />
            </div>
          </div>

          <div className="mt-3 d-flex gap-2">
            <SubmitButton>{editing ? "Update Timezone" : "Save Timezone"}</SubmitButton>
            {editing ? (
              <Link href="/super-admin/timezones" className="btn btn-outline-secondary">
                Cancel
              </Link>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
