import type { ReactNode } from "react";
import { duplicateRecordAction } from "@/app/admin/(panel)/dynamic-module/[slug]/actions";
import { DataTable, type Column } from "@/components/admin/data-table";
import { ModuleBar, RowIconAction, RowIconLink } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { RecordList } from "@/components/admin/record-list";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDate, formatDateTime, timeAgo } from "@/lib/format";
import { columnLabel, type ModuleField } from "@/lib/modules/fields";
import type { ModuleInfo } from "@/lib/modules/load";
import { loadLookups, showValue, type Lookups } from "@/lib/modules/values";
import { paginate, readListQuery, searchFilter } from "@/lib/paginate";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { ModuleRecord } from "@/models/ModuleRecord";
import { ColumnsButton, StatusSelect } from "./list-controls";
import { recordMenu } from "./record-form-page";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean record
type Row = Record<string, any>;

/** The time of this request, read outside the components so rendering stays pure. */
const requestTime = () => Date.now();

const strip = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** One value in a list cell. */
function FieldCell({ field, value, lookups, timezone }: { field: ModuleField; value: unknown; lookups: Lookups; timezone: string }): ReactNode {
  const shown = showValue(field, value, lookups);
  if (shown.kind === "empty") return <span className="text-body-secondary">—</span>;
  if (shown.kind === "files") {
    const [first] = shown.files;
    const more = shown.files.length > 1 ? <span className="badge bg-light text-dark border ms-1">+{shown.files.length - 1}</span> : null;
    if (first.kind === "image")
      return (
        <a href={first.url} target="_blank" rel="noreferrer" title={first.name}>
          {/* eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media */}
          <img src={first.url} alt={first.name} className="dm-thumb" loading="lazy" />
          {more}
        </a>
      );
    const icon = first.kind === "audio" ? "file-earmark-music" : first.kind === "video" ? "file-earmark-play" : "file-earmark-text";
    return (
      <a href={first.url} target="_blank" rel="noreferrer" className="small text-break">
        <i className={`bi bi-${icon} me-1`} aria-hidden="true" />
        {cut(first.name, 30)}
        {more}
      </a>
    );
  }
  if (field.type === "datepicker") return formatDate(String(value), timezone);
  const text = shown.html ? strip(shown.text) : shown.text;
  return <span title={text.length > 60 ? text : undefined}>{cut(text, 60)}</span>;
}

