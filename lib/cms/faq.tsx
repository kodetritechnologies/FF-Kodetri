import "server-only";
import Link from "next/link";
import type { ListDef } from "@/components/admin/record-list-page";
import { timeAgo } from "@/lib/format";
import { Faq } from "@/models/Faq";

export const faqList: ListDef = {
  moduleKey: "faq",
  module: "Faq",
  model: Faq,
  basePath: "/admin/faq",
  plural: "FAQ",
  singular: "FAQ",
  searchFields: ["title", "slug"],
  columns: ({ now, trash, basePath }) => [
    {
      key: "title",
      label: "Title",
      render: (row) => (
        <>
          <span className="fw-semibold text-clip">{row.title}</span>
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
      key: "created",
      label: "Created",
      width: "15%",
      render: (row) => (
        <span title={new Date(row.created_at).toISOString()}>{timeAgo(row.created_at, now)}</span>
      ),
    },
    trash
      ? {
          key: "deleted",
          label: "Deleted",
          width: "15%",
          render: (row) => timeAgo(row.deleted_at, now),
        }
      : {
          key: "updated",
          label: "Updated",
          width: "15%",
          render: (row) => timeAgo(row.updated_at, now),
        },
  ],
  messages: { created: "FAQ created successfully!", updated: "FAQ updated successfully!" },
};
