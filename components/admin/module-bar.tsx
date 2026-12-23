import Link from "next/link";
import type { ReactNode } from "react";
import type { ListQuery } from "@/lib/paginate";
import { SearchBox } from "./data-table";
import { MenuButton } from "./menu-button";

export interface ModuleMenuItem {
  href: string;
  label: string;
  icon: string;
}

/**
 * The bar at the top of every module screen: a dropdown named after the current screen with
 * links to the module's other screens, action buttons, and the search form on the right.
 */
export function ModuleBar({
  label,
  items,
  addHref,
  extra,
  search,
}: {
  /** Text on the dropdown button, e.g. "All Pages". */
  label: string;
  items: ModuleMenuItem[];
  /** Shows the "Add New" button when set. */
  addHref?: string;
  extra?: ReactNode;
  search?: { basePath: string; query: ListQuery; placeholder?: string; keep?: Record<string, string> };
}) {
  return (
    <div className="page-bar">
      <div className="d-flex flex-wrap align-items-center gap-2">
        {items.length ? <MenuButton label={label} items={items} /> : <h1 className="page-title mb-0 me-1">{label}</h1>}
        {addHref ? (
          <Link href={addHref} className="btn btn-primary">
            <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Add New
          </Link>
        ) : null}
        {extra}
      </div>
      {search ? <SearchBox basePath={search.basePath} query={search.query} placeholder={search.placeholder} keep={search.keep} /> : null}
    </div>
  );
}

/** Icon-only button used in the Actions column of list tables. */
export function RowIconLink({ href, icon, title }: { href: string; icon: string; title: string }) {
  return (
    <Link href={href} className="btn btn-sm btn-ghost-primary" title={title} aria-label={title}>
      <i className={`bi bi-${icon}`} aria-hidden="true" />
    </Link>
  );
}

/** Icon-only button handled by <RecordList>: trash, restore, delete or duplicate a row. */
export function RowIconAction({
  action,
  id,
  icon,
  title,
  tone = "primary",
}: {
  action: "trash" | "restore" | "delete" | "duplicate";
  id: string;
  icon: string;
  title: string;
  tone?: "primary" | "danger" | "success";
}) {
  return (
    <button type="button" className={`btn btn-sm btn-ghost-${tone}`} data-row-action={action} data-id={id} title={title} aria-label={title}>
      <i className={`bi bi-${icon}`} aria-hidden="true" />
    </button>
  );
}
