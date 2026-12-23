"use client";

import { FieldNote, FormMessage, SubmitButton, keptChecked, keptValue, useFormAction } from "@/components/admin/form";
import type { RegisterField } from "@/lib/store/register-form-def";
import { profileAction } from "../actions";
import { ExtraFields } from "../extra-fields";

export function ProfileForm({ values, fields = [], extra = {} }: { values: { name: string; email: string; phone: string; gender: string; dob: string; marketing: boolean; hasPassword: boolean }; fields?: RegisterField[]; extra?: Record<string, unknown> }) {
  const [state, action, fieldsKey] = useFormAction(profileAction);
  const kept = (name: string, fallback: string) => keptValue(state, name, fallback);
  return (
    <form action={action} noValidate className="card" key={fieldsKey}>
      <div className="card-body row g-3">
        <div className="col-12">
          <FormMessage state={state} />
        </div>
        <div className="col-md-6">
          <label htmlFor="pf-name" className="form-label">
            Full name
          </label>
          <input id="pf-name" name="name" className="form-control" defaultValue={kept("name", values.name)} />
          <FieldNote state={state} name="name" />
        </div>
        <div className="col-md-6">
          <label htmlFor="pf-email" className="form-label">
            Email
          </label>
          <input id="pf-email" className="form-control" value={values.email} disabled readOnly />
        </div>
        <div className="col-md-6">
          <label htmlFor="pf-phone" className="form-label">
            Mobile number
          </label>
          <input id="pf-phone" name="phone" className="form-control" placeholder="+91 98123 45678" defaultValue={kept("phone", values.phone)} />
          <FieldNote state={state} name="phone" />
        </div>
        <div className="col-md-3">
          <label htmlFor="pf-gender" className="form-label">
            Gender
          </label>
          <select id="pf-gender" name="gender" className="form-select" defaultValue={kept("gender", values.gender)}>
            <option value="">—</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
            <option value="prefer_not_to_say">Prefer not to say</option>
          </select>
        </div>
        <div className="col-md-3">
          <label htmlFor="pf-dob" className="form-label">
            Date of birth
          </label>
          <input id="pf-dob" name="date_of_birth" type="date" className="form-control" defaultValue={kept("date_of_birth", values.dob)} />
        </div>
        {fields.length > 0 ? <input type="hidden" name="extra_present" value="1" /> : null}
        <ExtraFields fields={fields} state={state} saved={extra} column="col-md-6" />
        <div className="col-12 form-check ms-2">
          <input id="pf-marketing" name="marketing" type="checkbox" className="form-check-input" defaultChecked={keptChecked(state, "marketing", values.marketing)} />
          <label htmlFor="pf-marketing" className="form-check-label">
            Send me offers and news
          </label>
        </div>
        <div className="col-12">
          <h2 className="h6 mt-2">{values.hasPassword ? "Change password" : "Set a password"}</h2>
        </div>
        {values.hasPassword ? (
          <div className="col-md-6">
            <label htmlFor="pf-current" className="form-label">
              Current password
            </label>
            <input id="pf-current" name="current_password" type="password" className="form-control" autoComplete="current-password" />
            <FieldNote state={state} name="current_password" />
          </div>
        ) : null}
        <div className="col-md-6">
          <label htmlFor="pf-new" className="form-label">
            New password
          </label>
          <input id="pf-new" name="new_password" type="password" className="form-control" autoComplete="new-password" />
          <FieldNote state={state} name="new_password" hint="Leave empty to keep the current one." />
        </div>
        <div className="col-12">
          <SubmitButton>Save Changes</SubmitButton>
        </div>
      </div>
    </form>
  );
}
