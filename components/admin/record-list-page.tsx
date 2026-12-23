import type { Model } from "mongoose";
import { DataTable, type Column } from "@/components/admin/data-table";
import { ModuleBar, RowIconAction, RowIconLink } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { RecordList } from "@/components/admin/record-list";
import { requirePermission } from "@/lib/auth/current";
import type { RecordActionResult } from "@/lib/cms/record-actions";
import { connectDb } from "@/lib/db";
import { paginate, readListQuery, searchFilter, type ListQuery } from "@/lib/paginate";
import { can, type PermissionKey } from "@/lib/permissions";
import { getSite } from "@/lib/site";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows of any module
export type AnyRow = Record<string, any>;

export interface ListContext {
  /** Request time in ms, for "5 mins ago". */
  now: number;
  timezone: string;
  trash: boolean;
  basePath: string;
}

export interface ListDef {
  /** Key in lib/cms/registry, used by the shared trash/restore/delete actions. */
  moduleKey: string;
  module: PermissionKey;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>;
  basePath: string;
  /** Plural used in menus: "Pages" gives "All Pages", "Trash Pages". */
  plural: string;
  /** Singular used in titles and empty states: "Page". */
  singular: string;
  searchFields: string[];
  /** False for modules whose records are not created from the admin panel. */
  hasCreate?: boolean;
  createLabel?: string;
  columns: (context: ListContext) => Column<AnyRow>[];
  /** Columns for the trash screen. Defaults to `columns`. */
  trashColumns?: (context: ListContext) => Column<AnyRow>[];
  /** Extra data needed by the columns (looked up once per page of rows). */
  prepare?: (rows: AnyRow[]) => Promise<void>;
  duplicate?: (id: string) => Promise<RecordActionResult>;
  /** Text under the edit icon: "Edit Page". */
  editTitle?: string;
  messages?: Record<string, string>;
  /** More entries for the screen's dropdown menu. */
  extraMenu?: Array<{ href: string; label: string; icon: string }>;
  /** Dropdown filters above the list; each value becomes part of the query. */
  filters?: ListFilter[];
}

export interface ListFilter {
  name: string;
  label: string;
  options: Array<{ value: string; label: string }>;
  /** The database filter for a chosen value. */
  query: (value: string, now: Date) => Record<string, unknown>;
}

const BASE_MESSAGES: Record<string, string> = {
  forbidden: "You do not have permission to do that.",
  not_found: "That record no longer exists.",
};

/** Reads one page of rows plus what the columns need to render them. */
async function loadList(def: ListDef, query: ListQuery, trash: boolean, chosen: Record<string, string>) {
  await connectDb();
  const now = new Date();
  const filters = (def.filters ?? []).filter((filter) => chosen[filter.name]).map((filter) => filter.query(chosen[filter.name], now));
  const [page, site] = await Promise.all([
    paginate<AnyRow>(
      def.model,
      { ...searchFilter(query.q, def.searchFields), deleted_at: trash ? { $ne: null } : null, ...(filters.length ? { $and: filters } : {}) },
      { page: query.page, limit: query.count, sort: trash ? { deleted_at: -1 } : { created_at: -1 } },
    ),
    getSite(),
  ]);
  await def.prepare?.(page.items);
  const context: ListContext = { now: Date.now(), timezone: site?.timezone ?? "UTC", trash, basePath: def.basePath };
  return { page, context };
}

