import "server-only";
import Link from "next/link";
import type { ListDef } from "@/components/admin/record-list-page";
import { timeAgo } from "@/lib/format";
import { Form } from "@/models/Form";
import { FormSubmission } from "@/models/FormSubmission";

const counts = new WeakMap<object, number>();

export const formList: ListDef = {
  moduleKey: "forms",
  module: "Form",
  model: Form,
  basePath: "/admin/forms",
  plural: "Forms",
  singular: "Form",
  searchFields: ["name", "slug", "emails"],
  createLabel: "Create Form",
  editTitle: "Edit Form",
  // Submission counts for the rows on this page, looked up in one query.
  prepare: async (rows) => {
    const totals = await FormSubmission.aggregate<{ _id: unknown; count: number }>([
      { $match: { form: { $in: rows.map((row) => row._id) } } },
      { $group: { _id: "$form", count: { $sum: 1 } } },
    ]);
    const byId = new Map(totals.map((row) => [String(row._id), row.count]));
    for (const row of rows) counts.set(row, byId.get(String(row._id)) ?? 0);
  },
  columns: ({ now, trash, basePath }) => [
    {
      key: "name",
      label: "Name",
      render: (row) => (
        <>
          <span className="fw-semibold d-block">{row.name}</span>
          {trash ? (
            <span className="small text-body-secondary">/{row.slug}</span>
          ) : (
            <Link href={`${basePath}/${row._id}/edit`} className="small">
              /{row.slug}
            </Link>
          )}
        </>
      ),
    },
    {
      key: "email",
      label: "Email",
      render: (row) => <span className="small text-break">{(row.emails ?? []).join(", ")}</span>,
    },
    {
      key: "entries",
      label: "Entries",
      width: "11%",
      render: (row) =>
        trash ? (
          <span className="badge bg-warning text-dark">{counts.get(row) ?? 0} Entries</span>
        ) : (
          <Link
            href={`${basePath}/${row._id}/submissions`}
            className="badge bg-warning text-dark text-decoration-none"
            title="View Submissions"
          >
            {counts.get(row) ?? 0} Entries
          </Link>
        ),
    },
    {
      key: "created",
      label: "Created",
      width: "12%",
      render: (row) => timeAgo(row.created_at, now),
    },
    trash
      ? {
          key: "deleted",
          label: "Deleted",
          width: "12%",
          render: (row) => timeAgo(row.deleted_at, now),
        }
      : {
          key: "updated",
          label: "Updated",
          width: "12%",
          render: (row) => timeAgo(row.updated_at, now),
        },
  ],
  messages: { created: "Created Successfully!", updated: "Form updated successfully!" },
};
