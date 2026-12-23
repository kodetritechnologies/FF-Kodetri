import "server-only";
import Link from "next/link";
import type { ListDef } from "@/components/admin/record-list-page";
import { timeAgo } from "@/lib/format";
import { typeLabel } from "@/lib/mail-template-types";
import { MailTemplate } from "@/models/MailTemplate";

export const mailTemplateList: ListDef = {
  moduleKey: "mail-templates",
  module: "MailTemplate",
  model: MailTemplate,
  basePath: "/admin/mail-templates",
  plural: "Templates",
  singular: "Mail Template",
  searchFields: ["title", "type", "subject"],
  createLabel: "Create Template",
  editTitle: "Edit Mail Template",
  columns: ({ now, trash, basePath }) => [
    {
      key: "title",
      label: "Title",
      render: (row) =>
        trash ? (
          <span className="fw-semibold">{row.title}</span>
        ) : (
          <Link href={`${basePath}/${row._id}/edit`} className="fw-semibold text-body">
            {row.title}
          </Link>
        ),
    },
    {
      key: "type",
      label: "Type",
      width: "18%",
      render: (row) => (
        <span className="badge bg-light text-dark text-capitalize">
          {typeLabel(String(row.type ?? ""))}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      width: "12%",
      render: (row) => (
        <span
          className={`badge ${row.status === "active" ? "bg-success" : "bg-secondary"} text-capitalize`}
        >
          {row.status}
        </span>
      ),
    },
    trash
      ? {
          key: "deleted",
          label: "Deleted",
          width: "14%",
          render: (row) => timeAgo(row.deleted_at, now),
        }
      : {
          key: "created",
          label: "Created",
          width: "14%",
          render: (row) => (
            <span title={new Date(row.created_at).toISOString()}>
              {timeAgo(row.created_at, now)}
            </span>
          ),
        },
  ],
  messages: {
    created: "Mail Template created successfully!",
    updated: "Mail Template updated successfully!",
  },
};
