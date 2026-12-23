import { notFound } from "next/navigation";
import { DataTable, type Column } from "@/components/admin/data-table";
import { BulkDelete, DeleteIcon, EditIcon } from "@/components/admin/master-ui";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/format";
import { distinctValues, isId } from "@/lib/master/common";
import { paginate, readListQuery } from "@/lib/paginate";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { Tag } from "@/models/Tag";
import { deleteTagsAction } from "./actions";
import { TagForm } from "./tag-form";

const MESSAGES = { created: "Tags have been created successfully.", updated: "Tag updated successfully!" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean Tag row
type Row = Record<string, any>;

/** Tags: form on the left, the list on the right. With an id, the form edits that tag. */
export async function TagsScreen({ id, searchParams }: { id?: string; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Tag", id ? "update" : "view");
  if (id && !isId(id)) notFound();
  const params = await searchParams;
  const query = readListQuery(params, [], { sort: "", dir: "desc" });

  await connectDb();
  const [record, page, types, site] = await Promise.all([
    id ? Tag.findById(id).lean() : null,
    paginate<Row>(Tag, {}, { page: query.page, limit: query.count, sort: { created_at: -1, _id: -1 } }),
    distinctValues(Tag, "type", ["blog"]),
    getSite(),
  ]);
  if (id && !record) notFound();

  const tz = site?.timezone ?? "UTC";
  const canCreate = can(admin.access, "Tag", "create");
  const canUpdate = can(admin.access, "Tag", "update");
  const canDelete = can(admin.access, "Tag", "delete");

  const columns: Column<Row>[] = [
    {
      key: "name",
      label: "Name & Slug",
      render: (row) => (
        <>
          <span className="fw-semibold d-block">{row.name}</span>
          <span className="text-body-secondary small">/{row.slug}</span>
        </>
      ),
    },
    { key: "type", label: "Type", render: (row) => <span className="badge bg-light text-body-secondary border">{row.type}</span> },
    { key: "created", label: "Created", render: (row) => <span title={formatDateTime(row.created_at, tz)}>{formatDate(row.created_at, tz)}</span> },
    { key: "updated", label: "Updated", render: (row) => <span title={formatDateTime(row.updated_at, tz)}>{formatDate(row.updated_at, tz)}</span> },
    {
      key: "actions",
      label: "Actions",
      width: "11%",
      render: (row) => (
        <div className="d-flex gap-1">
          {canUpdate ? <EditIcon href={`/admin/master/tags/${String(row._id)}/edit`} title="Edit Tag" /> : null}
          {canDelete ? (
            <DeleteIcon name={row.name} run={deleteTagsAction.bind(null, [String(row._id)])} listHref="/admin/master/tags" editingThis={String(row._id) === id} />
          ) : null}
        </div>
      ),
    },
  ];

  const showForm = id ? canUpdate : canCreate;

  return (
    <div className="mt-3">
      <Flash params={params} messages={MESSAGES} />
      <div className="row g-3">
        {showForm ? (
          <div className="col-md-4">
            <TagForm key={id ?? "new"} record={record ? { id: String(record._id), name: record.name, type: record.type } : null} types={types} />
          </div>
        ) : null}
        <div className={showForm ? "col-md-8" : "col-12"}>
          <BulkDelete run={deleteTagsAction}>
            <DataTable basePath="/admin/master/tags" columns={columns} page={page} query={query} rowKey={(row) => String(row._id)} emptyText="No tags found." selectable={canDelete} />
          </BulkDelete>
        </div>
      </div>
    </div>
  );
}
