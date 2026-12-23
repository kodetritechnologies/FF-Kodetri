import type { Metadata } from "next";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { CouponForm } from "../coupon-form";
import { couponChoices } from "../form-data";

export const metadata: Metadata = { title: "Add Coupon" };

const MENU = [
  { href: "/admin/coupons/create", label: "Add Coupon", icon: "pencil" },
  { href: "/admin/coupons", label: "All Coupons", icon: "list" },
  { href: "/admin/coupons/trash", label: "Trash Coupons", icon: "trash" },
];

export default async function CreateCouponPage() {
  await requirePermission("Coupon", "create");
  const choices = await couponChoices();
  return (
    <>
      <ModuleBar label="Add Coupon" items={MENU} />
      <CouponForm {...choices} values={{ code: "", description: "", type: "percentage", value: "", maxDiscount: "", minSubtotal: "0", startsAt: "", endsAt: "", usageLimit: "0", perCustomer: "0", firstOrder: false, products: [], categories: [], active: true, used: 0, customers: [], buyQty: "1", getQty: "1", getPercent: "100", autoApply: false, stackable: false, priority: "0" }} />
    </>
  );
}
