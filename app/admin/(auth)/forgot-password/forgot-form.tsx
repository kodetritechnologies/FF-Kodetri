"use client";

import { FormField, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { forgotPasswordAction } from "@/lib/auth/actions";

export function ForgotForm() {
  const [state, action, fieldsKey] = useFormAction(forgotPasswordAction);
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {state.ok ? null : (
        <div className="u-stack">
          <FormField key={fieldsKey} name="email" label="Email" type="email" autoComplete="username" state={state} required />
          <SubmitButton className="w-100">Send reset link</SubmitButton>
        </div>
      )}
    </form>
  );
}
