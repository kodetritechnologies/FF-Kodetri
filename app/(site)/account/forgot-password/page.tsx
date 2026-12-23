import type { Metadata } from "next";
import { requireStore } from "@/lib/store/site";
import { ForgotForm } from "../auth-forms";
import { AuthCard } from "../shell";

export const metadata: Metadata = { title: "Forgot Password", robots: { index: false, follow: false } };

export default async function ForgotPasswordPage() {
  await requireStore();
  return (
    <AuthCard title="Forgot Password">
      <p className="small text-body-secondary">Enter the email address of your account and we will send you a link to choose a new password.</p>
      <ForgotForm />
    </AuthCard>
  );
}
