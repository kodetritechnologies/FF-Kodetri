"use client";

import Link from "next/link";
import { CodeBoxes } from "@/components/admin/code-boxes";
import { useState } from "react";
import { FieldNote, FormMessage, SubmitButton, keptValue, useFormAction } from "@/components/admin/form";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";
import type { RegisterField } from "@/lib/store/register-form-def";
import { ExtraFields } from "./extra-fields";
import { forgotAction, loginAction, registerAction, resetAction } from "./actions";

type Method = "email_password" | "email_otp" | "mobile_otp";

export function LoginForm({ method, next, who: initialWho, sent, isLocalOtp = false }: { method: Method; next: string; who: string; sent: boolean; isLocalOtp?: boolean }) {
  const [state, action, fieldsKey] = useFormAction(loginAction);
  const [who, setWho] = useState(initialWho);
  // Once a code was asked for, the code box stays (also after a wrong code).
  const codeStep = method !== "email_password" && (sent || state.ok === true || state.values?.code !== undefined);
  return (
    <form action={action} noValidate className="u-stack" key={fieldsKey}>
      <FormMessage state={state} />
      {sent && !state.ok && !state.error ? (
        <AutoDismissAlert className="alert alert-success small" clearUrlParams>
          {isLocalOtp ? "Local dev OTP is 123456. Enter it below to sign in." : "A 6-digit code is on its way. Enter it below."}
        </AutoDismissAlert>
      ) : null}
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="who" className="form-label">
          {method === "mobile_otp" ? "Mobile number" : "Email address"}
        </label>
        <input id="who" name="who" className="form-control" autoComplete={method === "mobile_otp" ? "tel" : "email"} inputMode={method === "mobile_otp" ? "tel" : "email"} placeholder={method === "mobile_otp" ? "+91 98123 45678" : "you@example.com"} value={who} onChange={(event) => setWho(event.target.value)} />
        <FieldNote state={state} name="who" />
      </div>
      {method === "email_password" ? (
        <div>
          <div className="d-flex justify-content-between">
            <label htmlFor="password" className="form-label">
              Password
            </label>
            <Link href="/account/forgot-password" className="small">
              Forgot password?
            </Link>
          </div>
          <input id="password" name="password" type="password" className="form-control" autoComplete="current-password" />
        </div>
      ) : codeStep ? (
        <div>
          <label className="form-label d-block text-center">6-digit code</label>
          {isLocalOtp ? (
            <div className="small fw-semibold text-success text-center mb-1">Local Mode OTP: 123456</div>
          ) : null}
          <CodeBoxes name="code" autoSubmit />
          <div className="form-text text-center">Did not get it? Send the form with empty boxes to resend OTP.</div>
        </div>
      ) : null}
      {method !== "email_password" && !codeStep ? (
        <div className="form-text">First time here? Entering your {method === "mobile_otp" ? "mobile number" : "email"} automatically creates your account.</div>
      ) : null}
      <SubmitButton>{method === "email_password" ? "Sign In" : codeStep ? "Verify & Continue" : "Send Code"}</SubmitButton>
      {method === "email_password" ? (
        <div className="text-center small">
          New here? <Link href={`/account/register${next !== "/account" ? `?next=${encodeURIComponent(next)}` : ""}`}>Create an account</Link>
        </div>
      ) : null}
    </form>
  );
}

export function RegisterForm({ method, next, fields = [] }: { method: Method; next: string; fields?: RegisterField[] }) {
  const [state, action, fieldsKey] = useFormAction(registerAction);
  const kept = (name: string) => keptValue(state, name, "");
  return (
    <form action={action} noValidate className="u-stack" key={fieldsKey}>
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="name" className="form-label">
          Full name
        </label>
        <input id="name" name="name" className="form-control" autoComplete="name" defaultValue={kept("name")} />
      </div>
      {method !== "mobile_otp" ? (
        <div>
          <label htmlFor="email" className="form-label">
            Email address
          </label>
          <input id="email" name="email" type="email" className="form-control" autoComplete="email" defaultValue={kept("email")} />
        </div>
      ) : null}
      <div>
        <label htmlFor="phone" className="form-label">
          Mobile number {method === "mobile_otp" ? "" : <span className="text-body-secondary small">(optional)</span>}
        </label>
        <input id="phone" name="phone" className="form-control" autoComplete="tel" placeholder="+91 98123 45678" defaultValue={kept("phone")} />
      </div>
      {method === "email_password" ? (
        <>
          <div>
            <label htmlFor="password" className="form-label">
              Password
            </label>
            <input id="password" name="password" type="password" className="form-control" autoComplete="new-password" />
            <div className="form-text">At least 8 characters.</div>
          </div>
          <div>
            <label htmlFor="confirm" className="form-label">
              Confirm password
            </label>
            <input id="confirm" name="confirm" type="password" className="form-control" autoComplete="new-password" />
            <FieldNote state={state} name="confirm" />
          </div>
        </>
      ) : null}
      <ExtraFields fields={fields} state={state} />
      <div className="form-check">
        <input className="form-check-input" type="checkbox" id="marketing" name="marketing" />
        <label className="form-check-label small" htmlFor="marketing">
          Send me offers and news
        </label>
      </div>
      <SubmitButton>Create Account</SubmitButton>
      <div className="text-center small">
        Already have an account? <Link href={`/account/login${next !== "/account" ? `?next=${encodeURIComponent(next)}` : ""}`}>Sign in</Link>
      </div>
    </form>
  );
}

export function ForgotForm() {
  const [state, action] = useFormAction(forgotAction);
  return (
    <form action={action} noValidate className="u-stack">
      <FormMessage state={state} />
      <div>
        <label htmlFor="email" className="form-label">
          Email address
        </label>
        <input id="email" name="email" type="email" className="form-control" autoComplete="email" />
      </div>
      <SubmitButton>Send Reset Link</SubmitButton>
      <Link href="/account/login" className="small text-center">
        Back to sign in
      </Link>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useFormAction(resetAction);
  return (
    <form action={action} noValidate className="u-stack">
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      <div>
        <label htmlFor="password" className="form-label">
          New password
        </label>
        <input id="password" name="password" type="password" className="form-control" autoComplete="new-password" />
      </div>
      <div>
        <label htmlFor="confirm" className="form-label">
          Confirm new password
        </label>
        <input id="confirm" name="confirm" type="password" className="form-control" autoComplete="new-password" />
        <FieldNote state={state} name="confirm" />
      </div>
      <SubmitButton>Save New Password</SubmitButton>
    </form>
  );
}
