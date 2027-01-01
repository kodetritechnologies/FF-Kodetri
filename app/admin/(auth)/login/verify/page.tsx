import type { Metadata } from "next";
import Link from "next/link";
import { readChallenge } from "@/lib/auth/challenge";
import { TwoFactorForm } from "./two-factor-form";

export const metadata: Metadata = {
  title: { absolute: "Two-Factor Verification | Kodetri" },
  description: "Complete two-factor verification to open your Website Admin dashboard.",
  robots: { index: false, follow: false },
};

export default async function TwoFactorPage() {
  const challenge = await readChallenge("admin_2fa");
  return (
    <div className="card shadow">
      <div className="card-body p-4">
        <h1 className="h4 mb-1 text-center">
          <i className="bi bi-shield-lock me-2" aria-hidden="true" />
          Two-Factor Authentication
        </h1>
        {challenge ? (
          <TwoFactorForm />
        ) : (
          <>
            <div className="alert alert-warning mt-3">Verification session expired. Please sign in again.</div>
            <Link href="/admin/login" className="btn btn-primary w-100">
              Back to Login
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
