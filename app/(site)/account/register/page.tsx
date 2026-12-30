import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { authMethod, currentCustomer } from "@/lib/store/customer-auth";
import { getRegisterFields } from "@/lib/store/register-form";
import { requireStore } from "@/lib/store/site";
import { RegisterForm } from "../auth-forms";
import { AuthCard } from "../shell";

export const metadata: Metadata = { title: "Create Account", robots: { index: false, follow: false } };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireStore();
  if (await currentCustomer()) redirect("/account");
  const next = (await searchParams).next ?? "/account";
  const safeNext = typeof next === "string" && /^\/(?!\/)[\w\-./?=&%]*$/.test(next) ? next : "/account";
  const method = await authMethod();
  if (method !== "email_password") {
    redirect(safeNext !== "/account" ? `/account/login?next=${encodeURIComponent(safeNext)}` : "/account/login");
  }
  return (
    <AuthCard title="Create Account">
      <RegisterForm method={method} fields={await getRegisterFields()} next={safeNext} />
    </AuthCard>
  );
}
