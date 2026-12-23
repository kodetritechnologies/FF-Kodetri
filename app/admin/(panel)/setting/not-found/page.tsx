import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { NotFoundHit } from "@/models/NotFoundHit";
import { NotFoundTable } from "./not-found-table";

export const metadata: Metadata = { title: "404 Monitor" };
export const dynamic = "force-dynamic";

export default async function NotFoundMonitorPage() {
  const admin = await requirePermission("Setting", "view");
  await connectDb();
  const [rows, site] = await Promise.all([NotFoundHit.find().sort({ hits: -1, last_seen: -1 }).limit(300).lean(), getSite()]);
  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">404 Monitor</h1>
          <div className="small text-body-secondary">Addresses on your website that answered “Page not found”: broken links, old pages, mistyped addresses. Send them somewhere useful with a redirect.</div>
        </div>
      </div>
      <NotFoundTable
        canManage={can(admin.access, "Setting", "update")}
        rows={rows.map((row) => ({ path: row.path, hits: row.hits, botHits: row.bot_hits, referrer: row.referrer, lastSeen: formatDateTime(row.last_seen, site?.timezone), firstSeen: formatDateTime(row.first_seen, site?.timezone) }))}
      />
    </>
  );
}
