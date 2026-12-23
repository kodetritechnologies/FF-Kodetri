import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { Inventory } from "@/models/Inventory";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Region } from "@/models/Region";
import { Warehouse } from "@/models/Warehouse";
import { WAREHOUSE_MENU } from "../menu";
import { StockTable } from "./stock-table";

export const metadata: Metadata = { title: "Warehouse" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { active: "Active", inactive: "Inactive", maintenance: "Under Maintenance", full: "Full" };

export default async function WarehousePage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePermission("Warehouse", "view");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const warehouse = await Warehouse.findOne({ _id: id, deleted_at: null }).lean();
  if (!warehouse) notFound();
  const [regions, rows] = await Promise.all([
    Region.find({ _id: { $in: [warehouse.country, warehouse.state, warehouse.city].filter(Boolean) } }).select("name").lean(),
    Inventory.find({ warehouse: warehouse._id }).sort({ updated_at: -1 }).limit(2000).lean(),
  ]);
  const [variants, products] = await Promise.all([
    ProductVariant.find({ _id: { $in: rows.map((row) => row.variant) } }).select("name sku product is_default").lean(),
    Product.find({ _id: { $in: rows.map((row) => row.product) } }).select("name deleted_at").lean(),
  ]);
  const region = new Map(regions.map((row) => [String(row._id), row.name]));
  const variant = new Map(variants.map((row) => [String(row._id), row]));
  const product = new Map(products.map((row) => [String(row._id), row]));
  const items = rows
    .map((row) => {
      const v = variant.get(String(row.variant));
      const p = product.get(String(row.product));
      if (!v || !p) return null;
      return { variant: String(row.variant), productId: String(row.product), product: p.name, variantName: v.is_default && v.name === p.name ? "" : v.name, sku: v.sku, quantity: row.quantity, trashed: p.deleted_at !== null };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  const total = items.reduce((sum, item) => sum + item.quantity, 0);
  const place = [warehouse.address, region.get(String(warehouse.city)), region.get(String(warehouse.state)), region.get(String(warehouse.country)), warehouse.pincode].filter(Boolean).join(", ");

  return (
    <>
      <ModuleBar
        label={warehouse.name}
        items={WAREHOUSE_MENU}
        extra={
          <div className="d-flex gap-2">
            <Link href={`/admin/warehouses/${id}/logs`} className="btn btn-outline-secondary">
              <i className="bi bi-clock-history me-1" aria-hidden="true" />
              Inventory Logs
            </Link>
            {can(admin.access, "Warehouse", "update") ? (
              <Link href={`/admin/warehouses/${id}/edit`} className="btn btn-outline-primary">
                <i className="bi bi-pencil me-1" aria-hidden="true" />
                Edit
              </Link>
            ) : null}
          </div>
        }
      />
      <div className="row g-3 mb-3">
        <div className="col-md-4">
          <div className="card h-100">
            <div className="card-header card-header-dark">Warehouse Information</div>
            <div className="card-body small">
              <div className="fs-6 fw-semibold">
                {warehouse.name} {warehouse.is_default ? <span className="badge bg-primary">Default</span> : null}
              </div>
              <div>Status: {STATUS[warehouse.status] ?? warehouse.status}</div>
              {warehouse.description ? <div className="text-body-secondary mt-1">{warehouse.description}</div> : null}
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card h-100">
            <div className="card-header card-header-dark">Contact Details</div>
            <div className="card-body small">
              <div>Phone: {warehouse.phone || "—"}</div>
              <div>Email: {warehouse.email || "—"}</div>
              <div>Emergency: {warehouse.emergency_contact || "—"}</div>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card h-100">
            <div className="card-header card-header-dark">Address Information</div>
            <div className="card-body small">
              <div>{place || "—"}</div>
              {warehouse.latitude !== null && warehouse.longitude !== null ? (
                <a href={`https://www.openstreetmap.org/?mlat=${warehouse.latitude}&mlon=${warehouse.longitude}#map=16/${warehouse.latitude}/${warehouse.longitude}`} target="_blank" rel="noreferrer">
                  <i className="bi bi-geo-alt me-1" aria-hidden="true" />
                  Open the map
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </div>
      <StockTable warehouse={id} items={items} total={total} canUpdate={can(admin.access, "Warehouse", "update")} />
    </>
  );
}
