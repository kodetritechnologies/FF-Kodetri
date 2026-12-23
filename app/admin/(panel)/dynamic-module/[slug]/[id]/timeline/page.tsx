import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RevisionsTimeline } from "@/components/cms/revisions-timeline";
import { requirePermission } from "@/lib/auth/current";
import { listRevisions } from "@/lib/cms/revisions";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { getModuleBySlug } from "@/lib/modules/load";
import { loadLookups, recordTitle } from "@/lib/modules/values";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { ModuleRecord } from "@/models/ModuleRecord";
import { restoreRecordRevisionAction } from "../../actions";

export const metadata: Metadata = { title: "Revisions" };
export const dynamic = "force-dynamic";

export default async function ModuleRecordTimelinePage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const def = await getModuleBySlug(slug);
  if (!def || !def.manageRevision || !/^[0-9a-f]{24}$/.test(id)) notFound();
  const admin = await requirePermission(def.permission, "view");
  await connectDb();
  const record = await ModuleRecord.findOne({ _id: id, module: def.id, deleted_at: null }).lean();
  if (!record) notFound();

  const [revisions, site] = await Promise.all([listRevisions(`Module:${def.id}`, id), getSite()]);
  // Ids in old values (files, categories, regions, dropdown records) are shown by name.
  const lookups = await loadLookups(
    def,
    revisions.flatMap((revision) => [
      { data: Object.fromEntries(Object.entries(revision.changes).map(([key, change]) => [key, change.old])) },
      { data: Object.fromEntries(Object.entries(revision.changes).map(([key, change]) => [key, change.new])) },
    ]),
  );
  const names = Object.fromEntries([...lookups.names, ...[...lookups.files].map(([fileId, file]) => [fileId, file.name] as const), ["active", "Active"], ["inactive", "Inactive"]]);
  const images = Object.fromEntries([...lookups.files].filter(([, file]) => file.kind === "image").map(([fileId, file]) => [fileId, file.url]));
  const backHref = def.type === "single_page" ? def.basePath : `${def.basePath}/${id}/edit`;

  return (
    <RevisionsTimeline
      title={recordTitle(def.slugKey, record)}
      slug={record.slug || def.slug}
      backHref={backHref}
      names={names}
      imageUrls={images}
      canRestore={can(admin.access, def.permission, "update")}
      restore={restoreRecordRevisionAction.bind(null, def.slug, id)}
      revisions={revisions.map((revision) => ({ ...revision, at: formatDateTime(revision.at, site?.timezone) }))}
    />
  );
}
