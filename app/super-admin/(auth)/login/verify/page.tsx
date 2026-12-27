import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { readChallenge } from "@/lib/auth/challenge";
import { getCurrentSuperAdmin } from "@/lib/platform/auth";
import { SuperAdminOtpVerifyForm } from "./verify-form";

export const metadata: Metadata = { title: "Verify Super Admin OTP" };
export const dynamic = "force-dynamic";

export default async function SuperAdminLoginVerifyPage() {
  if (await getCurrentSuperAdmin()) redirect("/super-admin");

  const challenge = await readChallenge("super_admin_code");
  return (
    <div className="card shadow">
      <div className="card-body p-4">
        <h1 className="h4 mb-3 text-center">Verify OTP</h1>
        {challenge ? (
          <SuperAdminOtpVerifyForm email={challenge.who} />
        ) : (
          <>
            <div className="alert alert-warning">Session expired, please sign in again.</div>
            <Link href="/super-admin/login" className="btn btn-primary w-100">
              Back to Login
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
