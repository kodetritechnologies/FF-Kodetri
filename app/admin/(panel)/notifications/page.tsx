import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/current";
import { formatDateTime, timeAgo } from "@/lib/format";
import { notificationPage } from "@/lib/notifications/inbox";
import { getSite } from "@/lib/site";
import { NotificationRowActions, MarkAllRead } from "./row-actions";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

/** The time of this request, read outside the component so rendering stays pure. */
const requestTime = () => Date.now();

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const unreadOnly = params.show === "unread";
  const page = Number.parseInt(String(params.page ?? "1"), 10) || 1;
  const [list, site] = await Promise.all([notificationPage(admin, page, unreadOnly), getSite()]);
  const now = requestTime();
  const href = (changes: Record<string, string | number>) => {
    const query = new URLSearchParams({ ...(unreadOnly ? { show: "unread" } : {}), ...Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, String(value)])) });
    if (query.get("show") === "all") query.delete("show");
    const text = query.toString();
    return text ? `/admin/notifications?${text}` : "/admin/notifications";
  };
  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">Notifications</h1>
          <div className="text-body-secondary small">Manage and monitor all your alerts from one place</div>
        </div>
        <div className="d-flex gap-2 align-items-center">
          <div className="btn-group btn-group-sm">
            <Link href={href({ show: "all", page: 1 })} className={`btn ${unreadOnly ? "btn-outline-primary" : "btn-primary"}`}>
              All
            </Link>
            <Link href={href({ show: "unread", page: 1 })} className={`btn ${unreadOnly ? "btn-primary" : "btn-outline-primary"}`}>
              Unread
            </Link>
          </div>
          <MarkAllRead />
        </div>
      </div>
      <div className="card">
        {list.items.length === 0 ? (
          <div className="card-body text-center py-5">
            <i className="bi bi-bell-slash fs-1 text-body-secondary" aria-hidden="true" />
            <h2 className="h5 mt-2">No Notifications</h2>
            <p className="text-body-secondary mb-0">You&apos;re all caught up! We&apos;ll notify you here when things happen.</p>
          </div>
        ) : (
          <ul className="list-group list-group-flush">
            {list.items.map((item) => (
              <li key={item.id} className={`list-group-item d-flex gap-3 align-items-start ${item.read ? "" : "notification-unread"}`}>
                <span className="avatar-initials flex-shrink-0">
                  <i className={`bi bi-${item.icon}`} aria-hidden="true" />
                </span>
                <div className="flex-grow-1 min-w-0">
                  <div className={item.read ? "" : "fw-bold"}>{item.title}</div>
                  <div className="small text-body-secondary" style={{ whiteSpace: "pre-line" }}>
                    {item.text}
                  </div>
                  <div className="small text-body-secondary" title={formatDateTime(item.at, site?.timezone)}>
                    {timeAgo(item.at, now)}
                  </div>
                </div>
                <NotificationRowActions id={item.id} link={item.link} read={item.read} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {list.pages > 1 ? (
        <div className="d-flex justify-content-between align-items-center mt-3 small">
          <span>
            Page {list.page} of {list.pages} · {list.total} notification(s)
          </span>
          <span className="d-flex gap-2">
            {list.page > 1 ? (
              <Link className="btn btn-sm btn-outline-primary" href={href({ page: list.page - 1 })}>
                Previous
              </Link>
            ) : null}
            {list.page < list.pages ? (
              <Link className="btn btn-sm btn-outline-primary" href={href({ page: list.page + 1 })}>
                Next
              </Link>
            ) : null}
          </span>
        </div>
      ) : null}
    </>
  );
}
