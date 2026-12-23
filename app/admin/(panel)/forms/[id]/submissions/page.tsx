import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DataTable, SearchBox, type Column } from "@/components/admin/data-table";
import { RowIconAction, RowIconLink } from "@/components/admin/module-bar";
import { RecordList } from "@/components/admin/record-list";
import { requirePermission } from "@/lib/auth/current";
import { fieldKey, fieldLabel, FILE_TYPES } from "@/lib/forms/fields";
import { loadFormForSubmissions } from "@/lib/forms/load";
import type { StoredFile } from "@/lib/forms/uploads";
import { formatDateTime } from "@/lib/format";
import { paginate, readListQuery, searchFilter } from "@/lib/paginate";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { FormSubmission } from "@/models/FormSubmission";
import { DownloadButton } from "./download-button";

export const metadata: Metadata = { title: "Form Submissions" };
export const dynamic = "force-dynamic";

type Entry = { _id: unknown; values: Record<string, unknown>; created_at: Date };

export default async function SubmissionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePermission("FormSubmission", "view");
  const { id } = await params;
  const loaded = await loadFormForSubmissions(id);
  if (!loaded) notFound();
  const { form, fields, searchable } = loaded;
  const query = readListQuery(await searchParams, [], { sort: "", dir: "desc" });
  const [page, site] = await Promise.all([
    paginate<Entry>(
      FormSubmission,
      { form: form._id, ...searchFilter(query.q, searchable) },
      { page: query.page, limit: query.count, sort: { created_at: -1, _id: -1 } },
    ),
    getSite(),
  ]);
  const canDelete = can(admin.access, "FormSubmission", "delete");
  const basePath = `/admin/forms/${id}/submissions`;

  const columns: Column<Entry>[] = [
    ...fields.map((field) => ({
      key: field.id,
      label: fieldLabel(field),
      render: (row: Entry) => {
        const value = row.values?.[fieldKey(field)];
        if (FILE_TYPES.includes(field.type)) {
          const files = (Array.isArray(value) ? value : []) as StoredFile[];
          return files.length === 0 ? (
            "—"
          ) : (
            <div className="d-flex flex-column gap-1">
              {files.map((file) => (
                <a
                  key={file.path}
                  href={`/api/admin/form-files/${file.path}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm btn-outline-primary"
                >
                  <i className="bi bi-eye me-1" aria-hidden="true" />
                  View
                </a>
              ))}
            </div>
          );
        }
        const text = Array.isArray(value) ? value.join(", ") : String(value ?? "");
        return text ? (
          <span className="text-break">{text.length > 80 ? `${text.slice(0, 80)}…` : text}</span>
        ) : (
          "—"
        );
      },
    })),
    {
      key: "submitted",
      label: "Submitted At",
      className: "text-nowrap",
      render: (row) => formatDateTime(row.created_at, site?.timezone),
    },
    {
      key: "actions",
      label: "Actions",
      width: "8%",
      render: (row) => (
        <div className="d-flex gap-1">
          <RowIconLink href={`${basePath}/${row._id}`} icon="eye" title="View" />
          {canDelete ? (
            <RowIconAction
              action="delete"
              id={String(row._id)}
              icon="trash"
              title="Permanent Delete"
              tone="danger"
            />
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <RecordList moduleKey="form-submissions" trash noRestore>
      <div className="page-bar">
        <div className="d-flex align-items-center gap-2">
          <Link href="/admin/forms" className="btn btn-light" aria-label="Back to forms">
            <i className="bi bi-arrow-left" aria-hidden="true" />
          </Link>
          <h3 className="mb-0">{form.name}</h3>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <SearchBox basePath={basePath} query={query} />
          <DownloadButton formId={id} />
        </div>
      </div>
      <DataTable
        basePath={basePath}
        columns={columns}
        page={page}
        query={query}
        rowKey={(row) => String(row._id)}
        emptyText="No submissions found."
        selectable={canDelete}
      />
    </RecordList>
  );
}
