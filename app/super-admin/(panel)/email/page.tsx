import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { ensurePlatformMailTemplatesSeeded } from "@/lib/platform/mail-templates";
import { platformTemplateTypeLabel } from "@/lib/platform/mail-templates-def";
import { platformMailConfig, platformSmtpView } from "@/lib/platform/settings";
import { requestNow } from "@/lib/site/now";
import { PlatformMailLog } from "@/models/PlatformMailLog";
import { PlatformMailTemplate } from "@/models/PlatformMailTemplate";
import {
  clearSuperMailLogsAction,
  deleteSuperMailTemplateAction,
  restoreDefaultPlatformTemplatesAction,
  toggleSuperMailTemplateStatusAction,
} from "../settings-actions";
import {
  SuperMailTemplateEditor,
  SuperSmtpSettingsForm,
  SuperTestEmailForm,
  type SuperTemplateEditValues,
} from "./email-panels";

export const metadata: Metadata = { title: "Email & SMTP" };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "smtp", label: "SMTP Credentials" },
  { id: "templates", label: "Mail Templates" },
  { id: "logs", label: "Mail Logs" },
] as const;

export default async function SuperAdminEmailPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireSuperAdmin();
  const params = await searchParams;
  const requested = typeof params.tab === "string" ? params.tab : "smtp";
  const tab = TABS.some((t) => t.id === requested) ? requested : "smtp";

  await connectDb();
  await ensurePlatformMailTemplatesSeeded();
  const [smtpView, effectiveSmtp, templateCount, logCount] = await Promise.all([
    platformSmtpView(),
    platformMailConfig(getEnv()),
    PlatformMailTemplate.countDocuments({ deleted_at: null }),
    PlatformMailLog.countDocuments({}),
  ]);

  return (
    <>
      <PageHeader
        title="Email & SMTP"
        description="Configure Super Admin SMTP credentials used for Admin OTPs, Super Admin OTPs, and platform emails."
      />

      <ul className="nav nav-tabs mb-4" aria-label="Super Admin Email sections">
        {TABS.map((t) => {
          const href = t.id === "smtp" ? "/super-admin/email" : `/super-admin/email?tab=${t.id}`;
          const count = t.id === "templates" ? templateCount : t.id === "logs" ? logCount : null;
          return (
            <li className="nav-item" key={t.id}>
              <Link
                href={href}
                aria-current={tab === t.id ? "page" : undefined}
                className={`nav-link ${tab === t.id ? "active fw-semibold" : ""}`}
              >
                {t.label}
                {count !== null ? (
                  <span className="badge text-bg-secondary ms-2">{count}</span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>

      {tab === "smtp" ? (
        <SmtpTab
          view={smtpView}
          smtp={effectiveSmtp}
          userEmail={user.email}
        />
      ) : null}

      {tab === "templates" ? (
        <TemplatesTab
          editId={typeof params.edit === "string" ? params.edit : ""}
        />
      ) : null}

      {tab === "logs" ? (
        <LogsTab
          status={typeof params.status === "string" ? params.status : ""}
          q={typeof params.q === "string" ? params.q : ""}
        />
      ) : null}
    </>
  );
}

function SmtpTab({
  view,
  smtp,
  userEmail,
}: {
  view: Awaited<ReturnType<typeof platformSmtpView>>;
  smtp: Awaited<ReturnType<typeof platformMailConfig>>;
  userEmail: string;
}) {
  const ready = Boolean(smtp.host && smtp.fromAddress);
  const rows: Array<[string, string]> = [
    [
      "Active source",
      smtp.source === "super_admin"
        ? "Super Admin SMTP"
        : ready
          ? ".env fallback"
          : "Not set",
    ],
    ["SMTP host", smtp.host ? `${smtp.host}:${smtp.port}` : "Not set"],
    ["Encryption", smtp.secure ? "SSL/TLS" : "STARTTLS when available"],
    ["Username", smtp.user || "None"],
    ["Password", smtp.pass ? "Saved" : "None"],
    [
      "Sender",
      smtp.fromAddress ? `${smtp.fromName || "Platform Control"} <${smtp.fromAddress}>` : "Not set",
    ],
  ];

  return (
    <div className="row g-4">
      <div className="col-lg-7">
        <SuperSmtpSettingsForm view={view} />
      </div>
      <div className="col-lg-5 d-flex flex-column gap-4">
        <div className="card">
          <div className="card-header card-header-primary d-flex align-items-center justify-content-between">
            <span className="fw-semibold">
              {ready ? "Platform Email Ready" : "Platform Email Not Configured"}
            </span>
            <span className={`badge ${ready ? "bg-light text-dark" : "bg-warning text-dark"}`}>
              {smtp.source === "super_admin" ? "Super Admin SMTP" : ready ? ".env" : "Off"}
            </span>
          </div>
          <ul className="list-group list-group-flush">
            {rows.map(([label, value]) => (
              <li key={label} className="list-group-item d-flex justify-content-between gap-3">
                <span className="text-body-secondary">{label}</span>
                <span className="fw-medium text-end text-break">{value}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="card">
          <div className="card-header fw-semibold">
            <i className="bi bi-send-check me-2" aria-hidden="true" />
            Send Test Email
          </div>
          <div className="card-body">
            <p className="small text-body-secondary mb-3">
              Sends a real email through your active platform SMTP configuration and logs the
              result under Mail Logs.
            </p>
            <SuperTestEmailForm defaultEmail={userEmail} />
          </div>
        </div>
      </div>
    </div>
  );
}

async function TemplatesTab({ editId }: { editId: string }) {
  const templates = await PlatformMailTemplate.find({ deleted_at: null })
    .sort({ updated_at: -1 })
    .lean();
  const editDoc = editId && /^[0-9a-f]{24}$/.test(editId)
    ? templates.find((t) => String(t._id) === editId)
    : undefined;
  const editValues: SuperTemplateEditValues | null = editDoc
    ? {
        id: String(editDoc._id),
        title: editDoc.title,
        type: editDoc.type,
        subject: editDoc.subject,
        content: editDoc.content,
        status: editDoc.status,
      }
    : null;
  const now = requestNow().getTime();

  return (
    <>
      <SuperMailTemplateEditor key={editValues?.id ?? "new"} template={editValues} />

      <div className="card">
        <div className="card-header card-header-primary d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span className="fw-semibold">Saved Platform Templates ({templates.length})</span>
          <form action={restoreDefaultPlatformTemplatesAction}>
            <button type="submit" className="btn btn-sm btn-outline-light">
              Restore Default Templates
            </button>
          </form>
        </div>
        {templates.length === 0 ? (
          <div className="card-body text-center text-body-secondary py-4">
            No custom platform mail templates yet. Create one above to customize Admin OTP or
            password-reset emails, or leave empty to use the built-in emails.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Subject</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {templates.map((tpl) => {
                  const id = String(tpl._id);
                  const active = tpl.status === "active";
                  return (
                    <tr key={id}>
                      <td className="fw-semibold">{tpl.title}</td>
                      <td>
                        <span className="badge bg-light text-dark text-capitalize">
                          {platformTemplateTypeLabel(tpl.type)}
                        </span>
                      </td>
                      <td className="small text-truncate" style={{ maxWidth: 260 }}>
                        {tpl.subject}
                      </td>
                      <td>
                        <span
                          className={`badge ${active ? "bg-success" : "bg-secondary"} text-capitalize`}
                        >
                          {tpl.status}
                        </span>
                      </td>
                      <td className="small text-body-secondary">
                        {timeAgo(tpl.updated_at, now)}
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex gap-1">
                          <Link
                            href={`/super-admin/email?tab=templates&edit=${id}`}
                            className="btn btn-sm btn-outline-primary"
                            title="Edit template"
                          >
                            <i className="bi bi-pencil" aria-hidden="true" />
                          </Link>
                          <form action={toggleSuperMailTemplateStatusAction}>
                            <input type="hidden" name="id" value={id} />
                            <input
                              type="hidden"
                              name="status"
                              value={active ? "inactive" : "active"}
                            />
                            <button
                              type="submit"
                              className="btn btn-sm btn-outline-secondary"
                              title={active ? "Deactivate" : "Activate"}
                            >
                              <i
                                className={`bi ${active ? "bi-pause-circle" : "bi-play-circle"}`}
                                aria-hidden="true"
                              />
                            </button>
                          </form>
                          <form action={deleteSuperMailTemplateAction}>
                            <input type="hidden" name="id" value={id} />
                            <button
                              type="submit"
                              className="btn btn-sm btn-outline-danger"
                              title="Delete template"
                            >
                              <i className="bi bi-trash" aria-hidden="true" />
                            </button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

async function LogsTab({ status, q }: { status: string; q: string }) {
  const filter: Record<string, unknown> = {};
  if (status === "Sent" || status === "Failed" || status === "Skipped") {
    filter.status = status;
  }
  const needle = q.trim();
  if (needle) {
    const safe = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(safe, "i");
    filter.$or = [{ to: regex }, { subject: regex }, { source: regex }, { error: regex }];
  }

  const [logs, counts] = await Promise.all([
    PlatformMailLog.find(filter).sort({ created_at: -1 }).limit(100).lean(),
    Promise.all([
      PlatformMailLog.countDocuments({}),
      PlatformMailLog.countDocuments({ status: "Sent" }),
      PlatformMailLog.countDocuments({ status: "Failed" }),
      PlatformMailLog.countDocuments({ status: "Skipped" }),
    ]),
  ]);

  const [totalAll, sentCount, failedCount, skippedCount] = counts;
  const now = requestNow().getTime();
  const statusPill = (value: string, label: string, count: number) => {
    const active = status === value;
    const href = value
      ? `/super-admin/email?tab=logs&status=${value}${needle ? `&q=${encodeURIComponent(needle)}` : ""}`
      : `/super-admin/email?tab=logs${needle ? `&q=${encodeURIComponent(needle)}` : ""}`;
    return (
      <Link
        key={label}
        href={href}
        className={`btn btn-sm ${active ? "btn-primary" : "btn-outline-secondary"}`}
      >
        {label} ({count})
      </Link>
    );
  };

  return (
    <div className="card">
      <div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div className="d-flex flex-wrap gap-2">
          {statusPill("", "All", totalAll)}
          {statusPill("Sent", "Sent", sentCount)}
          {statusPill("Failed", "Failed", failedCount)}
          {statusPill("Skipped", "Skipped", skippedCount)}
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <form method="get" action="/super-admin/email" className="d-flex gap-2">
            <input type="hidden" name="tab" value="logs" />
            {status ? <input type="hidden" name="status" value={status} /> : null}
            <input
              name="q"
              defaultValue={needle}
              placeholder="Search email, source..."
              className="form-control form-control-sm"
              style={{ minWidth: 190 }}
            />
            <button type="submit" className="btn btn-sm btn-outline-primary">
              Search
            </button>
          </form>
          {totalAll > 0 ? (
            <form action={clearSuperMailLogsAction}>
              <input type="hidden" name="mode" value="all" />
              <button type="submit" className="btn btn-sm btn-outline-danger">
                Clear Logs
              </button>
            </form>
          ) : null}
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="card-body text-center text-body-secondary py-5">
          No platform email logs found yet. Sending a test email or triggering Admin/Super Admin
          OTPs will record delivery attempts here.
        </div>
      ) : (
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Time</th>
                <th>Recipient</th>
                <th>Source</th>
                <th>Subject</th>
                <th>SMTP Host</th>
                <th>Status</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((entry) => {
                const badgeClass =
                  entry.status === "Sent"
                    ? "bg-success"
                    : entry.status === "Failed"
                      ? "bg-danger"
                      : "bg-warning text-dark";
                return (
                  <tr key={String(entry._id)}>
                    <td className="small text-body-secondary text-nowrap">
                      <span title={new Date(entry.created_at).toISOString()}>
                        {timeAgo(entry.created_at, now)}
                      </span>
                    </td>
                    <td className="fw-medium">{entry.to}</td>
                    <td>
                      <span className="badge bg-light text-dark">{entry.source}</span>
                    </td>
                    <td className="small text-truncate" style={{ maxWidth: 260 }}>
                      {entry.subject || "—"}
                    </td>
                    <td className="small text-body-secondary">{entry.smtp_host || "—"}</td>
                    <td>
                      <span className={`badge ${badgeClass}`}>{entry.status}</span>
                    </td>
                    <td className="small text-danger" style={{ maxWidth: 260 }}>
                      {entry.error || <span className="text-body-secondary">{entry.template}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
