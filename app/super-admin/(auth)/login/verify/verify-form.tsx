"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CodeBoxes } from "@/components/admin/code-boxes";
import { FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { resendSuperAdminLoginOtpAction, verifySuperAdminLoginOtpAction } from "../actions";

const RESEND_SECONDS = 60;

export function SuperAdminOtpVerifyForm({ email }: { email: string }) {
  const [state, action, fieldsKey, pending] = useFormAction(verifySuperAdminLoginOtpAction);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    const result = await resendSuperAdminLoginOtpAction();
    setNotice({ ok: result.ok, text: result.message });
    if (result.ok) setWait(RESEND_SECONDS);
  }

  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {notice ? <div className={`alert ${notice.ok ? "alert-success" : "alert-warning"}`}>{notice.text}</div> : null}
      <p className="text-center mb-0">
        Enter the 6-digit OTP for <strong>{email}</strong>
      </p>
      <div key={fieldsKey}>
        <CodeBoxes />
      </div>
      <SubmitButton className="w-100">{pending ? "Verifying..." : "Verify OTP & Sign in"}</SubmitButton>
      <div className="text-center small mt-3">
        Didn&apos;t receive the OTP?{" "}
        {wait > 0 ? (
          <span className="text-body-secondary">Resend in {wait}s</span>
        ) : (
          <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={resend}>
            Resend OTP
          </button>
        )}
      </div>
      <div className="text-center mt-2">
        <Link href="/super-admin/login">Back to Login</Link>
      </div>
    </form>
  );
}
