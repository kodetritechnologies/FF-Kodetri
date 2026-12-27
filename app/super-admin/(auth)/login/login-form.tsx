"use client";

import { FormField, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { requestSuperAdminLoginOtpAction, superAdminSetupAction } from "./actions";

export function SuperAdminLoginForm({ next, needsSetup }: { next: string; needsSetup: boolean }) {
  const [loginState, loginAct, loginKey] = useFormAction(requestSuperAdminLoginOtpAction);
  const [setupState, setupAct, setupKey] = useFormAction(superAdminSetupAction);

  if (needsSetup) {
    return (
      <form action={setupAct} noValidate>
        <FormMessage state={setupState} />
        <div key={setupKey} className="u-stack">
          <FormField name="name" label="Full name" state={setupState} required />
          <FormField name="email" label="Super Admin email" type="email" state={setupState} required />
          <FormField name="password" label="Password" type="password" state={setupState} required />
          <FormField name="confirmPassword" label="Confirm password" type="password" state={setupState} required />
        </div>
        <SubmitButton className="w-100 mt-3">Create Super Admin & Sign in</SubmitButton>
      </form>
    );
  }

  return (
    <form action={loginAct} noValidate>
      <FormMessage state={loginState} />
      <input type="hidden" name="next" value={next} />
      <div key={loginKey} className="u-stack">
        <FormField
          name="email"
          label="Super Admin Email"
          type="email"
          autoComplete="username"
          state={loginState}
          required
        />
      </div>
      <div className="form-check my-3">
        <input type="checkbox" name="remember" id="sa-remember" className="form-check-input" />
        <label htmlFor="sa-remember" className="form-check-label">
          Keep me signed in
        </label>
      </div>
      <SubmitButton className="w-100">
        <i className="bi bi-shield-lock me-2" aria-hidden="true" />
        Send OTP
      </SubmitButton>
    </form>
  );
}
