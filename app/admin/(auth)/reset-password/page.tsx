import type { Metadata } from "next";
import Link from "next/link";
import { SetPasswordForm } from "@/components/admin/set-password-form";
import { resetPasswordAction } from "@/lib/auth/actions";

export const metadata: Metadata = {
  title: { absolute: "Set New Admin Password | Kodetri" },
  description: "Choose a new password for your Website Admin account.",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  return (
    <div className="card shadow">
      <div className="card-body p-4">
        <h1 className="h4 mb-1">Set a new password</h1>
        <p className="text-body-secondary">Choose a new password for your admin account.</p>
        {token ? (
          <SetPasswordForm token={token} action={resetPasswordAction} submitLabel="Change password" />
        ) : (
          <div className="alert alert-danger" role="alert">
            This reset link is missing or incomplete. Please request a new one.
          </div>
        )}
        <p className="text-center mt-3 mb-0">
          <Link href="/admin/login">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
