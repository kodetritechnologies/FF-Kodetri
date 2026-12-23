import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { readAgent } from "@/lib/analytics/ua";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { can, roleWithinAccess } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { ActivityLog } from "@/models/ActivityLog";
import { Admin } from "@/models/Admin";
import { LoginLog } from "@/models/LoginLog";
import { MailLog } from "@/models/MailLog";
import { Role } from "@/models/Role";
import { updateMemberAction } from "../actions";

export const metadata: Metadata = { title: "Team Member" };
export const dynamic = "force-dynamic";

const TABS = [
  { key: "activity", label: "Activity Log" },
  { key: "mail", label: "Mail Log" },
  { key: "logins", label: "Login History" },
] as const;

/** Team → a member: profile, edit, and what they did, the emails they got and their sign-ins. */
export default async function TeamMemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Team", "view");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  const query = await searchParams;
  const tab = TABS.find((item) => item.key === query.tab)?.key ?? "activity";
  await connectDb();
  const member = await Admin.findById(id).select("first_name last_name email phone role status is_primary last_login_at created_at two_factor_enabled").lean();
  if (!member) notFound();
  const [role, site] = await Promise.all([Role.findById(member.role).lean(), getSite()]);
  const timeZone = site?.timezone ?? "UTC";
  const locked = member.is_primary || id === admin.id || (role ? !roleWithinAccess(admin.access, role) : false);
  const canEdit = can(admin.access, "Team", "update") && !locked;
  const name = `${member.first_name} ${member.last_name}`.trim();

  const rows =
    tab === "activity"
      ? (await ActivityLog.find({ actor: member._id }).sort({ created_at: -1 }).limit(50).lean()).map((row) => ({ id: String(row._id), when: row.created_at, main: row.summary || row.action, side: row.module, extra: row.ip, link: row.snapshot ? `/admin/activity/${row._id}` : "" }))
      : tab === "mail"
        ? (await MailLog.find({ to: member.email }).sort({ created_at: -1 }).limit(50).lean()).map((row) => ({ id: String(row._id), when: row.created_at, main: row.subject, side: row.status, extra: row.source, link: "" }))
        : (await LoginLog.find({ admin: member._id }).sort({ created_at: -1 }).limit(50).lean()).map((row) => {
            const agent = readAgent(row.user_agent ?? "");
            return { id: String(row._id), when: row.created_at, main: row.success ? "Signed in" : `Failed: ${row.reason}`, side: row.ip, extra: `${agent.browser} · ${agent.os}`, link: "" };
          });

  return (
    <>
      <ModuleBar label={name || member.email} items={[{ href: "/admin/team", label: "All Team Members", icon: "list" }]} />
      <Flash params={query} messages={{ updated: "Member updated.", invalid: "Check the name and phone number." }} />
      <div className="row g-3">
        <div className="col-lg-4">
          <div className="card" data-testid="member-profile">
            <div className="card-header card-header-dark">Profile</div>
            <div className="card-body small u-stack">
              <div className="fs-6 fw-semibold">{name}</div>
              <div>{member.email}</div>
              <div>{member.phone || <span className="text-body-secondary">No phone</span>}</div>
              <div>
                Role: <strong>{role?.name ?? "—"}</strong> · Status: <strong>{member.is_primary ? "Main admin" : member.status}</strong>
              </div>
              <div>Two-step sign-in: {member.two_factor_enabled ? "On" : "Off"}</div>
              <div>Last sign-in: {formatDateTime(member.last_login_at, timeZone)}</div>
              <div>Member since: {formatDateTime(member.created_at, timeZone)}</div>
            </div>
          </div>
          {canEdit ? (
            <form action={updateMemberAction} className="card mt-3">
              <div className="card-header card-header-dark">Edit Member</div>
              <div className="card-body u-stack">
                <input type="hidden" name="id" value={id} />
                {(
                  [
                    ["firstName", "First name", member.first_name],
                    ["lastName", "Last name", member.last_name],
                    ["phone", "Phone", member.phone],
                  ] as const
                ).map(([field, label, value]) => (
                  <div key={field}>
                    <label htmlFor={`tm-${field}`} className="form-label small">
                      {label}
                    </label>
                    <input id={`tm-${field}`} name={field} className="form-control form-control-sm" defaultValue={value ?? ""} />
                  </div>
                ))}
                <div className="small text-body-secondary">The role and status are changed on the team list.</div>
                <button type="submit" className="btn btn-primary btn-sm align-self-start">
                  Save
                </button>
              </div>
            </form>
          ) : null}
        </div>
        <div className="col-lg-8">
          <ul className="nav nav-tabs mb-2">
            {TABS.map((item) => (
              <li key={item.key} className="nav-item">
                <Link href={`/admin/team/${id}?tab=${item.key}`} className={`nav-link ${tab === item.key ? "active" : ""}`}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="card">
            <ul className="list-group list-group-flush" data-testid="member-rows">
              {rows.map((row) => (
                <li key={row.id} className="list-group-item small d-flex justify-content-between gap-3">
                  <span>
                    {row.link ? <Link href={row.link}>{row.main}</Link> : row.main}
                    <span className="text-body-secondary"> · {row.side}</span>
                    {row.extra ? <span className="text-body-secondary"> · {row.extra}</span> : null}
                  </span>
                  <span className="text-nowrap text-body-secondary">{formatDateTime(row.when, timeZone)}</span>
                </li>
              ))}
              {!rows.length ? <li className="list-group-item small text-body-secondary">Nothing yet.</li> : null}
            </ul>
            {tab === "activity" && rows.length ? (
              <div className="card-footer bg-white small">
                <Link href={`/admin/activity?actor=${id}`}>All activity of this member</Link>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}
