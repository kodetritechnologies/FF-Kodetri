import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { credentialViews } from "@/lib/credentials";
import { can } from "@/lib/permissions";
import { CredentialsForms } from "./credentials-forms";

export const metadata: Metadata = { title: "Credentials Setting" };
export const dynamic = "force-dynamic";

export default async function CredentialsPage() {
  const admin = await requirePermission("Setting", "view");
  return (
    <CredentialsForms
      views={await credentialViews()}
      readOnly={!can(admin.access, "Setting", "update")}
    />
  );
}
