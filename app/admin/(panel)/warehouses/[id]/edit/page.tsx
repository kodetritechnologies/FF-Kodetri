import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { Warehouse } from "@/models/Warehouse";
import { WAREHOUSE_MENU } from "../../menu";
import { WarehouseForm } from "../../warehouse-form";

export const metadata: Metadata = { title: "Edit Warehouse" };
export const dynamic = "force-dynamic";

export default async function EditWarehousePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("Warehouse", "update");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const row = await Warehouse.findOne({ _id: id, deleted_at: null }).lean();
  if (!row) notFound();
  const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));
  return (
    <>
      <ModuleBar label="Edit Warehouse" items={WAREHOUSE_MENU} extra={<Link href={`/admin/warehouses/${id}`} className="btn btn-outline-primary">View stock</Link>} />
      <Flash params={await searchParams} messages={{ created: "Warehouse created successfully!", updated: "Warehouse updated successfully!" }} />
      <WarehouseForm
        values={{ id, name: row.name, status: row.status, description: row.description, phone: row.phone, email: row.email, emergencyContact: row.emergency_contact, address: row.address, country: text(row.country), state: text(row.state), city: text(row.city), pincode: row.pincode, latitude: text(row.latitude), longitude: text(row.longitude), isDefault: row.is_default }}
      />
    </>
  );
}
