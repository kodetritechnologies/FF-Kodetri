import { notFound } from "next/navigation";
import { DataTable, type Column } from "@/components/admin/data-table";
import { DeleteIcon, EditIcon } from "@/components/admin/master-ui";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/format";
import { distinctValues, isId } from "@/lib/master/common";
import { statusBadge } from "@/lib/master/status-colors";
import { paginate, readListQuery } from "@/lib/paginate";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { Status } from "@/models/Status";
import { deleteStatusAction } from "./actions";
import { StatusForm } from "./status-form";

const MESSAGES = { created: "Status created successfully!", updated: "Status updated successfully!" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean Status row
type Row = Record<string, any>;

export async function StatusScreen({ id, searchParams }: { id?: string; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Status", id ? "update" : "view");
  if (id && !isId(id)) notFound();
  const params = await searchParams;
  const query = readListQuery(params, [], { sort: "", dir: "desc" });

  await connectDb();
  const [record, page, types, site] = await Promise.all([
    id ? Status.findById(id).lean() : null,
    paginate<Row>(Status, {}, { page: query.page, limit: query.count, sort: { group: 1, sort_order: 1, _id: 1 } }),
    distinctValues(Status, "group", ["content", "order", "inquiry"]),
    getSite(),
  ]);
  if (id && !record) notFound();

  const tz = site?.timezone ?? "UTC";
  const canUpdate = can(admin.access, "Status", "update");
  const canDelete = can(admin.access, "Status", "delete");
  const showForm = id ? canUpdate : can(admin.access, "Status", "create");

  const columns: Column<Row>[] = [
    {
      key: "name",
      label: "Name",
      render: (row) => (
        <>
          <span className="fw-semibold d-block">{row.name}</span>
          {row.short_descr ? <span className="text-body-secondary small">{row.short_descr}</span> : null}
        </>
      ),
    },
    { key: "type", label: "Type", render: (row) => <span className="badge bg-secondary">{row.group}</span> },
    { key: "default", label: "Default", render: (row) => <span className={`badge ${row.is_default ? "bg-success" : "bg-secondary"}`}>{row.is_default ? "Yes" : "No"}</span> },
    { key: "color", label: "Color", render: (row) => <span {...statusBadge(row.color)}>{row.color}</span> },
    { key: "created", label: "Created", render: (row) => <span title={formatDateTime(row.created_at, tz)}>{formatDate(row.created_at, tz)}</span> },
    {
      key: "actions",
      label: "Actions",
      width: "11%",
      render: (row) => (
        <div className="d-flex gap-1">
          {canUpdate ? <EditIcon href={`/admin/master/status/${String(row._id)}/edit`} title="Edit Status" /> : null}
          {canDelete && !row.is_system ? (
            <DeleteIcon name={row.name} run={deleteStatusAction.bind(null, String(row._id))} listHref="/admin/master/status" editingThis={String(row._id) === id} />
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="mt-3">
      <Flash params={params} messages={MESSAGES} />
      <div className="row g-3">
        {showForm ? (
          <div className="col-md-4">
            <StatusForm
              key={id ?? "new"}
              types={types}
              record={
                record
                  ? { id: String(record._id), name: record.name, type: record.group, color: record.color, shortDescr: record.short_descr ?? "", isDefault: record.is_default ?? false, isSystem: record.is_system }
                  : null
              }
            />
          </div>
        ) : null}
        <div className={showForm ? "col-md-8" : "col-12"}>
          <DataTable basePath="/admin/master/status" columns={columns} page={page} query={query} rowKey={(row) => String(row._id)} emptyText="No status records found." />
        </div>
      </div>
    </div>
  );
}
