"use client";

import Link from "next/link";
import { useState } from "react";
import { CodeBoxes } from "@/components/admin/code-boxes";
import { FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { verifyTwoFactorAction } from "@/lib/auth/login-steps";

export function TwoFactorForm() {
  const [state, action, fieldsKey, pending] = useFormAction(verifyTwoFactorAction);
  const [backup, setBackup] = useState(false);
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <p className="text-center text-body-secondary">
        {backup ? "Enter one of the backup codes you saved when you turned on two-factor authentication." : "Enter the 6-digit code from your authenticator app."}
      </p>
      <div key={`${fieldsKey}-${backup}`}>
        {backup ? (
          <input name="code" className="form-control text-center fs-5 my-3" placeholder="xxxx-xxxx" autoComplete="off" aria-label="Backup code" autoFocus />
        ) : (
          <CodeBoxes autoSubmit={false} />
        )}
      </div>
      <div className="form-check mb-3">
        <input type="checkbox" name="trust" id="trust" className="form-check-input" />
        <label htmlFor="trust" className="form-check-label">
          Remember this device for 30 days
        </label>
      </div>
      <SubmitButton className="w-100">{pending ? "Verifying..." : "Verify"}</SubmitButton>
      <div className="text-center mt-3 small">
        <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setBackup((value) => !value)}>
          {backup ? "Use the authenticator app instead" : "Use a backup code instead"}
        </button>
      </div>
      <div className="text-center mt-2">
        <Link href="/admin/login">Back to Login</Link>
      </div>
    </form>
  );
}
