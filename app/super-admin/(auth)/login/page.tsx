import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connectDb } from "@/lib/db";
import { getCurrentSuperAdmin } from "@/lib/platform/auth";
import { ensurePlatformBootstrapped } from "@/lib/platform/bootstrap";
import { SuperAdmin } from "@/models/SuperAdmin";
import { SuperAdminLoginForm } from "./login-form";

export const metadata: Metadata = { title: "Super Admin Sign in" };
export const dynamic = "force-dynamic";

export default async function SuperAdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensurePlatformBootstrapped();
  if (await getCurrentSuperAdmin()) redirect("/super-admin");

  await connectDb();
  const needsSetup = (await SuperAdmin.countDocuments({})) === 0;
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/super-admin";

  return (
    <div className="card shadow">
      <div className="card-body p-4">
        <h1 className="h4 mb-1">{needsSetup ? "Create Super Admin" : "Super Admin sign in"}</h1>
        <p className="text-body-secondary">
          {needsSetup
            ? "Set up the platform Super Admin account to manage all admins and websites."
            : "Sign in to manage all admins, websites, domains, and themes."}
        </p>
        <SuperAdminLoginForm next={next} needsSetup={needsSetup} />
      </div>
    </div>
  );
}
