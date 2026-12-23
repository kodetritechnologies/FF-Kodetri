import type { Column } from "@/components/admin/data-table";
import type { AnyRow, ListContext, ListDef } from "@/components/admin/record-list-page";
import { imageUrls } from "@/lib/cms/pages";
import { formatDate, formatDateTime, timeAgo } from "@/lib/format";
import { Blog } from "@/models/Blog";

const titleColumn: Column<AnyRow> = {
  key: "title",
  label: "Title",
  render: (row) => (
    <div className="d-flex align-items-center gap-2">
      {row._thumb ? (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
        <img src={row._thumb} alt="" className="thumb" />
      ) : (
        <span className="thumb thumb-empty" aria-hidden="true">
          <i className="bi bi-image" />
        </span>
      )}
      <div>
        <span className="fw-semibold text-clip" title={row.name}>
          {row.name}
        </span>
        <span className="text-body-secondary small text-clip">/{row.slug}</span>
      </div>
    </div>
  ),
};

const relative = (key: string, label: string, field: string, context: ListContext): Column<AnyRow> => ({
  key,
  label,
  width: "11%",
  render: (row) => <span title={row[field] ? formatDateTime(row[field], context.timezone) : undefined}>{timeAgo(row[field], context.now)}</span>,
});

export const blogsList: ListDef = {
  moduleKey: "blogs",
  module: "Blog",
  model: Blog,
  basePath: "/admin/blogs",
  plural: "Blogs",
  singular: "Blog",
  searchFields: ["name", "slug"],
  prepare: async (rows) => {
    const thumbs = await imageUrls(rows.map((row) => row.featured_image));
    for (const row of rows) row._thumb = row.featured_image ? thumbs.get(String(row.featured_image)) : undefined;
  },
  columns: (context) => [
    titleColumn,
    {
      key: "featured",
      label: "Featured",
      width: "8%",
      className: "text-center",
      render: (row) =>
        row.featured ? <span className="badge bg-warning text-dark">Yes</span> : <span className="badge bg-light text-body-secondary border">No</span>,
    },
    relative("published", "Published", "published_at", context),
    relative("created", "Created", "created_at", context),
    relative("updated", "Updated", "updated_at", context),
  ],
  trashColumns: (context) => [
    titleColumn,
    { key: "created", label: "Created", render: (row) => formatDate(row.created_at, context.timezone) },
    { key: "deleted", label: "Deleted", render: (row) => formatDate(row.deleted_at, context.timezone) },
  ],
};
