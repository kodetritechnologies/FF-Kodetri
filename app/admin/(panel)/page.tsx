import type { Metadata } from "next";
import { mailConfig } from "@/lib/credentials";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { getContentStats, getDashboardStats } from "@/lib/admin/dashboard";
import { requireAdmin } from "@/lib/auth/current";
import { getEnv } from "@/lib/config/env";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { analyticsSummary } from "@/lib/analytics/stats";

export const metadata: Metadata = { title: "Dashboard" };

function Stat({
  label,
  value,
  hint,
  href,
  icon,
  tone,
}: {
  label: string;
  value: string | number;
  hint?: string;
  href?: string;
  icon: string;
  tone: string;
}) {
  const body = (
    <div className="card h-100">
      <div className="card-body d-flex align-items-center gap-3">
        <div className={`rounded p-3 text-white bg-${tone}`}>
          <i className={`bi bi-${icon} fs-4`} aria-hidden="true" />
        </div>
        <div>
          <div className="fs-4 fw-semibold lh-1">{value}</div>
          <div className="text-body-secondary text-uppercase fw-semibold small mt-1">{label}</div>
          {hint ? <div className="text-body-secondary small">{hint}</div> : null}
        </div>
      </div>
    </div>
  );
  return (
    <div className="col-sm-6 col-xl-3">
      {href ? (
        <Link href={href} className="text-decoration-none text-reset d-block h-100">
          {body}
        </Link>
      ) : (
        body
      )}
    </div>
  );
}

