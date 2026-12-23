"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CodeBoxes } from "@/components/admin/code-boxes";
import { FormField, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { requestLoginCodeAction, resendLoginCodeAction, verifyLoginCodeAction } from "@/lib/auth/login-steps";

export function CodeRequestForm({ next }: { next: string }) {
  const [state, action, fieldsKey] = useFormAction(requestLoginCodeAction);
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      <div key={fieldsKey} className="u-stack">
        <FormField name="email" label="Email Address" type="email" autoComplete="username" state={state} required />
      </div>
      <div className="form-check my-3">
        <input type="checkbox" name="remember" id="remember" className="form-check-input" />
        <label htmlFor="remember" className="form-check-label">
          Keep me signed in
        </label>
      </div>
      <SubmitButton className="w-100">Send me a code</SubmitButton>
      <div className="text-center mt-3">
        <Link href="/admin/login">Sign in with your password</Link>
      </div>
    </form>
  );
}

const RESEND_SECONDS = 60;

export function CodeVerifyForm({ email }: { email: string }) {
  const [state, action, fieldsKey, pending] = useFormAction(verifyLoginCodeAction);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    const result = await resendLoginCodeAction();
    setNotice({ ok: result.ok, text: result.message });
    if (result.ok) setWait(RESEND_SECONDS);
  }

  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {notice ? <div className={`alert ${notice.ok ? "alert-success" : "alert-warning"}`}>{notice.text}</div> : null}
      <p className="text-center mb-0">
        Enter the code sent to <strong>{email}</strong>
      </p>
      <div key={fieldsKey}>
        <CodeBoxes />
      </div>
      <SubmitButton className="w-100">{pending ? "Verifying..." : "Verify & Login"}</SubmitButton>
      <div className="text-center small mt-3">
        Didn&apos;t receive the code?{" "}
        {wait > 0 ? (
          <span className="text-body-secondary">Resend in {wait}s</span>
        ) : (
          <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={resend}>
            Resend
          </button>
        )}
      </div>
      <div className="text-center mt-2">
        <Link href="/admin/login">Back to Login</Link>
      </div>
    </form>
  );
}
