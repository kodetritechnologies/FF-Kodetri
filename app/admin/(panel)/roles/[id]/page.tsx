import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Flash, PageHeader } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import type { PermissionSet } from "@/lib/permissions";
import { Role } from "@/models/Role";
import { updateRoleAction } from "../actions";
import { grantableModules, grantablePairs } from "../grantable";
import { RoleForm } from "../role-form";

export const metadata: Metadata = { title: "Edit role" };

export default async function EditRolePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Role", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const role = await Role.findById(id).lean();
  if (!role) notFound();
  if (role.is_system) redirect("/admin/roles?error=system");
  if (id === admin.roleId) redirect("/admin/roles?error=forbidden");

  // JSON round trip turns the stored map into plain objects that can cross to the browser.
  const permissions = JSON.parse(JSON.stringify(role.permissions ?? {})) as Record<
    string,
    Partial<PermissionSet>
  >;

  const modules = await grantableModules();
  return (
    <>
      <PageHeader title={`Edit role: ${role.name}`} />
      <Flash params={await searchParams} messages={{ duplicated: "Role duplicated. Rename it and change its permissions, then save." }} />
      <RoleForm
        action={updateRoleAction}
        grantable={grantablePairs(admin, modules)}
        modules={modules}
        role={{ id, name: role.name, description: role.description, permissions }}
      />
    </>
  );
}
