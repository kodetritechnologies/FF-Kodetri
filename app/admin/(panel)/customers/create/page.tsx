import type { Metadata } from "next";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { CustomerForm } from "../customer-form";
import { CUSTOMER_MENU } from "../menu";

export const metadata: Metadata = { title: "Add Customer" };

export default async function CreateCustomerPage() {
  await requirePermission("Customer", "create");
  return (
    <>
      <ModuleBar label="Add Customer" items={CUSTOMER_MENU} />
      <CustomerForm values={{ name: "", email: "", phone: "", status: "active", gender: "", dob: "", marketing: false }} />
    </>
  );
}
