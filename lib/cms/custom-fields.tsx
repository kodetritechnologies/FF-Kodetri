import "server-only";
import Link from "next/link";
import type { ListDef } from "@/components/admin/record-list-page";
import { timeAgo } from "@/lib/format";
import { CUSTOM_FIELD_MODULES } from "@/lib/custom-fields/types";
import { CustomField } from "@/models/CustomField";

export const customFieldList: ListDef = {
  moduleKey: "custom-fields",
  module: "CustomField",
  model: CustomField,
  basePath: "/admin/custom-fields",
  plural: "Custom Fields",
  singular: "Custom Field",
  searchFields: ["name", "slug", "module"],
  createLabel: "Create Custom Field",
  editTitle: "Edit Custom Field",
  columns: ({ now, trash, basePath }) => [
    {
      key: "name",
      label: "Name",
      render: (row) =>
        trash ? (
          <span className="fw-semibold">{row.name}</span>
        ) : (
          <Link href={`${basePath}/${row._id}/edit`} className="fw-semibold text-decoration-none text-body">
            {row.name}
          </Link>
        ),
    },
    {
      key: "module",
      label: "Module",
      width: "12%",
      render: (row) => <span className="badge bg-info text-dark">{CUSTOM_FIELD_MODULES.find((item) => item.value === row.module)?.label ?? row.module}</span>,
    },
    { key: "fields", label: "Fields", width: "9%", render: (row) => (row.fields ?? []).length },
    { key: "slug", label: "Slug", width: "18%", render: (row) => <span className="text-body-secondary small">/{row.slug}</span> },
    { key: "created", label: "Created", width: "11%", render: (row) => timeAgo(row.created_at, now) },
    trash
      ? { key: "deleted", label: "Deleted", width: "11%", render: (row) => timeAgo(row.deleted_at, now) }
      : { key: "updated", label: "Updated", width: "11%", render: (row) => timeAgo(row.updated_at, now) },
  ],
  messages: { created: "Custom Field Group created successfully!", updated: "Custom Field Group updated successfully!" },
};
