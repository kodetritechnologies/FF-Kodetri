import type { Metadata } from "next";
import Link from "next/link";
import { readChallenge } from "@/lib/auth/challenge";
import { CodeVerifyForm } from "../code-forms";

export const metadata: Metadata = { title: "Verification Code" };

export default async function LoginCodeVerifyPage() {
  const challenge = await readChallenge("admin_code");
  return (
    <div className="card shadow">
      <div className="card-body p-4">
        <h1 className="h4 mb-3 text-center">Verification Code</h1>
        {challenge ? (
          <CodeVerifyForm email={challenge.who} />
        ) : (
          <>
            <div className="alert alert-warning">Session expired, please login again.</div>
            <Link href="/admin/login/code" className="btn btn-primary w-100">
              Back to Login
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
