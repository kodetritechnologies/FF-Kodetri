"use client";

import Link from "next/link";
import { FieldNote, FormMessage, SubmitButton, keptChecked, keptValue, useFormAction } from "@/components/admin/form";
import { saveCustomerAction } from "./actions";

export interface CustomerValues {
  id?: string;
  name: string;
  email: string;
  phone: string;
  status: string;
  gender: string;
  dob: string;
  marketing: boolean;
}

export function CustomerForm({ values }: { values: CustomerValues }) {
  const [state, action, fieldsKey] = useFormAction(saveCustomerAction);
  const errors = state.fieldErrors ?? {};
  const kept = (name: string, fallback: string) => keptValue(state, name, fallback);
  const box = (name: string, label: string, props: Record<string, unknown> = {}) => (
    <div>
      <label htmlFor={`cu-${name}`} className="form-label">
        {label}
      </label>
      <input id={`cu-${name}`} name={name} className={`form-control ${errors[name] ? "is-invalid" : ""}`} defaultValue={kept(name, String((values as unknown as Record<string, unknown>)[name] ?? ""))} {...props} />
      <FieldNote state={state} name={name} />
    </div>
  );
  return (
    <form action={action} noValidate className="card" key={fieldsKey}>
      {values.id ? <input type="hidden" name="id" value={values.id} /> : null}
      <div className="card-header card-header-dark">{values.id ? "Edit Customer" : "Add Customer"}</div>
      <div className="card-body row g-3">
        <div className="col-12">
          <FormMessage state={state} />
        </div>
        <div className="col-md-6">{box("name", "Name *", { maxLength: 120 })}</div>
        <div className="col-md-6">{box("email", "Email", { type: "email", maxLength: 150 })}</div>
        <div className="col-md-6">{box("phone", "Mobile", { placeholder: "+91 98123 45678" })}</div>
        <div className="col-md-3">
          <label htmlFor="cu-status" className="form-label">
            Status
          </label>
          <select id="cu-status" name="status" className="form-select" defaultValue={kept("status", values.status)}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="blocked">Blacklist</option>
          </select>
        </div>
        <div className="col-md-3">
          <label htmlFor="cu-gender" className="form-label">
            Gender
          </label>
          <select id="cu-gender" name="gender" className="form-select" defaultValue={kept("gender", values.gender)}>
            <option value="">—</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
            <option value="prefer_not_to_say">Prefer not to say</option>
          </select>
        </div>
        <div className="col-md-4">
          <label htmlFor="cu-dob" className="form-label">
            Date of Birth
          </label>
          <input id="cu-dob" name="date_of_birth" type="date" className="form-control" defaultValue={kept("date_of_birth", values.dob)} />
        </div>
        <div className="col-md-4">
          <label htmlFor="cu-password" className="form-label">
            {values.id ? "New password" : "Password"}
          </label>
          <input id="cu-password" name="password" type="password" className={`form-control ${errors.password ? "is-invalid" : ""}`} autoComplete="new-password" />
          <FieldNote state={state} name="password" hint={values.id ? "Leave empty to keep it." : "Optional: they can also sign in with a code."} />
        </div>
        <div className="col-md-4">
          <label htmlFor="cu-confirm" className="form-label">
            Reconfirm your password
          </label>
          <input id="cu-confirm" name="confirm" type="password" className={`form-control ${errors.confirm ? "is-invalid" : ""}`} autoComplete="new-password" />
          <FieldNote state={state} name="confirm" />
        </div>
        <div className="col-12 form-check ms-2">
          <input id="cu-marketing" name="marketing" type="checkbox" className="form-check-input" defaultChecked={keptChecked(state, "marketing", values.marketing)} />
          <label htmlFor="cu-marketing" className="form-check-label">
            Agreed to offers and news
          </label>
        </div>
        <div className="col-12 d-flex gap-2">
          <SubmitButton>{values.id ? "Update" : "Create"}</SubmitButton>
          <Link href={values.id ? `/admin/customers/${values.id}` : "/admin/customers"} className="btn btn-secondary text-white">
            Cancel
          </Link>
        </div>
      </div>
    </form>
  );
}
