import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { createRoleAction } from "../actions";
import { grantableModules, grantablePairs } from "../grantable";
import { RoleForm } from "../role-form";

export const metadata: Metadata = { title: "New role" };

export default async function NewRolePage() {
  const admin = await requirePermission("Role", "create");
  const modules = await grantableModules();
  return (
    <>
      <PageHeader title="New role" description="Name the role and tick what it is allowed to do." />
      <RoleForm action={createRoleAction} grantable={grantablePairs(admin, modules)}
        modules={modules} />
    </>
  );
}
