import Link from "next/link";
import type { ListDef } from "@/components/admin/record-list-page";
import { formatDate, formatDateTime } from "@/lib/format";
import { MobileAppPage } from "@/models/MobileAppPage";

export const mobileScreenList: ListDef = {
  moduleKey: "mobile-app",
  module: "MobileApp",
  model: MobileAppPage,
  basePath: "/admin/mobile-app",
  plural: "Screens",
  singular: "Screen",
  createLabel: "Add New",
  editTitle: "Edit Screen",
  searchFields: ["name", "slug"],
  columns: ({ trash, timezone }) => [
    {
      key: "name",
      label: "Name",
      render: (row) => (
        <div>
          <div className="fw-semibold">{row.name}</div>
          {trash ? (
            <span className="small text-body-secondary">/{row.slug}</span>
          ) : (
            <Link href={`/admin/mobile-app/${row._id}/edit`} className="small">
              /{row.slug}
            </Link>
          )}
        </div>
      ),
    },
    {
      key: "sections",
      label: "Sections",
      width: "10%",
      render: (row) => (Array.isArray(row.content?.sections) ? row.content.sections.length : 0),
    },
    { key: "created", label: "Created At", width: "16%", render: (row) => <span title={formatDateTime(row.created_at, timezone)}>{formatDate(row.created_at, timezone)}</span> },
    trash
      ? { key: "deleted", label: "Deleted", width: "16%", render: (row) => <span title={formatDateTime(row.deleted_at, timezone)}>{formatDate(row.deleted_at, timezone)}</span> }
      : { key: "updated", label: "Updated", width: "16%", render: (row) => <span title={formatDateTime(row.updated_at, timezone)}>{formatDate(row.updated_at, timezone)}</span> },
  ],
  extraMenu: [
    { href: "/admin/mobile-app/themes", label: "App Themes", icon: "brush" },
    { href: "/admin/mobile-app/settings", label: "App Settings", icon: "gear" },
    { href: "/admin/mobile-app/builds", label: "Release Builds", icon: "box" },
  ],
  messages: { created: "Screen created successfully!", updated: "Screen updated successfully!" },
};
