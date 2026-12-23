import type { Metadata } from "next";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { WAREHOUSE_MENU } from "../menu";
import { WarehouseForm } from "../warehouse-form";

export const metadata: Metadata = { title: "Add Warehouse" };

export default async function CreateWarehousePage() {
  await requirePermission("Warehouse", "create");
  return (
    <>
      <ModuleBar label="Add Warehouse" items={WAREHOUSE_MENU} />
      <WarehouseForm values={{ name: "", status: "active", description: "", phone: "", email: "", emergencyContact: "", address: "", country: "", state: "", city: "", pincode: "", latitude: "", longitude: "", isDefault: false }} />
    </>
  );
}
