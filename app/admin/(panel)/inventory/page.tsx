import type { Metadata } from "next";
import Link from "next/link";
import { DataTable, type Column } from "@/components/admin/data-table";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { paginate, readListQuery, searchFilter } from "@/lib/paginate";
import { Inventory } from "@/models/Inventory";
import { Product } from "@/models/Product";
import { ProductVariant, type ProductVariantDoc } from "@/models/ProductVariant";
import { Warehouse } from "@/models/Warehouse";
import { WAREHOUSE_MENU } from "../warehouses/menu";

export const metadata: Metadata = { title: "Universal Inventory Overview" };
/** At or below this many in a warehouse, the cell is marked LOW. */
const LOW_STOCK = 5;

export const dynamic = "force-dynamic";

type Row = ProductVariantDoc & { _id: unknown };

export default async function InventoryOverviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("Warehouse", "view");
  const query = readListQuery(await searchParams, [], { sort: "", dir: "desc" });
  await connectDb();
  const live = await Product.find({ deleted_at: null, ...(query.q ? searchFilter(query.q, ["name"]) : {}) }).select("_id").limit(5000).lean();
  const bySku = query.q ? await ProductVariant.find(searchFilter(query.q, ["sku", "barcode", "name"])).select("product").limit(500).lean() : [];
  const productIds = [...new Set([...live.map((row) => String(row._id)), ...bySku.map((row) => String(row.product))])];
  const [page, warehouses] = await Promise.all([
    paginate<Row>(ProductVariant, { product: { $in: productIds }, track_stock: true }, { page: query.page, limit: query.count, sort: { product: 1, position: 1 } }),
    Warehouse.find({ deleted_at: null }).sort({ is_default: -1, name: 1 }).select("name").lean(),
  ]);
  const [products, stock] = await Promise.all([
    Product.find({ _id: { $in: page.items.map((row) => row.product) }, deleted_at: null }).select("name").lean(),
    Inventory.find({ variant: { $in: page.items.map((row) => String(row._id)) } }).lean(),
  ]);
  const productName = new Map(products.map((row) => [String(row._id), row.name]));
  const cell = (variant: unknown, warehouse: unknown) => stock.find((row) => String(row.variant) === String(variant) && String(row.warehouse) === String(warehouse))?.quantity;
  const columns: Column<Row>[] = [
    {
      key: "product",
      label: "Product Details",
      render: (row) => {
        const name = productName.get(String(row.product)) ?? "";
        return (
          <>
            <Link href={`/admin/products/${row.product}/edit`} className="fw-semibold">
              {name}
            </Link>
            {row.name !== name ? <div className="small text-body-secondary">{row.name}</div> : null}
          </>
        );
      },
    },
    { key: "sku", label: "SKU", width: "12%", render: (row) => row.sku || "—" },
    ...warehouses.map((warehouse) => ({
      key: String(warehouse._id),
      label: (
        <Link href={`/admin/warehouses/${warehouse._id}`} className="text-reset">
          {warehouse.name}
        </Link>
      ),
      render: (row: Row) => {
        const value = cell(row._id, warehouse._id);
        if (value === undefined) return <span className="text-body-secondary">—</span>;
        return (
          <span className={value <= LOW_STOCK ? "text-danger fw-semibold" : undefined}>
            {value}
            {value <= LOW_STOCK ? <span className="badge bg-danger-subtle text-danger ms-1" data-testid="low-stock">{value === 0 ? "OUT" : "LOW"}</span> : null}
          </span>
        );
      },
    })),
    { key: "total", label: "Total Stock", width: "10%", render: (row) => <strong className={row.stock > LOW_STOCK ? "" : "text-danger"}>{row.stock}</strong> },
  ];
  return (
    <>
      <ModuleBar label="Universal Inventory Overview" items={WAREHOUSE_MENU} search={{ basePath: "/admin/inventory", query, placeholder: "Name or SKU" }} />
      <DataTable basePath="/admin/inventory" columns={columns} page={page} query={query} rowKey={(row) => String(row._id)} emptyText="No products with stock tracking yet." />
    </>
  );
}
