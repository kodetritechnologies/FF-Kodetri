import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth/current";
import { readChallenge } from "@/lib/auth/challenge";
import { CodeVerifyForm } from "../code-forms";

export const metadata: Metadata = {
  title: { absolute: "Verify Sign-In OTP | Kodetri" },
  description: "Enter the 6-digit OTP sent to your email to open your Website Admin dashboard.",
  robots: { index: false, follow: false },
};

export default async function LoginCodeVerifyPage() {
  if (await getCurrentAdmin()) redirect("/admin");
  const challenge = await readChallenge("admin_code");
  return (
    <div className="card shadow">
      <div className="card-body p-4">
        <h1 className="h4 mb-3 text-center">Verify OTP</h1>
        {challenge ? (
          <CodeVerifyForm email={challenge.who} />
        ) : (
          <>
            <div className="alert alert-warning">Session expired, please login again.</div>
            <Link href="/admin/login" className="btn btn-primary w-100">
              Back to Login
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