/** The list screen and the trash screen of a module, built from one definition. */
export async function RecordListPage({
  def,
  searchParams,
  trash = false,
}: {
  def: ListDef;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  trash?: boolean;
}) {
  const admin = await requirePermission(def.module, "view");
  const params = await searchParams;
  const basePath = trash ? `${def.basePath}/trash` : def.basePath;
  const query = readListQuery(params, [], { sort: "", dir: "desc" });
  // Only values the filter offers are used.
  const chosen = Object.fromEntries(
    (trash ? [] : (def.filters ?? []))
      .map((filter) => [filter.name, String(Array.isArray(params[filter.name]) ? params[filter.name]![0] : (params[filter.name] ?? ""))] as const)
      .filter(([name, value]) => def.filters!.find((filter) => filter.name === name)!.options.some((option) => option.value === value)),
  );

  const { page, context } = await loadList(def, query, trash, chosen);

  const canCreate = def.hasCreate !== false && can(admin.access, def.module, "create");
  const canUpdate = can(admin.access, def.module, "update");
  const canTrash = can(admin.access, def.module, "trash");
  const canDelete = can(admin.access, def.module, "delete");

  const columns = [...((trash ? def.trashColumns : undefined) ?? def.columns)(context)];
  columns.push({
    key: "actions",
    label: "Actions",
    width: "10%",
    render: (row) => {
      const id = String(row._id);
      if (trash) {
        return (
          <div className="d-flex gap-1">
            {canTrash ? <RowIconAction action="restore" id={id} icon="arrow-counterclockwise" title={`Restore ${def.singular}`} tone="success" /> : null}
            {canDelete ? <RowIconAction action="delete" id={id} icon="trash" title="Permanent Delete" tone="danger" /> : null}
          </div>
        );
      }
      return (
        <div className="d-flex gap-1">
          {canUpdate ? <RowIconLink href={`${def.basePath}/${id}/edit`} icon="pencil" title={def.editTitle ?? `Edit ${def.singular}`} /> : null}
          {def.duplicate && canCreate ? <RowIconAction action="duplicate" id={id} icon="copy" title={`Duplicate ${def.singular}`} /> : null}
          {canTrash ? <RowIconAction action="trash" id={id} icon="trash" title="Move to Trash" tone="danger" /> : null}
        </div>
      );
    },
  });

  const menu = [
    ...(canCreate ? [{ href: `${def.basePath}/create`, label: def.createLabel ?? `Create ${def.singular}`, icon: "pencil" }] : []),
    { href: def.basePath, label: `All ${def.plural}`, icon: "list" },
    { href: `${def.basePath}/trash`, label: `Trash ${def.plural}`, icon: "trash" },
    ...(def.extraMenu ?? []),
  ];

  return (
    <RecordList moduleKey={def.moduleKey} trash={trash} onDuplicate={def.duplicate}>
      <ModuleBar
        label={trash ? `Trash ${def.plural}` : `All ${def.plural}`}
        items={menu}
        addHref={canCreate ? `${def.basePath}/create` : undefined}
        extra={
          trash && canDelete ? (
            <button type="button" className="btn btn-outline-danger" data-empty-trash>
              <i className="bi bi-trash-fill me-1" aria-hidden="true" /> Empty Trash
            </button>
          ) : null
        }
        search={{ basePath, query, keep: chosen }}
      />
      <Flash params={params} messages={{ ...BASE_MESSAGES, ...def.messages }} />
      {!trash && def.filters?.length ? (
        <form className="d-flex flex-wrap align-items-end gap-2 mb-3" action={basePath} data-testid="list-filters">
          {query.q ? <input type="hidden" name="q" value={query.q} /> : null}
          {def.filters.map((filter) => (
            <div key={filter.name}>
              <label htmlFor={`lf-${filter.name}`} className="form-label small mb-1">
                {filter.label}
              </label>
              <select id={`lf-${filter.name}`} name={filter.name} className="form-select form-select-sm" defaultValue={chosen[filter.name] ?? ""}>
                <option value="">All</option>
                {filter.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <button type="submit" className="btn btn-sm btn-primary">
            Filter
          </button>
          {Object.keys(chosen).length ? (
            <a href={basePath} className="small">
              Clear
            </a>
          ) : null}
        </form>
      ) : null}
      <DataTable
        basePath={basePath}
        columns={columns}
        page={page}
        query={query}
        keep={chosen}
        rowKey={(row) => String(row._id)}
        emptyText={trash ? `No Trash ${def.singular} found` : `No ${def.singular} found`}
        selectable={trash ? canTrash || canDelete : canTrash}
      />
    </RecordList>
  );
}
