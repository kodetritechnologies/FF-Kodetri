import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Flash, PageHeader } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { MODULES, can } from "@/lib/permissions";
import { Admin } from "@/models/Admin";
import { Role } from "@/models/Role";
import { deleteRoleAction, duplicateRoleAction } from "./actions";

export const metadata: Metadata = { title: "Roles" };

const MESSAGES: Record<string, string> = {
  forbidden: "You do not have permission to do that.",
  not_found: "That role no longer exists.",
  system: "The built-in role cannot be deleted.",
  in_use: "This role is assigned to team members. Give them another role first.",
  created: "Role created.",
  updated: "Role updated.",
  deleted: "Role deleted.",
  system_copy: "The built-in role cannot be copied.",
  too_strong: "This role has permissions you do not have, so you cannot copy it.",
};

export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePermission("Role", "view");
  const params = await searchParams;
  await connectDb();

  const [roles, usage] = await Promise.all([
    Role.find({}).sort({ is_system: -1, name: 1 }).lean(),
    Admin.aggregate<{ _id: unknown; count: number }>([
      { $group: { _id: "$role", count: { $sum: 1 } } },
    ]),
  ]);
  const members = new Map(usage.map((row) => [String(row._id), row.count]));

  return (
    <>
      <PageHeader
        title="Roles"
        description="A role decides what a team member can see and do."
        action={
          can(admin.access, "Role", "create") ? (
            <Link href="/admin/roles/new" className="btn btn-primary">
              <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Add New
            </Link>
          ) : null
        }
      />
      <Flash params={params} messages={MESSAGES} />

      <div className="card">
        <div className="table-responsive">
          <table className="table table-hover mb-0">
            <thead>
              <tr>
                <th>Role</th>
                <th>Access</th>
                <th>Members</th>
                <th style={{ width: "12%" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {roles.map((role) => {
                const id = String(role._id);
                const permissions = (role.permissions ?? {}) as unknown as Record<string, { view?: boolean }>;
                const visible = MODULES.filter((mod) => permissions[mod.key]?.view).length;
                const editable = !role.is_system && id !== admin.roleId;
                return (
                  <tr key={id}>
                    <td>
                      <div className="fw-semibold">
                        {role.name} {role.is_system ? <span className="badge bg-secondary">Built-in</span> : null}
                      </div>
                      <div className="text-body-secondary small">{role.description}</div>
                    </td>
                    <td>{role.full_access ? "Everything" : `${visible} of ${MODULES.length} modules`}</td>
                    <td>{members.get(id) ?? 0}</td>
                    <td>
                      {editable ? (
                        <div className="d-flex gap-2">
                          {can(admin.access, "Role", "update") ? (
                            <Link href={`/admin/roles/${id}`} className="btn btn-sm btn-ghost-primary" title="Edit Role" aria-label="Edit Role">
                              <i className="bi bi-pencil" aria-hidden="true" />
                            </Link>
                          ) : null}
                          {can(admin.access, "Role", "create") ? (
                            <form action={duplicateRoleAction}>
                              <input type="hidden" name="id" value={id} />
                              <button type="submit" className="btn btn-sm btn-ghost-secondary" title="Duplicate Role" aria-label="Duplicate Role">
                                <i className="bi bi-copy" aria-hidden="true" />
                              </button>
                            </form>
                          ) : null}
                          {can(admin.access, "Role", "delete") ? (
                            <form action={deleteRoleAction}>
                              <input type="hidden" name="id" value={id} />
                              <ConfirmButton message={`Delete the role "${role.name}"? This cannot be undone.`} className="btn btn-sm btn-ghost-danger" ariaLabel="Delete Role">
                                <i className="bi bi-trash" aria-hidden="true" />
                              </ConfirmButton>
                            </form>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-body-secondary">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
