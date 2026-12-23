import Link from "next/link";
import type { ReactNode } from "react";
import type { ListQuery, Page } from "@/lib/paginate";
import { PerPageSelect } from "./per-page-select";

/** Builds a link to the same list with some query values changed. Empty values are dropped. */
export function listHref(basePath: string, current: Record<string, string>, changes: Record<string, string | number>) {
  const params = new URLSearchParams(current);
  for (const [key, value] of Object.entries(changes)) {
    if (value === "" || value === undefined) params.delete(key);
    else params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export interface Column<T> {
  key: string;
  label: ReactNode;
  /** Field to sort by when the header is clicked. Leave out for unsortable columns. */
  sort?: string;
  className?: string;
  width?: string;
  render: (row: T) => ReactNode;
}

/** Search form shown at the top right of list pages: box, "Search" and "Reset". */
export function SearchBox({
  basePath,
  query,
  keep = {},
  placeholder = "Search...",
}: {
  basePath: string;
  query: ListQuery;
  /** Other query values (filters) to carry along with the search. */
  keep?: Record<string, string>;
  placeholder?: string;
}) {
  return (
    <form action={basePath} className="d-flex align-items-center gap-2" role="search">
      {Object.entries(keep).map(([key, value]) =>
        value ? <input key={key} type="hidden" name={key} value={value} /> : null,
      )}
      <div className="input-group" style={{ maxWidth: 240 }}>
        <span className="input-group-text">
          <i className="bi bi-search" aria-hidden="true" />
        </span>
        <input name="q" defaultValue={query.q} placeholder={placeholder} aria-label="Search" className="form-control" />
      </div>
      <button type="submit" className="btn btn-primary">
        <i className="bi bi-search me-1" aria-hidden="true" /> Search
      </button>
      <Link href={listHref(basePath, keep, {})} className="btn btn-light border">
        <i className="bi bi-arrow-clockwise me-1" aria-hidden="true" /> Reset
      </Link>
    </form>
  );
}

function pageNumbers(current: number, total: number): Array<number | "gap"> {
  const wanted = new Set([1, total, current - 1, current, current + 1]);
  const pages = [...wanted].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  pages.forEach((n, index) => {
    if (index > 0 && n - pages[index - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

export function Pagination<T>({
  basePath,
  page,
  current,
}: {
  basePath: string;
  page: Page<T>;
  /** The query values that make up the current list view. */
  current: Record<string, string>;
}) {
  const from = page.total === 0 ? 0 : (page.page - 1) * page.limit + 1;
  const to = Math.min(page.total, page.page * page.limit);

  return (
    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mt-3">
      <div className="text-body-secondary">
        Showing {from} to {to} of {page.total} results.
      </div>
      <div className="d-flex align-items-center gap-2">
        <span className="text-body-secondary">Show:</span>
        <PerPageSelect basePath={basePath} current={current} value={page.limit} />
        <span className="text-body-secondary">per page</span>
      </div>
      {page.pages > 1 ? (
        <nav aria-label="Pages">
          <ul className="pagination mb-0">
            <li className={`page-item ${page.page === 1 ? "disabled" : ""}`}>
              <Link className="page-link" href={listHref(basePath, current, { page: Math.max(1, page.page - 1) })} aria-label="Previous">
                &laquo;
              </Link>
            </li>
            {pageNumbers(page.page, page.pages).map((n, index) =>
              n === "gap" ? (
                <li key={`gap-${index}`} className="page-item disabled">
                  <span className="page-link">...</span>
                </li>
              ) : (
                <li key={n} className={`page-item ${n === page.page ? "active" : ""}`}>
                  <Link className="page-link" href={listHref(basePath, current, { page: n })} aria-current={n === page.page ? "page" : undefined}>
                    {n}
                  </Link>
                </li>
              ),
            )}
            <li className={`page-item ${page.page === page.pages ? "disabled" : ""}`}>
              <Link className="page-link" href={listHref(basePath, current, { page: Math.min(page.pages, page.page + 1) })} aria-label="Next">
                &raquo;
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </div>
  );
}

export function DataTable<T>({
  basePath,
  columns,
  page,
  query,
  keep = {},
  rowKey,
  emptyText = "No records found",
  selectable = false,
}: {
  basePath: string;
  columns: Column<T>[];
  page: Page<T>;
  query: ListQuery;
  keep?: Record<string, string>;
  rowKey: (row: T) => string;
  emptyText?: string;
  /** Adds a checkbox column. Wrap the table in <BulkActions> to act on the ticked rows. */
  selectable?: boolean;
}) {
  const current: Record<string, string> = { ...keep };
  if (query.q) current.q = query.q;
  if (query.sort) current.sort = query.sort;
  if (query.dir) current.dir = query.dir;
  if (page.limit !== 20) current.count = String(page.limit);

  const span = columns.length + (selectable ? 1 : 0);

  return (
    <>
      <div className="card">
        <div className="table-responsive">
          <table className="table table-hover mb-0">
            <thead>
              <tr>
                {selectable ? (
                  <th style={{ width: 40 }}>
                    <input type="checkbox" className="form-check-input" data-select-all aria-label="Select all" />
                  </th>
                ) : null}
                {columns.map((column) => {
                  const active = column.sort && query.sort === column.sort;
                  const nextDir = active && query.dir === "asc" ? "desc" : "asc";
                  return (
                    <th
                      key={column.key}
                      className={column.className}
                      style={column.width ? { width: column.width } : undefined}
                      aria-sort={active ? (query.dir === "asc" ? "ascending" : "descending") : undefined}
                    >
                      {column.sort ? (
                        <Link
                          href={listHref(basePath, current, { sort: column.sort, dir: nextDir, page: "" })}
                          className="text-reset text-decoration-none"
                        >
                          {column.label}{" "}
                          {active ? <i className={`bi bi-arrow-${query.dir === "asc" ? "up" : "down"}`} aria-hidden="true" /> : null}
                        </Link>
                      ) : (
                        column.label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {page.items.length === 0 ? (
                <tr>
                  <td colSpan={span} className="text-center text-body-secondary py-4">
                    {query.q ? `No results for "${query.q}"` : emptyText}
                  </td>
                </tr>
              ) : (
                page.items.map((row) => {
                  const id = rowKey(row);
                  return (
                    <tr key={id}>
                      {selectable ? (
                        <td>
                          <input type="checkbox" className="form-check-input" data-select-row value={id} aria-label="Select row" />
                        </td>
                      ) : null}
                      {columns.map((column) => (
                        <td key={column.key} className={column.className}>
                          {column.render(row)}
                        </td>
                      ))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pagination basePath={basePath} page={page} current={current} />
    </>
  );
}
