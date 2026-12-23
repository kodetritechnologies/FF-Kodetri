"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  InlineDeleteButton,
  type InlineActionResult,
} from "@/components/platform/inline-delete-button";
import type { PlatformRegionItem } from "@/lib/platform/masters";

export interface RegionTreeNode {
  item: PlatformRegionItem;
  children: RegionTreeNode[];
}

export function RegionsTreeTable({
  nodes,
  treeMode,
  totalSummary,
  editingId,
  initialExpandedIds,
  queryState,
  onToggle,
  onDelete,
  footer,
}: {
  nodes: RegionTreeNode[];
  treeMode: boolean;
  totalSummary: string;
  editingId?: string;
  initialExpandedIds: string[];
  queryState: { type?: string; q?: string; page?: number };
  onToggle: (formData: FormData) => Promise<void>;
  onDelete: (id: string) => Promise<InlineActionResult>;
  footer?: ReactNode;
}) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(initialExpandedIds));
  const [trackedEditId, setTrackedEditId] = useState<string | undefined>(editingId);

  if (trackedEditId !== editingId) {
    setTrackedEditId(editingId);
    if (initialExpandedIds.length > 0) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        for (const id of initialExpandedIds) next.add(id);
        return next;
      });
    }
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const buildEditHref = (id: string) => {
    const q = new URLSearchParams();
    if (queryState.type) q.set("type", queryState.type);
    if (queryState.q) q.set("q", queryState.q);
    if (queryState.page && queryState.page > 1) q.set("page", String(queryState.page));
    q.set("edit", id);
    return `/super-admin/regions?${q.toString()}`;
  };

  const renderRows = (
    list: RegionTreeNode[],
    depth: number,
    ancestorContinues: boolean[],
  ): ReactNode[] => {
    const rows: ReactNode[] = [];
    for (let idx = 0; idx < list.length; idx++) {
      const node = list[idx];
      const { item, children } = node;
      const isFirstRoot = depth === 0 && idx === 0;
      const isLast = idx === list.length - 1;
      const hasChildren = treeMode && children.length > 0;
      const isExpanded = hasChildren && expandedIds.has(item.id);

      rows.push(
        <tr key={item.id} className={item.id === editingId ? "table-active" : undefined}>
          <td className={treeMode ? "region-tree-cell" : undefined}>
            {treeMode ? (
              <div className="region-tree-row">
                {ancestorContinues.map((continues, level) => (
                  <span
                    key={level}
                    className={`region-tree-guide ${continues ? "has-line" : ""}`}
                    aria-hidden="true"
                  />
                ))}
                <span
                  className={`region-tree-guide has-line is-branch ${isFirstRoot ? "is-first" : ""} ${isLast ? "is-last" : ""}`}
                  aria-hidden="true"
                />
                <span
                  className={`region-tree-anchor ${hasChildren ? (isExpanded ? "is-expanded" : "") : "is-leaf"}`}
                >
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="region-tree-toggle"
                      aria-expanded={isExpanded}
                      aria-label={`${isExpanded ? "Collapse" : "Expand"} ${item.name}`}
                      title={`${isExpanded ? "Collapse" : "Expand"} (${children.length})`}
                    >
                      <i
                        className={`bi bi-${isExpanded ? "dash" : "plus"}`}
                        style={{ fontSize: "0.78rem" }}
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <span className="region-tree-leaf-dot" aria-hidden="true" />
                  )}
                </span>
                <div className="region-tree-label fw-semibold">
                  <span>{item.name}</span>
                  {hasChildren ? (
                    <span className="text-body-secondary fw-normal small">
                      ({children.length})
                    </span>
                  ) : null}
                  {item.isFeatured ? (
                    <span className="badge bg-info-subtle text-info-emphasis border ms-1">
                      Featured
                    </span>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="fw-semibold d-flex align-items-center">
                <span>
                  {item.name}
                  {item.isFeatured ? (
                    <span className="badge bg-info-subtle text-info-emphasis border ms-2">
                      Featured
                    </span>
                  ) : null}
                </span>
              </div>
            )}
          </td>
          <td>
            <span className="badge bg-light text-dark border text-capitalize">{item.type}</span>
          </td>
          <td className="small text-body-secondary">
            {item.parentName ? <span>{item.parentName}</span> : null}
            {item.parentName && item.currencyCode ? " · " : null}
            {item.currencyCode ? (
              <span>
                {item.currencyCode} {item.currencySymbol ?? ""}
              </span>
            ) : !item.parentName ? (
              "—"
            ) : null}
          </td>
          <td>
            <span className={`badge bg-${item.isActive ? "success" : "secondary"}`}>
              {item.isActive ? "Active" : "Hidden"}
            </span>
          </td>
          <td className="text-end">
            <div className="d-inline-flex flex-nowrap justify-content-end align-items-center gap-1">
              <Link
                href={buildEditHref(item.id)}
                className="btn btn-outline-primary btn-sm"
                title={`Edit ${item.name}`}
                aria-label={`Edit ${item.name}`}
              >
                <i className="bi bi-pencil" aria-hidden="true" />
              </Link>
              <form action={onToggle}>
                <input type="hidden" name="id" value={item.id} />
                <button
                  type="submit"
                  className="btn btn-outline-secondary btn-sm"
                  title={item.isActive ? `Hide ${item.name}` : `Show ${item.name}`}
                  aria-label={item.isActive ? `Hide ${item.name}` : `Show ${item.name}`}
                >
                  <i
                    className={`bi bi-${item.isActive ? "eye" : "eye-slash"}`}
                    aria-hidden="true"
                  />
                </button>
              </form>
              <InlineDeleteButton
                id={item.id}
                onDelete={onDelete}
                label={<i className="bi bi-trash" aria-hidden="true" />}
                ariaLabel={`Delete ${item.name}`}
                title={`Delete ${item.name}`}
              />
            </div>
          </td>
        </tr>,
      );

      if (isExpanded && depth < 6) {
        rows.push(...renderRows(children, depth + 1, [...ancestorContinues, !isLast]));
      }
    }
    return rows;
  };

  return (
    <div className="card">
      <div className="card-header card-header-dark d-flex justify-content-between align-items-center gap-2">
        <span>Regions</span>
        <div className="d-flex align-items-center gap-2">
          {treeMode && expandedIds.size > 0 ? (
            <button
              type="button"
              className="btn btn-outline-light btn-sm py-0 px-2"
              onClick={() => setExpandedIds(new Set())}
            >
              Collapse all
            </button>
          ) : null}
          <span className="badge bg-light text-dark">{totalSummary}</span>
        </div>
      </div>
      <div className="table-responsive">
        <table className="table table-hover align-middle mb-0">
          <thead>
            <tr>
              <th>Region</th>
              <th>Type</th>
              <th>Parent / Currency</th>
              <th>Status</th>
              <th className="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            {nodes.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center text-body-secondary py-4">
                  No matching regions found.
                </td>
              </tr>
            ) : (
              renderRows(nodes, 0, [])
            )}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}
