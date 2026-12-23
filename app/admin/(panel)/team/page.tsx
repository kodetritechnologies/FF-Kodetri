import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Flash, PageHeader } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { Admin } from "@/models/Admin";
import { Role } from "@/models/Role";
import {
  changeRoleAction,
  removeMemberAction,
  resendInviteAction,
  setStatusAction,
} from "./actions";
import { InviteForm } from "./invite-form";

export const metadata: Metadata = { title: "Team" };

const MESSAGES: Record<string, string> = {
  forbidden: "You do not have permission to do that.",
  not_found: "That team member no longer exists.",
  primary: "The main admin account cannot be changed here.",
  self: "You cannot change your own access. Ask another admin.",
  role: "That role cannot be assigned.",
  invited: "This person has not accepted the invitation yet.",
  not_invited: "This person has already joined.",
  role_changed: "Role updated.",
  activated: "Team member activated.",
  deactivated: "Team member deactivated and signed out everywhere.",
  invite_sent: "Invitation sent again.",
  invite_not_sent:
    "A new invitation link was created, but the email could not be sent. Check the email settings.",
  removed: "Team member removed.",
};

const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  inactive: "Inactive",
  invited: "Invited",
};

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePermission("Team", "view");
  const params = await searchParams;
  await connectDb();

  const [members, roles, site] = await Promise.all([
    Admin.find({}).sort({ is_primary: -1, created_at: 1 }).lean(),
    Role.find({}).sort({ name: 1 }).lean(),
    getSite(),
  ]);

  const roleName = new Map(roles.map((role) => [String(role._id), role.name]));
  const fullAccessRoles = new Set(roles.filter((r) => r.full_access).map((r) => String(r._id)));
  const assignable = roles
    .filter((role) => !role.full_access || admin.access.fullAccess)
    .map((role) => ({ id: String(role._id), name: role.name }));

  const canCreate = can(admin.access, "Team", "create");
  const canUpdate = can(admin.access, "Team", "update");
  const canDelete = can(admin.access, "Team", "delete");

  return (
    <>
      <PageHeader title="Team" description="People who can sign in to this admin panel." />
      <Flash params={params} messages={MESSAGES} />

      {canCreate ? (
        <div className="card mb-4">
          <div className="card-header bg-white">
            <div className="fw-semibold">Invite a team member</div>
            <div className="text-body-secondary small">They get an email with a link to choose their password.</div>
          </div>
          <div className="card-body">
            <InviteForm roles={assignable} />
          </div>
        </div>
      ) : null}

      <div className="card">
        <div className="table-responsive">
          <table className="table table-hover mb-0">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last sign-in</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const id = String(member._id);
                const isSelf = id === admin.id;
                // The main account, yourself, and (for limited admins) full-access members are read-only.
                const locked =
                  member.is_primary ||
                  isSelf ||
                  (fullAccessRoles.has(String(member.role)) && !admin.access.fullAccess);
                return (
                  <tr key={id}>
                    <td>
                      <div className="fw-semibold">
                        <Link href={`/admin/team/${id}`}>{`${member.first_name} ${member.last_name}`.trim()}</Link>
                        {isSelf ? <span className="text-body-secondary fw-normal"> (you)</span> : null}
                      </div>
                      <div className="text-body-secondary small">{member.email}</div>
                    </td>
                    <td>
                      {canUpdate && !locked ? (
                        <form action={changeRoleAction} className="d-flex align-items-center gap-2">
                          <input type="hidden" name="id" value={id} />
                          <select name="role" defaultValue={String(member.role)} className="form-select form-select-sm" style={{ width: 170 }} aria-label="Role">
                            {assignable.map((role) => (
                              <option key={role.id} value={role.id}>
                                {role.name}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className="btn btn-sm btn-outline-primary">
                            Save
                          </button>
                        </form>
                      ) : (
                        (roleName.get(String(member.role)) ?? "—")
                      )}
                    </td>
                    <td>
                      <span className={`badge ${member.status === "active" ? "bg-success" : member.status === "invited" ? "bg-info" : "bg-secondary"}`}>
                        {member.is_primary ? "Main admin" : STATUS_LABEL[member.status]}
                      </span>
                    </td>
                    <td className="text-body-secondary">{formatDateTime(member.last_login_at, site?.timezone)}</td>
                    <td>
                      {locked ? (
                        <span className="text-body-secondary">—</span>
                      ) : (
                        <div className="d-flex flex-wrap gap-2">
                          {canUpdate && member.status === "invited" ? (
                            <form action={resendInviteAction}>
                              <input type="hidden" name="id" value={id} />
                              <button type="submit" className="btn btn-sm btn-outline-primary">
                                Resend invite
                              </button>
                            </form>
                          ) : null}
                          {canUpdate && member.status !== "invited" ? (
                            <form action={setStatusAction}>
                              <input type="hidden" name="id" value={id} />
                              <input type="hidden" name="status" value={member.status === "active" ? "inactive" : "active"} />
                              <button type="submit" className="btn btn-sm btn-outline-primary">
                                {member.status === "active" ? "Deactivate" : "Activate"}
                              </button>
                            </form>
                          ) : null}
                          {canDelete ? (
                            <form action={removeMemberAction}>
                              <input type="hidden" name="id" value={id} />
                              <ConfirmButton message={`Remove ${member.email} from the team? This cannot be undone.`} confirmText="Yes, remove">
                                Remove
                              </ConfirmButton>
                            </form>
                          ) : null}
                        </div>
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
