import "server-only";
import Link from "next/link";
import type { ListDef } from "@/components/admin/record-list-page";
import { formatDate, formatDateTime } from "@/lib/format";
import { mediaUrl } from "@/lib/uploads";
import { Slider } from "@/models/Slider";

export const sliderList: ListDef = {
  moduleKey: "sliders",
  module: "Slider",
  model: Slider,
  basePath: "/admin/sliders",
  plural: "Sliders",
  singular: "Slider",
  searchFields: ["name", "slug"],
  columns: ({ timezone, trash, basePath }) => [
    {
      key: "title",
      label: "Title",
      render: (row) => {
        const first = row.content?.[0];
        const count = row.content?.length ?? 0;
        return (
          <div className="d-flex align-items-center gap-2">
            {first ? (
              // eslint-disable-next-line @next/next/no-img-element -- uploaded files are served as-is
              <img src={mediaUrl(first.file_path)} alt="" className="thumb" />
            ) : (
              <span className="thumb thumb-empty">
                <i className="bi bi-image" aria-hidden="true" />
              </span>
            )}
            <div>
              <div>
                <span className="fw-semibold">{row.name}</span>{" "}
                <span className="text-body-secondary small">
                  ({count} slide{count === 1 ? "" : "s"})
                </span>
              </div>
              {trash ? (
                <span className="text-body-secondary small">/{row.slug}</span>
              ) : (
                <Link href={`${basePath}/${row._id}/edit`} className="small">
                  /{row.slug}
                </Link>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: "view",
      label: "View",
      render: (row) => <span className="badge bg-secondary text-capitalize">{row.view}</span>,
    },
    {
      key: "created",
      label: "Created",
      render: (row) => (
        <span title={formatDateTime(row.created_at, timezone)}>
          {formatDate(row.created_at, timezone)}
        </span>
      ),
    },
    trash
      ? { key: "deleted", label: "Deleted", render: (row) => formatDate(row.deleted_at, timezone) }
      : {
          key: "updated",
          label: "Updated",
          render: (row) => (
            <span title={formatDateTime(row.updated_at, timezone)}>
              {formatDate(row.updated_at, timezone)}
            </span>
          ),
        },
  ],
};

export const SLIDER_MENU = [
  { href: "/admin/sliders/create", label: "Create New Slider", icon: "pencil" },
  { href: "/admin/sliders", label: "All Sliders", icon: "list" },
  { href: "/admin/sliders/trash", label: "Trash Sliders", icon: "trash" },
];
