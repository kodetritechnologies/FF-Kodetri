import type { Metadata } from "next";
import Link from "next/link";
import { SetPasswordForm } from "@/components/admin/set-password-form";
import { acceptInviteAction } from "@/lib/auth/actions";

export const metadata: Metadata = {
  title: { absolute: "Activate Team Account | Kodetri" },
  description: "Set a password to accept your team invite and manage the website.",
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
        <h1 className="h4 mb-1">Join the team</h1>
        <p className="text-body-secondary">Choose a password to activate your admin account.</p>
        {token ? (
          <SetPasswordForm token={token} action={acceptInviteAction} submitLabel="Activate account" />
        ) : (
          <div className="alert alert-danger" role="alert">
            This invitation link is missing or incomplete. Ask for a new one.
          </div>
        )}
        <p className="text-center mt-3 mb-0">
          <Link href="/admin/login">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
