import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RevisionsTimeline } from "@/components/cms/revisions-timeline";
import { requirePermission } from "@/lib/auth/current";
import { imageUrls, pageStatuses } from "@/lib/cms/pages";
import { listRevisions } from "@/lib/cms/revisions";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { Page } from "@/models/Page";
import { restorePageRevisionAction } from "../../actions";

export const metadata: Metadata = { title: "Page Revisions" };

export default async function PageTimelinePage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePermission("Page", "view");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const page = await Page.findOne({ _id: id, deleted_at: null }).lean();
  if (!page) notFound();

  const [revisions, statuses, site] = await Promise.all([
    listRevisions("Page", id),
    pageStatuses(),
    getSite(),
  ]);
  const imageIds = revisions.flatMap((revision) => {
    const change = revision.changes.featured_image;
    return change ? [change.old, change.new] : [];
  });
  const images = await imageUrls(imageIds);

  return (
    <RevisionsTimeline
      title={page.name}
      slug={page.slug}
      backHref={`/admin/pages/${id}/edit`}
      names={Object.fromEntries(statuses.map((status) => [status.id, status.name]))}
      imageUrls={Object.fromEntries(images)}
      canRestore={can(admin.access, "Page", "update")}
      restore={restorePageRevisionAction.bind(null, id)}
      revisions={revisions.map((revision) => ({
        ...revision,
        at: formatDateTime(revision.at, site?.timezone),
      }))}
    />
  );
}
