import type { Metadata } from "next";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { getSite } from "@/lib/site";
import { Warehouse } from "@/models/Warehouse";
import { ORDER_MENU } from "../menu";
import { CreateOrderForm } from "./create-order-form";

export const metadata: Metadata = { title: "Create Order" };

export default async function CreateOrderPage() {
  await requirePermission("Order", "create");
  await connectDb();
  const warehouses = await Warehouse.find({ deleted_at: null }).sort({ is_default: -1, name: 1 }).select("name is_default").lean();
  return (
    <>
      <ModuleBar label="Create Order" items={ORDER_MENU} />
      <CreateOrderForm symbol={(await getSite())?.currency?.symbol ?? ""} warehouses={warehouses.map((row) => ({ id: String(row._id), name: row.name, isDefault: row.is_default }))} />
    </>
  );
}
