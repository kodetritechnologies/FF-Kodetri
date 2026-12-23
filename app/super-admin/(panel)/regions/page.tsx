import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";
import { requireSuperAdmin } from "@/lib/platform/auth";
import {
  distinctPlatformRegionTypes,
  listPlatformCurrencies,
  listPlatformRegions,
  type PlatformRegionItem,
} from "@/lib/platform/masters";
import { superDeleteRegionAction, superToggleRegionAction } from "../masters-actions";
import { PlatformRegionEditorCard } from "./region-editor";
import { RegionsTreeTable, type RegionTreeNode } from "./regions-tree-table";

export const metadata: Metadata = { title: "Regions" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

function sortRegions(list: PlatformRegionItem[]): PlatformRegionItem[] {
  return [...list].sort(
    (a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.name.localeCompare(b.name),
  );
}

function buildRegionTree(regions: PlatformRegionItem[]): {
  roots: RegionTreeNode[];
  ancestorsOf: (id: string) => string[];
} {
  const byId = new Map(regions.map((r) => [r.id, r]));
  const byParent = new Map<string | null, PlatformRegionItem[]>();
  for (const item of regions) {
    const key = item.parent && byId.has(item.parent) ? item.parent : null;
    const list = byParent.get(key) ?? [];
    list.push(item);
    byParent.set(key, list);
  }
  for (const [key, list] of byParent.entries()) {
    byParent.set(key, sortRegions(list));
  }

  const toNode = (item: PlatformRegionItem, depth: number): RegionTreeNode => ({
    item,
    children:
      depth < 6
        ? (byParent.get(item.id) ?? []).map((child) => toNode(child, depth + 1))
        : [],
  });

  const roots = (byParent.get(null) ?? []).map((item) => toNode(item, 0));

  const ancestorsOf = (id: string): string[] => {
    const out: string[] = [];
    const seen = new Set<string>([id]);
    let cur = byId.get(id)?.parent ?? null;
    while (cur && !seen.has(cur) && byId.has(cur)) {
      seen.add(cur);
      out.push(cur);
      cur = byId.get(cur)?.parent ?? null;
    }
    return out;
  };

  return { roots, ancestorsOf };
}

export default async function SuperAdminRegionsPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; saved?: string; count?: string; type?: string; q?: string; page?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;

  const [regions, types, currencies] = await Promise.all([
    listPlatformRegions(),
    distinctPlatformRegionTypes(),
    listPlatformCurrencies({ activeOnly: true }),
  ]);

  const editingRaw = params.edit ? regions.find((r) => r.id === params.edit) ?? null : null;
  const editing = editingRaw
    ? {
        id: editingRaw.id,
        name: editingRaw.name,
        type: editingRaw.type,
        parent: editingRaw.parent,
        currencyId: editingRaw.currencyId,
        isFeatured: editingRaw.isFeatured,
      }
    : null;

  const filterType = (params.type ?? "").trim().toLowerCase();
  const searchQuery = (params.q ?? "").trim().toLowerCase();
  const treeMode = !filterType && !searchQuery;

  let nodes: RegionTreeNode[];
  let totalCount: number;
  let totalSummary: string;
  let initialExpandedIds: string[] = [];

  if (treeMode) {
    const { roots, ancestorsOf } = buildRegionTree(regions);
    totalCount = roots.length;
    totalSummary = `${roots.length} countries · ${regions.length} total`;
    if (editingRaw) initialExpandedIds = ancestorsOf(editingRaw.id);
    nodes = roots;
  } else {
    const matching = sortRegions(
      regions.filter((r) => {
        if (filterType && r.type !== filterType) return false;
        if (searchQuery) {
          const matchesName = r.name.toLowerCase().includes(searchQuery);
          const matchesParent = (r.parentName ?? "").toLowerCase().includes(searchQuery);
          if (!matchesName && !matchesParent) return false;
        }
        return true;
      }),
    );
    totalCount = matching.length;
    totalSummary = `${totalCount} matching`;
    nodes = matching.map((item) => ({ item, children: [] }));
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  let requestedPage = Number.parseInt(params.page ?? "", 10);
  if (!Number.isFinite(requestedPage) && treeMode && editingRaw) {
    const rootId = initialExpandedIds.at(-1) ?? editingRaw.id;
    const rootIndex = nodes.findIndex((n) => n.item.id === rootId);
    if (rootIndex >= 0) requestedPage = Math.floor(rootIndex / PAGE_SIZE) + 1;
  }
  const currentPage = Math.min(totalPages, Math.max(1, Number.isFinite(requestedPage) ? requestedPage : 1));
  const pagedNodes = nodes.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const countByType = new Map<string, number>();
  for (const r of regions) {
    countByType.set(r.type, (countByType.get(r.type) ?? 0) + 1);
  }

  const buildUrl = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const merged: Record<string, string | undefined> = {
      type: filterType || undefined,
      q: searchQuery || undefined,
      page: undefined,
      ...patch,
    };
    for (const [k, v] of Object.entries(merged)) {
      if (v) q.set(k, v);
    }
    const qs = q.toString();
    return qs ? `/super-admin/regions?${qs}` : "/super-admin/regions";
  };

  const treeOptions = regions.map((r) => ({ id: r.id, name: r.name, type: r.type, parent: r.parent }));

  return (
    <>
      <PageHeader
        title="Regions"
        description="Manage hierarchical countries, states, cities, and custom regions selectable during admin registration."
      />

      {params.saved === "updated" || params.saved === "created" ? (
        <AutoDismissAlert
          className="alert alert-success py-2 px-3 small"
          durationMs={2000}
          clearUrlParams
          resetKey={`${params.saved}:${params.count ?? ""}`}
        >
          {params.saved === "updated"
            ? "Region updated successfully."
            : params.count
              ? `Created ${params.count} region(s).`
              : "Region created successfully."}
        </AutoDismissAlert>
      ) : null}

      <div className="row g-4 align-items-start">
        <div className="col-lg-4">
          <PlatformRegionEditorCard
            key={editing?.id ?? "new"}
            editing={editing}
            types={types}
            regions={treeOptions}
            currencies={currencies}
          />
        </div>

        <div className="col-lg-8 u-stack">
          <div className="card">
            <div className="card-body py-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div className="d-flex flex-wrap gap-1">
                <Link
                  href={buildUrl({ type: undefined, page: undefined })}
                  className={`btn btn-sm ${!filterType ? "btn-primary" : "btn-outline-secondary"}`}
                >
                  All ({regions.length})
                </Link>
                {["country", "state", "city"]
                  .filter((t) => countByType.has(t))
                  .map((t) => (
                    <Link
                      key={t}
                      href={buildUrl({ type: t, page: undefined })}
                      className={`btn btn-sm text-capitalize ${filterType === t ? "btn-primary" : "btn-outline-secondary"}`}
                    >
                      {t} ({countByType.get(t)})
                    </Link>
                  ))}
              </div>
              <form method="get" action="/super-admin/regions" className="d-flex gap-1">
                {filterType ? <input type="hidden" name="type" value={filterType} /> : null}
                <input
                  type="search"
                  name="q"
                  className="form-control form-control-sm"
                  style={{ width: 200 }}
                  placeholder="Search country, state, city..."
                  defaultValue={params.q ?? ""}
                />
                <button type="submit" className="btn btn-outline-primary btn-sm">
                  Search
                </button>
              </form>
            </div>
          </div>

          <RegionsTreeTable
            nodes={pagedNodes}
            treeMode={treeMode}
            totalSummary={totalSummary}
            editingId={editing?.id}
            initialExpandedIds={initialExpandedIds}
            queryState={{
              type: filterType || undefined,
              q: params.q?.trim() || undefined,
              page: currentPage,
            }}
            onToggle={superToggleRegionAction}
            onDelete={superDeleteRegionAction}
            footer={
              totalPages > 1 ? (
                <div className="card-footer bg-white d-flex justify-content-between align-items-center py-2 px-3 small">
                  <span className="text-body-secondary">
                    Page {currentPage} of {totalPages}
                  </span>
                  <div className="d-flex gap-1">
                    {currentPage > 1 ? (
                      <Link
                        href={buildUrl({ page: String(currentPage - 1) })}
                        className="btn btn-outline-secondary btn-sm"
                      >
                        Previous
                      </Link>
                    ) : null}
                    {currentPage < totalPages ? (
                      <Link
                        href={buildUrl({ page: String(currentPage + 1) })}
                        className="btn btn-outline-secondary btn-sm"
                      >
                        Next
                      </Link>
                    ) : null}
                  </div>
                </div>
              ) : null
            }
          />
        </div>
      </div>
    </>
  );
}
