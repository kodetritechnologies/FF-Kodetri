import type { Metadata } from "next";
import Link from "next/link";
import { DataTable, type Column } from "@/components/admin/data-table";
import { ModuleBar, RowIconAction } from "@/components/admin/module-bar";
import { RecordList } from "@/components/admin/record-list";
import { activityRecordHref } from "@/lib/activity-links";
import { readAgent } from "@/lib/analytics/ua";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { paginate, readListQuery, searchFilter } from "@/lib/paginate";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { ActivityLog, type ActivityLogDoc } from "@/models/ActivityLog";

export const metadata: Metadata = { title: "Activity log" };
export const dynamic = "force-dynamic";

type Entry = ActivityLogDoc & { _id: unknown };
const first = (value: string | string[] | undefined) => String((Array.isArray(value) ? value[0] : value) ?? "");

/** Logs → Activity Logs: who did what, from where, with the changes of each record. */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("ActivityLog", "view");
  const params = await searchParams;
  const canDelete = can(admin.access, "ActivityLog", "delete");
  const query = readListQuery(params, ["created_at", "module", "actor_name"], { sort: "created_at", dir: "desc" });
  const area = first(params.module).replace(/[^\w:-]/g, "").slice(0, 60);
  const actor = /^[0-9a-f]{24}$/.test(first(params.actor)) ? first(params.actor) : "";
  const target = /^[0-9a-f]{24}$/.test(first(params.target)) ? first(params.target) : "";
  const keep: Record<string, string> = { ...(area ? { module: area } : {}), ...(actor ? { actor } : {}), ...(target ? { target } : {}) };

  await connectDb();
  const filter = { ...searchFilter(query.q, ["summary", "actor_name", "module", "ip"]), ...(area ? { module: area } : {}), ...(actor ? { actor } : {}), ...(target ? { target_id: target } : {}) };
  const [page, site, modules] = await Promise.all([
    paginate<Entry>(ActivityLog, filter, { page: query.page, limit: query.count, sort: { [query.sort]: query.dir === "asc" ? 1 : -1, _id: -1 } }),
    getSite(),
    ActivityLog.distinct("module"),
  ]);

  const columns: Column<Entry>[] = [
    { key: "when", label: "When", sort: "created_at", className: "text-nowrap", width: "14%", render: (row) => formatDateTime(row.created_at, site?.timezone) },
    {
      key: "who",
      label: "Who",
      sort: "actor_name",
      width: "18%",
      render: (row) => {
        const agent = row.user_agent ? readAgent(row.user_agent) : null;
        return (
          <>
            <div className="fw-semibold">{row.actor ? <Link href={`/admin/activity?actor=${row.actor}`}>{row.actor_name}</Link> : row.actor_name}</div>
            {row.ip ? <code className="small text-body">{row.ip}</code> : null}
            {agent ? (
              <div className="small text-body-secondary" title={row.user_agent}>
                {agent.browser}
                {agent.browserVersion ? ` ${agent.browserVersion}` : ""} · {agent.os}
              </div>
            ) : null}
          </>
        );
      },
    },
    { key: "module", label: "Area", sort: "module", width: "11%", render: (row) => <Link href={`/admin/activity?module=${encodeURIComponent(row.module)}`}>{row.module}</Link> },
    {
      key: "what",
      label: "What happened",
      render: (row) => {
        const href = activityRecordHref(row.module, row.target_id);
        return (
          <>
            <div>{row.summary || row.action}</div>
            <div className="small d-flex flex-wrap gap-2">
              {href && row.action !== "deleted" ? <Link href={href}>Open record</Link> : null}
              {row.target_id && /^[0-9a-f]{24}$/.test(row.target_id) ? <Link href={`/admin/activity?target=${row.target_id}`}>History</Link> : null}
            </div>
          </>
        );
      },
    },
    {
      key: "actions",
      label: "Actions",
      width: "9%",
      render: (row) => (
        <div className="d-flex gap-1">
          {row.snapshot !== undefined && row.snapshot !== null ? (
            <Link href={`/admin/activity/${row._id}`} className="btn btn-sm btn-ghost-primary" title="View Changes" aria-label="View Changes">
              <i className="bi bi-eye" aria-hidden="true" />
            </Link>
          ) : null}
          {canDelete ? <RowIconAction action="delete" id={String(row._id)} icon="trash" title="Permanent Delete" tone="danger" /> : null}
        </div>
      ),
    },
  ];

  return (
    <RecordList moduleKey="activity-logs" trash noRestore>
      <ModuleBar label="Activity Logs" items={[{ href: "/admin/activity", label: "All Activity Logs", icon: "list" }]} search={{ basePath: "/admin/activity", query, keep, placeholder: "Search summary, who, IP..." }} />
      <form className="d-flex flex-wrap align-items-end gap-2 mb-3" action="/admin/activity" data-testid="activity-filters">
        {query.q ? <input type="hidden" name="q" value={query.q} /> : null}
        {actor ? <input type="hidden" name="actor" value={actor} /> : null}
        {target ? <input type="hidden" name="target" value={target} /> : null}
        <div>
          <label htmlFor="af-module" className="form-label small mb-1">
            Area
          </label>
          <select id="af-module" name="module" className="form-select form-select-sm" defaultValue={area}>
            <option value="">All</option>
            {(modules as string[]).sort().map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-sm btn-primary">
          Filter
        </button>
        {Object.keys(keep).length ? (
          <Link href="/admin/activity" className="small">
            Clear filters
          </Link>
        ) : null}
      </form>
      <DataTable basePath="/admin/activity" columns={columns} page={page} query={query} keep={keep} rowKey={(row) => String(row._id)} emptyText="No activity found" selectable={canDelete} />
    </RecordList>
  );
}
