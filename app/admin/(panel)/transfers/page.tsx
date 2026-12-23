import type { Metadata } from "next";
import Link from "next/link";
import { DataTable, type Column } from "@/components/admin/data-table";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { paginate, readListQuery, searchFilter } from "@/lib/paginate";
import { getSite } from "@/lib/site";
import { StockTransfer, type StockTransferDoc } from "@/models/StockTransfer";
import { Warehouse } from "@/models/Warehouse";
import { WAREHOUSE_MENU } from "../warehouses/menu";
import { TRANSFER_BADGE } from "./badges";

export const metadata: Metadata = { title: "Inter-Warehouse Transfers" };
export const dynamic = "force-dynamic";

type Row = StockTransferDoc & { _id: unknown; created_at: Date };

export default async function TransfersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("Warehouse", "view");
  const query = readListQuery(await searchParams, [], { sort: "", dir: "desc" });
  await connectDb();
  const [page, site, warehouses] = await Promise.all([
    paginate<Row>(StockTransfer, searchFilter(query.q, ["number", "note", "items.name", "items.sku"]), { page: query.page, limit: query.count, sort: { created_at: -1 } }),
    getSite(),
    Warehouse.find().select("name").lean(),
  ]);
  const name = new Map(warehouses.map((row) => [String(row._id), row.name]));
  const columns: Column<Row>[] = [
    { key: "number", label: "Transfer #", render: (row) => <Link href={`/admin/transfers/${row._id}`} className="fw-semibold">{row.number}</Link> },
    { key: "from", label: "Source", render: (row) => name.get(String(row.from)) ?? "—" },
    { key: "to", label: "Destination", render: (row) => name.get(String(row.to)) ?? "—" },
    { key: "items", label: "Items", width: "10%", render: (row) => `${row.items.length} (${row.items.reduce((sum, item) => sum + (item.quantity ?? 0), 0)} units)` },
    { key: "status", label: "Status", width: "10%", render: (row) => <span className={`badge text-capitalize ${TRANSFER_BADGE[row.status] ?? "bg-secondary"}`}>{row.status}</span> },
    { key: "date", label: "Date", width: "16%", render: (row) => formatDateTime(row.created_at, site?.timezone) },
    { key: "actions", label: "Actions", width: "8%", render: (row) => <Link href={`/admin/transfers/${row._id}`} className="btn btn-sm btn-ghost-primary" title="View"><i className="bi bi-eye" aria-hidden="true" /></Link> },
  ];
  return (
    <>
      <ModuleBar label="Inter-Warehouse Transfers" items={WAREHOUSE_MENU} addHref="/admin/transfers/create" search={{ basePath: "/admin/transfers", query, placeholder: "Transfer #, product or SKU" }} />
      <DataTable basePath="/admin/transfers" columns={columns} page={page} query={query} rowKey={(row) => String(row._id)} emptyText="No transfers yet." />
    </>
  );
}
