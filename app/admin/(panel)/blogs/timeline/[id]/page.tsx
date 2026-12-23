import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RevisionsTimeline } from "@/components/cms/revisions-timeline";
import { requirePermission } from "@/lib/auth/current";
import { taxonomyNames } from "@/lib/cms/blogs";
import { imageUrls } from "@/lib/cms/pages";
import { listRevisions } from "@/lib/cms/revisions";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { Blog } from "@/models/Blog";
import { restoreBlogRevisionAction } from "../../actions";

export const metadata: Metadata = { title: "Blog Revisions" };

export default async function BlogTimelinePage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePermission("Blog", "view");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const blog = await Blog.findOne({ _id: id, deleted_at: null }).lean();
  if (!blog) notFound();

  const [revisions, names, site] = await Promise.all([listRevisions("Blog", id), taxonomyNames(), getSite()]);
  const imageIds = revisions.flatMap((revision) => {
    const change = revision.changes.featured_image;
    return change ? [change.old, change.new] : [];
  });
  const images = await imageUrls(imageIds);

  return (
    <RevisionsTimeline
      title={blog.name}
      slug={`blog/${blog.slug}`}
      backHref={`/admin/blogs/${id}/edit`}
      names={names}
      imageUrls={Object.fromEntries(images)}
      canRestore={can(admin.access, "Blog", "update")}
      restore={restoreBlogRevisionAction.bind(null, id)}
      revisions={revisions.map((revision) => ({ ...revision, at: formatDateTime(revision.at, site?.timezone) }))}
    />
  );
}
