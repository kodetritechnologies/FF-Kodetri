import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth/current";
import { CodeRequestForm } from "./code-forms";

export const metadata: Metadata = { title: "Sign in with a code" };

export default async function LoginCodePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (await getCurrentAdmin()) redirect("/admin");
  const params = await searchParams;
  return (
    <div className="card shadow">
      <div className="card-body p-4">
        <h1 className="h4 mb-1">Sign in with a code</h1>
        <p className="text-body-secondary">We email you a 6-digit code. No password needed.</p>
        <CodeRequestForm next={typeof params.next === "string" ? params.next : "/admin"} />
      </div>
    </div>
  );
}
