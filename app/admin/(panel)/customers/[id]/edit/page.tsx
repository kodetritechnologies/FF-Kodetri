import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { Customer } from "@/models/Customer";
import { CustomerForm } from "../../customer-form";
import { CUSTOMER_MENU } from "../../menu";

export const metadata: Metadata = { title: "Edit Customer" };
export const dynamic = "force-dynamic";

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("Customer", "update");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const row = await Customer.findOne({ _id: id, deleted_at: null }).lean();
  if (!row) notFound();
  return (
    <>
      <ModuleBar label="Edit Customer" items={CUSTOMER_MENU} />
      <CustomerForm values={{ id, name: row.name, email: row.email ?? "", phone: row.phone, status: row.status, gender: row.gender ?? "", dob: row.date_of_birth ?? "", marketing: row.marketing_opt_in }} />
    </>
  );
}