// Content and sales figures join this page as their modules are built.
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const [site, params] = await Promise.all([getSite(), searchParams]);
  const seeActivity = can(admin.access, "ActivityLog", "view");
  const env = getEnv();
  const { members, invited, roles, languages, failedLogins, activity } =
    await getDashboardStats(seeActivity);
  const content = await getContentStats({
    pages: can(admin.access, "Page", "view"),
    blogs: can(admin.access, "Blog", "view"),
    inquiries: can(admin.access, "Inquiry", "view"),
    tickets: can(admin.access, "SupportTicket", "view"),
  });
  const traffic = can(admin.access, "Analytics", "view") ? await analyticsSummary(site?.timezone ?? "UTC") : null;
  const showContent = [content.pages, content.blogs, content.inquiries, content.tickets].some(
    (value) => value !== null,
  );

  const todo: Array<{ text: string; href: string }> = [];
  const smtp = await mailConfig(env);
  if (!smtp.host || !smtp.fromAddress) {
    todo.push({
      text: "Email is not set up, so password reset and invitation emails cannot be sent.",
      href: "/admin/settings?tab=email",
    });
  }
  if (!env.REDIS_ENABLED) {
    todo.push({
      text: "Redis is switched off, so background jobs and scheduled tasks will not run.",
      href: "/admin/settings",
    });
  }

  return (
    <>
      <PageHeader
        title={`Welcome, ${admin.firstName}`}
        description={`${site?.name ?? "Your website"} · ${site?.type === "ecommerce" ? "E-commerce" : "Informative"} website`}
      />
      {params.denied === "1" ? (
        <div className="alert alert-danger" role="alert">
          You do not have permission to open that page.
        </div>
      ) : null}

      {todo.length > 0 && can(admin.access, "Setting", "view") ? (
        <div className="alert alert-warning" role="alert">
          <ul className="mb-0 ps-3">
            {todo.map((item) => (
              <li key={item.text}>
                {item.text} <Link href={item.href}>Open settings</Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {traffic ? (
        <div className="row g-3 mb-3">
          <Stat label="Live Visitors" value={traffic.live} hint="On the website right now" href="/admin/live-traffic" icon="broadcast" tone="success" />
          <Stat label="Visitors Today" value={traffic.today} hint={`${traffic.views} page views`} href="/admin/traffic-analytics?preset=today" icon="people" tone="info" />
          <Stat label="Event Traffic" value={traffic.events} hint="Inquiries & submissions today" href="/admin/traffic-analytics?preset=today" icon="lightning-charge" tone="warning" />
        </div>
      ) : null}

      {showContent ? (
        <div className="row g-3 mb-3">
          {content.pages !== null ? (
            <Stat
              label="Pages"
              value={content.pages}
              href="/admin/pages"
              icon="file-earmark-text"
              tone="primary"
            />
          ) : null}
          {content.blogs !== null ? (
            <Stat
              label="Blogs"
              value={content.blogs}
              href="/admin/blogs"
              icon="journal-text"
              tone="success"
            />
          ) : null}
          {content.inquiries !== null ? (
            <Stat
              label="Total Inquiries"
              value={content.inquiries}
              hint={`${content.newInquiries} new`}
              href="/admin/inquiry"
              icon="envelope-open"
              tone="info"
            />
          ) : null}
          {content.tickets !== null ? (
            <Stat
              label="Support Tickets"
              value={content.tickets}
              hint={`${content.openTickets} open`}
              href="/admin/support-tickets"
              icon="life-preserver"
              tone="warning"
            />
          ) : null}
        </div>
      ) : null}

      <div className="row g-3">
        <Stat
          label="Team members"
          value={members}
          hint={invited ? `${invited} invitation${invited === 1 ? "" : "s"} waiting` : undefined}
          href={can(admin.access, "Team", "view") ? "/admin/team" : undefined}
          icon="people"
          tone="primary"
        />
        <Stat
          label="Roles"
          value={roles}
          href={can(admin.access, "Role", "view") ? "/admin/roles" : undefined}
          icon="shield-check"
          tone="info"
        />
        <Stat
          label="Languages"
          value={languages}
          hint={`Default: ${site?.defaultLanguage ?? "—"}`}
          href={can(admin.access, "Language", "view") ? "/admin/master/language" : undefined}
          icon="translate"
          tone="success"
        />
        <Stat
          label="Failed sign-ins"
          value={failedLogins}
          hint="In the last 24 hours"
          icon="shield-exclamation"
          tone="warning"
        />
      </div>

      {content.inquiries !== null ? (
        <div className="card mt-4">
          <div className="card-header bg-white fw-semibold">Latest inquiries</div>
          {content.latestInquiries.length === 0 ? (
            <div className="card-body text-body-secondary">No new inquiries yet.</div>
          ) : (
            <ul className="list-group list-group-flush">
              {content.latestInquiries.map((inquiry) => (
                <li
                  key={String(inquiry._id)}
                  className="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2"
                >
                  <span>
                    <Link href={`/admin/inquiry/${String(inquiry._id)}/edit`} className="fw-medium">
                      {inquiry.name}
                    </Link>{" "}
                    <span className="badge bg-secondary">{inquiry.inquiry_type}</span>{" "}
                    {inquiry.status === "new" ? (
                      <span className="badge bg-primary">New</span>
                    ) : null}
                    <span className="d-block text-body-secondary small">
                      {inquiry.email || inquiry.phone || "No contact details"}
                    </span>
                  </span>
                  <span className="text-body-secondary">
                    {formatDateTime(inquiry.created_at, site?.timezone)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="card-footer bg-white">
            <Link href="/admin/inquiry">See all inquiries</Link>
          </div>
        </div>
      ) : null}

      {seeActivity ? (
        <div className="card mt-4">
          <div className="card-header bg-white fw-semibold">Recent activity</div>
          {activity.length === 0 ? (
            <div className="card-body text-body-secondary">Nothing has been changed yet.</div>
          ) : (
            <ul className="list-group list-group-flush">
              {activity.map((entry) => (
                <li
                  key={String(entry._id)}
                  className="list-group-item d-flex flex-wrap justify-content-between gap-2"
                >
                  <span>
                    <span className="fw-medium">{entry.actor_name}</span> —{" "}
                    {entry.summary || entry.action}
                  </span>
                  <span className="text-body-secondary">
                    {formatDateTime(entry.created_at, site?.timezone)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="card-footer bg-white">
            <Link href="/admin/activity">See all activity</Link>
          </div>
        </div>
      ) : null}
    </>
  );
}
