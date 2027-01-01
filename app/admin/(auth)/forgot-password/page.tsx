import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = {
  title: { absolute: "Reset Admin Password | Kodetri" },
  description: "Request a password reset email for your Website Admin account.",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <div className="card shadow">
      <div className="card-body p-4">
        <h1 className="h4 mb-1">Forgot password</h1>
        <p className="text-body-secondary">Enter your email and we will send you a link to set a new password.</p>
        <ForgotForm />
        <p className="text-center mt-3 mb-0">
          <Link href="/admin/login">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
