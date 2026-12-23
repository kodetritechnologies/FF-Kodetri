import Link from "next/link";
import type { Column } from "@/components/admin/data-table";
import type { AnyRow, ListContext, ListDef } from "@/components/admin/record-list-page";
import { imageUrls } from "@/lib/cms/pages";
import { statusBadge } from "@/lib/master/status-colors";
import { formatDate, formatDateTime, timeAgo } from "@/lib/format";
import { Page } from "@/models/Page";
import { Status } from "@/models/Status";
import { duplicatePageAction } from "./actions";

function Thumb({ url }: { url?: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
    <img src={url} alt="" className="thumb" />
  ) : (
    <span className="thumb thumb-empty" aria-hidden="true">
      <i className="bi bi-image" />
    </span>
  );
}

function titleColumn(context: ListContext): Column<AnyRow> {
  return {
    key: "title",
    label: "Title",
    render: (row) => (
      <div className="d-flex align-items-center gap-2">
        <Thumb url={row._thumb} />
        <div>
          <span className="fw-semibold text-clip" title={row.name}>
            {row.name}
          </span>
          {context.trash ? (
            <span className="text-body-secondary small text-clip">/{row.slug}</span>
          ) : (
            <Link
              href={`${context.basePath}/${String(row._id)}/edit`}
              target="_blank"
              className="small text-clip"
            >
              /{row.slug}
            </Link>
          )}
        </div>
      </div>
    ),
  };
}

const statusColumn: Column<AnyRow> = {
  key: "status",
  label: "Status",
  render: (row) =>
    row._status ? (
      <span {...statusBadge(row._status.color)}>{row._status.name}</span>
    ) : (
      <span className="badge bg-secondary">N/A</span>
    ),
};

export const pagesList: ListDef = {
  moduleKey: "pages",
  module: "Page",
  model: Page,
  basePath: "/admin/pages",
  plural: "Pages",
  singular: "Page",
  searchFields: ["name", "slug"],
  duplicate: duplicatePageAction,
  prepare: async (rows) => {
    const [statuses, thumbs] = await Promise.all([
      Status.find({ _id: { $in: rows.map((row) => row.status) } }).lean(),
      imageUrls(rows.map((row) => row.featured_image)),
    ]);
    const byId = new Map(statuses.map((status) => [String(status._id), status]));
    for (const row of rows) {
      row._status = byId.get(String(row.status));
      row._thumb = row.featured_image ? thumbs.get(String(row.featured_image)) : undefined;
    }
  },
  columns: (context) => [
    titleColumn(context),
    statusColumn,
    {
      key: "created",
      label: "Created",
      render: (row) => (
        <span title={formatDateTime(row.created_at, context.timezone)}>
          {timeAgo(row.created_at, context.now)}
        </span>
      ),
    },
    {
      key: "updated",
      label: "Updated",
      render: (row) => (
        <span title={formatDateTime(row.updated_at, context.timezone)}>
          {timeAgo(row.updated_at, context.now)}
        </span>
      ),
    },
  ],
  trashColumns: (context) => [
    titleColumn(context),
    statusColumn,
    {
      key: "created",
      label: "Created",
      render: (row) => formatDate(row.created_at, context.timezone),
    },
    {
      key: "deleted",
      label: "Deleted",
      render: (row) => formatDate(row.deleted_at, context.timezone),
    },
  ],
};
