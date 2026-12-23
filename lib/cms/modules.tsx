import "server-only";
import Link from "next/link";
import type { ListDef } from "@/components/admin/record-list-page";
import { timeAgo } from "@/lib/format";
import { MODULE_CATEGORIES, MODULE_TYPES } from "@/lib/modules/fields";
import { ModuleDef } from "@/models/ModuleDef";
import { ModuleRecord } from "@/models/ModuleRecord";

const counts = new WeakMap<object, number>();

export const moduleList: ListDef = {
  moduleKey: "modules",
  module: "ModuleBuilder",
  model: ModuleDef,
  basePath: "/admin/modules",
  plural: "Modules",
  singular: "Module",
  searchFields: ["name", "slug"],
  createLabel: "Create Module",
  editTitle: "Edit Module",
  prepare: async (rows) => {
    const totals = await ModuleRecord.aggregate<{ _id: unknown; count: number }>([
      { $match: { module: { $in: rows.map((row) => row._id) }, deleted_at: null } },
      { $group: { _id: "$module", count: { $sum: 1 } } },
    ]);
    const byId = new Map(totals.map((row) => [String(row._id), row.count]));
    for (const row of rows) counts.set(row, byId.get(String(row._id)) ?? 0);
  },
  columns: ({ now, trash }) => [
    {
      key: "name",
      label: "Name",
      render: (row) => (
        <>
          <span className="fw-semibold d-block">
            {row.icon ? <i className={`bi bi-${row.icon} me-1`} aria-hidden="true" /> : null}
            {row.name}
          </span>
          {trash ? (
            <span className="small text-body-secondary">/{row.slug}</span>
          ) : (
            <Link href={`/admin/dynamic-module/${row.slug}`} className="small" target="_blank">
              /{row.slug}
            </Link>
          )}
        </>
      ),
    },
    {
      key: "category",
      label: "Category",
      width: "11%",
      render: (row) => (
        <span className="badge bg-secondary">{MODULE_CATEGORIES.find((item) => item.value === row.category)?.label ?? row.category}</span>
      ),
    },
    {
      key: "type",
      label: "Type",
      width: "11%",
      render: (row) => <span className="badge bg-light text-dark border">{MODULE_TYPES.find((item) => item.value === row.type)?.label ?? row.type}</span>,
    },
    {
      key: "records",
      label: "Records",
      width: "9%",
      render: (row) => <span className="badge bg-warning text-dark">{counts.get(row) ?? 0}</span>,
    },
    { key: "created", label: "Created", width: "11%", render: (row) => timeAgo(row.created_at, now) },
    trash
      ? { key: "deleted", label: "Deleted", width: "11%", render: (row) => timeAgo(row.deleted_at, now) }
      : { key: "updated", label: "Updated", width: "11%", render: (row) => timeAgo(row.updated_at, now) },
  ],
  messages: { created: "Module created successfully!", updated: "Module Updated Successfully" },
};
