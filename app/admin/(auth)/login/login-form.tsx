"use client";

import Link from "next/link";
import { FormField, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { loginAction } from "@/lib/auth/actions";

export function LoginForm({ next, registerHref }: { next: string; registerHref?: string }) {
  const [state, action, fieldsKey] = useFormAction(loginAction);
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      <div key={fieldsKey} className="u-stack">
        <FormField name="email" label="Email" type="email" autoComplete="username" state={state} required />
        <FormField name="password" label="Password" type="password" autoComplete="current-password" state={state} required />
      </div>
      <div className="d-flex align-items-center justify-content-between my-3">
        <div className="form-check mb-0">
          <input type="checkbox" name="remember" id="remember" className="form-check-input" />
          <label htmlFor="remember" className="form-check-label">
            Keep me signed in
          </label>
        </div>
        <Link href="/admin/forgot-password">Forgot password?</Link>
      </div>
      <SubmitButton className="w-100">Sign in</SubmitButton>
      <div className="text-center text-body-secondary small my-3">or</div>
      <Link href={`/admin/login/code${next !== "/admin" ? `?next=${encodeURIComponent(next)}` : ""}`} className="btn btn-outline-primary w-100">
        <i className="bi bi-envelope me-2" aria-hidden="true" />
        Sign in with an email code
      </Link>
      {registerHref ? (
        <div className="text-center small mt-3">
          New website? <Link href={registerHref}>Create one</Link>
        </div>
      ) : null}
    </form>
  );
}
