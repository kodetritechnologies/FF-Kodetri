import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { dayIn } from "@/lib/analytics/stats";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { getSite } from "@/lib/site";
import { Coupon } from "@/models/Coupon";
import { Customer } from "@/models/Customer";
import { CouponForm } from "../../coupon-form";
import { couponChoices } from "../../form-data";

export const metadata: Metadata = { title: "Edit Coupon" };
export const dynamic = "force-dynamic";

const MENU = [
  { href: "/admin/coupons/create", label: "Add Coupon", icon: "pencil" },
  { href: "/admin/coupons", label: "All Coupons", icon: "list" },
  { href: "/admin/coupons/trash", label: "Trash Coupons", icon: "trash" },
];

export default async function EditCouponPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("Coupon", "update");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const row = await Coupon.findOne({ _id: id, deleted_at: null }).lean();
  if (!row) notFound();
  const timeZone = (await getSite())?.timezone ?? "UTC";
  const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));
  const customers = row.customers?.length ? await Customer.find({ _id: { $in: row.customers } }).select("name email").lean() : [];
  return (
    <>
      <ModuleBar label={`Edit Coupon ${row.code}`} items={MENU} />
      <Flash params={await searchParams} messages={{ updated: "Coupon updated successfully!" }} />
      <CouponForm
        {...await couponChoices()}
        values={{ id, code: row.code, description: row.description, type: row.type, value: text(row.value), maxDiscount: text(row.max_discount), minSubtotal: text(row.min_subtotal), startsAt: row.starts_at ? dayIn(row.starts_at, timeZone) : "", endsAt: row.ends_at ? dayIn(row.ends_at, timeZone) : "", usageLimit: text(row.usage_limit), perCustomer: text(row.per_customer_limit), firstOrder: row.first_order_only, products: row.products.map(String), categories: row.categories.map(String), active: row.active, used: row.used_count, customers: customers.map((item) => ({ id: String(item._id), name: item.name || item.email || "Customer", email: item.email ?? "" })), buyQty: text(row.buy_qty ?? 1), getQty: text(row.get_qty ?? 1), getPercent: text(row.get_percent ?? 100), autoApply: row.auto_apply === true, stackable: row.stackable === true, priority: text(row.priority ?? 0) }}
      />
    </>
  );
}
