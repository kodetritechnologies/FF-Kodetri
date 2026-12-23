import type { Metadata } from "next";
import { requireStore } from "@/lib/store/site";
import { ResetForm } from "../auth-forms";
import { AuthCard } from "../shell";

export const metadata: Metadata = { title: "Choose a New Password", robots: { index: false, follow: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireStore();
  const token = (await searchParams).token ?? "";
  return <AuthCard title="Choose a New Password">{/^[\w-]{20,100}$/.test(token) ? <ResetForm token={token} /> : <div className="alert alert-warning mb-0">This link is not complete. Please use the link from the email again.</div>}</AuthCard>;
}
