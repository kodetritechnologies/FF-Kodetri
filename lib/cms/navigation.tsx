import "server-only";
import Link from "next/link";
import type { ListDef } from "@/components/admin/record-list-page";
import { formatDate, formatDateTime, timeAgo } from "@/lib/format";
import { Navigation } from "@/models/Navigation";
import { menuLocation } from "./menu-locations";

export const navigationList: ListDef = {
  moduleKey: "navigation",
  module: "Navigation",
  model: Navigation,
  basePath: "/admin/navigation",
  plural: "Navigation",
  singular: "Navigation",
  searchFields: ["name", "slug"],
  columns: ({ now, timezone, trash, basePath }) => [
    {
      key: "title",
      label: "Title",
      render: (row) => (
        <>
          <span className="fw-semibold d-block">{menuLocation(row.name)?.name ?? row.name}</span>
          {trash ? (
            <span className="text-body-secondary small">/{row.slug}</span>
          ) : (
            <Link href={`${basePath}/${row._id}/edit`} className="small">
              /{row.slug}
            </Link>
          )}
        </>
      ),
    },
    {
      key: "view",
      label: "View",
      render: (row) => <span className="badge bg-secondary">{row.view}</span>,
    },
    {
      key: "created",
      label: "Created",
      render: (row) => (
        <span title={formatDateTime(row.created_at, timezone)}>{timeAgo(row.created_at, now)}</span>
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

export const NAVIGATION_MENU = [
  { href: "/admin/navigation/create", label: "Create New Navigation", icon: "pencil" },
  { href: "/admin/navigation", label: "All Navigation", icon: "list" },
  { href: "/admin/navigation/trash", label: "Trash Navigation", icon: "trash" },
];
