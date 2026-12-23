"use client";

import { FormField, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import type { FormState } from "@/lib/form-state";

/** Shared by "reset password" and "accept invitation": both set a password from an emailed token. */
export function SetPasswordForm({
  token,
  action,
  submitLabel,
}: {
  token: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
}) {
  const [state, formAction] = useFormAction(action);
  return (
    <form action={formAction} className="u-stack" noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      <FormField name="password" label="New password" type="password" autoComplete="new-password" state={state} required hint="At least 8 characters, with a letter and a number." />
      <FormField name="confirmPassword" label="Confirm password" type="password" autoComplete="new-password" state={state} required />
      <SubmitButton className="w-100">{submitLabel}</SubmitButton>
    </form>
  );
}
