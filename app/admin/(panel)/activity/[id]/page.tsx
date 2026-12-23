import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { activityRecordHref, diffSnapshots } from "@/lib/activity-links";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { getSite } from "@/lib/site";
import { ActivityLog } from "@/models/ActivityLog";

export const metadata: Metadata = { title: "View Changes" };
export const dynamic = "force-dynamic";

const short = (text: string) => (text.length > 400 ? `${text.slice(0, 400)}…` : text);

/** Activity Logs → View Changes: what this action changed in the record, and the record's history. */
export default async function ActivityChangesPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("ActivityLog", "view");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const entry = await ActivityLog.findById(id).lean();
  if (!entry) notFound();
  const timeZone = (await getSite())?.timezone ?? "UTC";
  const history = entry.target_id ? await ActivityLog.find({ module: entry.module, target_id: entry.target_id }).sort({ created_at: -1, _id: -1 }).limit(100).select("action summary actor_name created_at snapshot").lean() : [];
  const previous = await ActivityLog.findOne({ module: entry.module, target_id: entry.target_id, snapshot: { $exists: true, $ne: null }, $or: [{ created_at: { $lt: entry.created_at } }, { created_at: entry.created_at, _id: { $lt: entry._id } }] })
    .sort({ created_at: -1, _id: -1 })
    .lean();
  const changes = diffSnapshots(previous?.snapshot, entry.snapshot);
  const href = activityRecordHref(entry.module, entry.target_id);
  return (
    <>
      <ModuleBar label="View Changes" items={[{ href: "/admin/activity", label: "All Activity Logs", icon: "list" }]} />
      <div className="card mb-3">
        <div className="card-body">
          <div className="fw-semibold">{entry.summary || entry.action}</div>
          <div className="small text-body-secondary">
            {entry.actor_name} · {formatDateTime(entry.created_at, timeZone)}
            {entry.ip ? ` · ${entry.ip}` : ""} · {entry.module}
          </div>
          {href ? (
            <Link href={href} className="small">
              Open record
            </Link>
          ) : null}
        </div>
      </div>
      <div className="card mb-3">
        <div className="card-header card-header-dark">{previous ? `Changes since ${formatDateTime(previous.created_at, timeZone)}` : "Record at this point (no earlier copy to compare)"}</div>
        <div className="table-responsive">
          <table className="table table-sm align-middle mb-0" data-testid="changes">
            <thead>
              <tr>
                <th style={{ width: "25%" }}>Field</th>
                <th>Before</th>
                <th>After</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((row) => (
                <tr key={row.field}>
                  <td>
                    <code>{row.field}</code>
                  </td>
                  <td className="small text-break text-danger">{short(row.before) || <span className="text-body-secondary">—</span>}</td>
                  <td className="small text-break text-success">{short(row.after) || <span className="text-body-secondary">—</span>}</td>
                </tr>
              ))}
              {!changes.length ? (
                <tr>
                  <td colSpan={3} className="text-center text-body-secondary">
                    No field changed.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
      {history.length > 1 ? (
        <div className="card">
          <div className="card-header card-header-dark">History of this record</div>
          <ul className="list-group list-group-flush" data-testid="record-history">
            {history.map((row) => (
              <li key={String(row._id)} className={`list-group-item small d-flex justify-content-between ${String(row._id) === id ? "active" : ""}`}>
                <span>
                  {row.summary || row.action} <span className="opacity-75">· {row.actor_name}</span>
                </span>
                <span className="d-flex gap-2">
                  {formatDateTime(row.created_at, timeZone)}
                  {row.snapshot && String(row._id) !== id ? <Link href={`/admin/activity/${row._id}`} className={String(row._id) === id ? "text-white" : ""}>View</Link> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
