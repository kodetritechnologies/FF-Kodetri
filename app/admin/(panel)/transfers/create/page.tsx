import type { Metadata } from "next";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { Warehouse } from "@/models/Warehouse";
import { WAREHOUSE_MENU } from "../../warehouses/menu";
import { TransferForm } from "./transfer-form";

export const metadata: Metadata = { title: "Initiate New Transfer" };
export const dynamic = "force-dynamic";

export default async function CreateTransferPage() {
  await requirePermission("Warehouse", "create");
  await connectDb();
  const warehouses = await Warehouse.find({ deleted_at: null }).sort({ is_default: -1, name: 1 }).select("name").lean();
  return (
    <>
      <ModuleBar label="Initiate New Transfer" items={WAREHOUSE_MENU} />
      <TransferForm warehouses={warehouses.map((row) => ({ id: String(row._id), name: row.name }))} />
    </>
  );
}
