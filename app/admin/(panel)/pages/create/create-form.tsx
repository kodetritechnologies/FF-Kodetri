"use client";

import Link from "next/link";
import {
  FieldNote,
  FormMessage,
  SubmitButton,
  keptValue,
  useFormAction,
} from "@/components/admin/form";
import { createPageAction } from "../actions";

export function CreatePageForm() {
  const [state, action, fieldsKey] = useFormAction(createPageAction);
  const error = state.fieldErrors?.name;
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <div key={fieldsKey} className="mb-4 text-start">
        <label htmlFor="name" className="form-label fw-semibold">
          Page Title <span className="text-danger">*</span>
        </label>
        <input
          id="name"
          name="name"
          type="text"
          className={`form-control form-control-lg ${error ? "is-invalid" : ""}`}
          placeholder="e.g. Home, About Us, Contact"
          maxLength={200}
          defaultValue={keptValue(state, "name", "")}
          autoFocus
        />
        <FieldNote state={state} name="name" />
      </div>
      <div className="d-flex justify-content-center gap-2">
        <SubmitButton>Create Page</SubmitButton>
        <Link href="/admin/pages" className="btn btn-secondary text-white">
          Cancel
        </Link>
      </div>
    </form>
  );
}