/** The record list (or its trash) of a Module Builder module. */
export async function RecordListPage({
  def,
  searchParams,
  trash = false,
}: {
  def: ModuleInfo;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  trash?: boolean;
}) {
  const admin = await requirePermission(def.permission, "view");
  const params = await searchParams;
  const basePath = trash ? `${def.basePath}/trash` : def.basePath;
  const query = readListQuery(params, [], { sort: "", dir: "desc" });
  const searchable = ["slug", ...def.fields.filter((field) => field.enable_search).map((field) => `data.${field.name}`)];

  await connectDb();
  const [page, site] = await Promise.all([
    paginate<Row>(
      ModuleRecord,
      { module: def.id, ...searchFilter(query.q, searchable), deleted_at: trash ? { $ne: null } : null },
      { page: query.page, limit: query.count, sort: trash ? { deleted_at: -1 } : { created_at: -1 } },
    ),
    getSite(),
  ]);
  const lookups = await loadLookups(def, page.items);
  const timezone = site?.timezone ?? "UTC";
  const now = requestTime();

  const canCreate = can(admin.access, def.permission, "create");
  const canUpdate = can(admin.access, def.permission, "update");
  const canTrash = can(admin.access, def.permission, "trash");
  const canDelete = can(admin.access, def.permission, "delete");

  const fieldByName = new Map(def.fields.map((field) => [field.name, field]));
  const renderValue = (name: string, row: Row): ReactNode => {
    if (name === "created_at" || name === "updated_at")
      return <span title={formatDateTime(row[name], timezone)}>{timeAgo(row[name], now)}</span>;
    if (name === "status") {
      if (canUpdate && !trash) return <StatusSelect moduleSlug={def.slug} id={String(row._id)} status={row.status} />;
      return <span className={`badge ${row.status === "inactive" ? "bg-secondary" : "bg-success"}`}>{row.status === "inactive" ? "Inactive" : "Active"}</span>;
    }
    const field = fieldByName.get(name);
    return field ? <FieldCell field={field} value={(row.data ?? {})[name]} lookups={lookups} timezone={timezone} /> : null;
  };

  const visible = def.listColumns.filter((column) => column.show);
  const columns: Column<Row>[] = visible.map((column) => ({
    key: column.name,
    label: [column.name, ...column.children].map((name) => columnLabel(name, def.fields)).join(" / "),
    render: (row) =>
      column.children.length ? (
        <div className="dm-cell-stack">
          <div>{renderValue(column.name, row)}</div>
          {column.children.map((child) => (
            <div key={child}>{renderValue(child, row)}</div>
          ))}
        </div>
      ) : (
        renderValue(column.name, row)
      ),
  }));
  if (trash)
    columns.push({ key: "deleted", label: "Deleted", width: "11%", render: (row) => <span title={formatDateTime(row.deleted_at, timezone)}>{timeAgo(row.deleted_at, now)}</span> });
  columns.push({
    key: "actions",
    label: "Actions",
    width: "10%",
    render: (row) => {
      const id = String(row._id);
      if (trash)
        return (
          <div className="d-flex gap-1">
            {canTrash ? <RowIconAction action="restore" id={id} icon="arrow-counterclockwise" title="Restore Record" tone="success" /> : null}
            {canDelete ? <RowIconAction action="delete" id={id} icon="trash" title="Permanent Delete" tone="danger" /> : null}
          </div>
        );
      return (
        <div className="d-flex gap-1">
          {canUpdate ? <RowIconLink href={`${def.basePath}/${id}/edit`} icon="pencil" title="Edit Data" /> : null}
          {canCreate ? <RowIconAction action="duplicate" id={id} icon="copy" title="Duplicate" /> : null}
          {def.softDelete ? (
            canTrash ? <RowIconAction action="trash" id={id} icon="trash" title="Move to Trash" tone="danger" /> : null
          ) : canDelete ? (
            <RowIconAction action="delete" id={id} icon="trash" title="Delete" tone="danger" />
          ) : null}
        </div>
      );
    },
  });

  const customise = canUpdate && !trash ? <ColumnsButton moduleSlug={def.slug} fields={def.fields.map((field) => ({ name: field.name, label: columnLabel(field.name, def.fields) }))} columns={def.listColumns} statusColumn={def.statusColumn} /> : null;
  const extra = (
    <>
      <span className="badge bg-light text-dark border fw-normal" title="Module slug">
        Slug: /{def.slug}
      </span>
      {customise}
      {def.exportToExcel && !trash ? (
        <a href={`/api/admin/dynamic-module/${def.slug}/export`} className="btn btn-outline-success">
          <i className="bi bi-file-earmark-spreadsheet me-1" aria-hidden="true" /> Export
        </a>
      ) : null}
      {def.enableApi && !trash ? (
        <a href={`/api/admin/dynamic-module/${def.slug}/postman`} className="btn btn-outline-secondary" title="Download a Postman collection of this module's API">
          <i className="bi bi-braces me-1" aria-hidden="true" /> API
        </a>
      ) : null}
      {trash && canDelete ? (
        <button type="button" className="btn btn-outline-danger" data-empty-trash>
          <i className="bi bi-trash-fill me-1" aria-hidden="true" /> Empty Trash
        </button>
      ) : null}
    </>
  );

  return (
    <RecordList moduleKey={`module:${def.slug}`} trash={trash || !def.softDelete} noRestore={!def.softDelete} onDuplicate={canCreate && !trash ? duplicateRecordAction.bind(null, def.slug) : undefined}>
      <ModuleBar
        label={trash ? `Trash ${def.name}` : `All ${def.name}`}
        items={recordMenu(def, canCreate)}
        addHref={canCreate && !trash ? `${def.basePath}/create` : undefined}
        extra={extra}
        search={{ basePath, query }}
      />
      <Flash params={params} messages={{ forbidden: "You do not have permission to do that.", not_found: "That record no longer exists." }} />
      {visible.length === 0 ? (
        <div className="card">
          <div className="card-body text-center py-5">
            <p className="text-body-secondary mb-3">Please select columns from module settings to view data.</p>
            {customise ?? null}
          </div>
        </div>
      ) : (
        <DataTable
          basePath={basePath}
          columns={columns}
          page={page}
          query={query}
          rowKey={(row) => String(row._id)}
          emptyText={trash ? `No Trash ${def.name} found` : `No ${def.name} found`}
          selectable={trash ? canTrash || canDelete : def.softDelete ? canTrash : canDelete}
        />
      )}
    </RecordList>
  );
}
