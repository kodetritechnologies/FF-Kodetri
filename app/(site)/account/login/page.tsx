import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { authMethod, currentCustomer, isLocalAuthEnvironment } from "@/lib/store/customer-auth";
import { requireStore } from "@/lib/store/site";
import { LoginForm } from "../auth-forms";
import { AuthCard } from "../shell";

export const metadata: Metadata = { title: "Sign In", robots: { index: false, follow: false } };

export default async function CustomerLoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireStore();
  const params = await searchParams;
  // Only pages of this site: no "//" or "/\" (another address), no admin pages.
  const wanted = typeof params.next === "string" ? params.next : "";
  const next = /^\/(?!\/)[\w\-./?=&%]*$/.test(wanted) && !wanted.startsWith("/admin") ? wanted : "/account";
  if (await currentCustomer()) redirect(next);
  const [method, isLocalOtp] = await Promise.all([authMethod(), isLocalAuthEnvironment()]);
  return (
    <AuthCard title={method === "email_password" ? "Sign In" : "Sign In / Register"}>
      <LoginForm method={method} next={next} who={params.who ?? ""} sent={params.sent === "1"} isLocalOtp={isLocalOtp} />
    </AuthCard>
  );
}
