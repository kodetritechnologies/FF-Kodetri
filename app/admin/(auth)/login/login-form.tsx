"use client";

import Link from "next/link";
import { FormField, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { requestLoginCodeAction } from "@/lib/auth/login-steps";

export function LoginForm({ next, registerHref }: { next: string; registerHref?: string }) {
  const [state, action, fieldsKey] = useFormAction(requestLoginCodeAction);
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      <div key={fieldsKey} className="u-stack">
        <FormField
          name="email"
          label="Email Address"
          type="email"
          autoComplete="username"
          state={state}
          required
        />
      </div>
      <div className="form-check my-3">
        <input type="checkbox" name="remember" id="remember" className="form-check-input" />
        <label htmlFor="remember" className="form-check-label">
          Keep me signed in
        </label>
      </div>
      <SubmitButton className="w-100">
        <i className="bi bi-shield-lock me-2" aria-hidden="true" />
        Send OTP
      </SubmitButton>
      {registerHref ? (
        <div className="text-center small mt-3">
          New website? <Link href={registerHref}>Create one</Link>
        </div>
      ) : null}
    </form>
  );
}
