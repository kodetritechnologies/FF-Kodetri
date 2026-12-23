import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { EDITABLE_STATUSES } from "@/lib/store/admin-order";
import { Customer } from "@/models/Customer";
import { Order } from "@/models/Order";
import { ProductVariant } from "@/models/ProductVariant";
import { Warehouse } from "@/models/Warehouse";
import { CreateOrderForm, type OrderAddress } from "../../create/create-order-form";
import { ORDER_MENU } from "../../menu";

export const metadata: Metadata = { title: "Edit Order" };
export const dynamic = "force-dynamic";

const toAddress = (row: Partial<Record<keyof OrderAddress, string | null>> | null | undefined): OrderAddress => ({
  name: row?.name ?? "",
  company: row?.company ?? "",
  phone: row?.phone ?? "",
  line1: row?.line1 ?? "",
  landmark: row?.landmark ?? "",
  city: row?.city ?? "",
  pincode: row?.pincode ?? "",
  country_id: row?.country_id ?? "",
  state_id: row?.state_id ?? "",
});

/** Orders → Edit Order: the create screen, filled with the order. */
export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("Order", "update");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const order = await Order.findOne({ _id: id, deleted_at: null }).lean();
  if (!order) notFound();
  if (!(EDITABLE_STATUSES as readonly string[]).includes(order.status) || order.payments.some((payment) => payment.status === "refunded")) redirect(`/admin/orders/${id}`);
  const [customer, warehouses, variants] = await Promise.all([
    order.customer ? Customer.findById(order.customer).select("name company email phone").lean() : null,
    Warehouse.find({ deleted_at: null }).sort({ is_default: -1, name: 1 }).select("name is_default").lean(),
    ProductVariant.find({ _id: { $in: order.items.map((item) => item.variant).filter(Boolean) } }).select("track_stock stock").lean(),
  ]);
  const stockOf = new Map(variants.map((row) => [String(row._id), row.track_stock ? row.stock : null]));
  // Stock still held by this order counts as available while editing it.
  const held = (variant: string) => order.items.filter((item) => String(item.variant) === variant).reduce((sum, item) => sum + (item.allocations ?? []).reduce((total, row) => total + (row.quantity ?? 0), 0), 0);
  const used = [...new Set(order.items.flatMap((item) => (item.allocations ?? []).map((row) => String(row.warehouse))))];
  const shipping = toAddress(order.shipping_address);
  const billing = toAddress(order.billing);
  return (
    <>
      <ModuleBar label={`Edit Order #${order.number}`} items={ORDER_MENU} />
      <CreateOrderForm
        symbol={order.currency?.symbol ?? ""}
        warehouses={warehouses.map((row) => ({ id: String(row._id), name: row.name, isDefault: row.is_default }))}
        start={{
          orderId: id,
          number: order.number,
          customer: { id: String(order.customer ?? ""), name: customer?.name ?? order.billing?.name ?? "", company: customer?.company ?? "", email: order.email ?? "", phone: order.phone ?? "", addresses: [] },
          address: shipping,
          billing: JSON.stringify(billing) === JSON.stringify(shipping) ? null : billing,
          lines: order.items.map((item, index) => {
            const variant = item.variant ? String(item.variant) : "";
            const stock = variant ? stockOf.get(variant) : null;
            return { key: index + 1, variant: variant || undefined, name: item.variant_name ? `${item.name} — ${item.variant_name}` : item.name, sku: item.sku ?? "", price: String(item.unit_price), quantity: String(item.quantity), taxRate: variant ? "" : String(item.tax_rate ?? 0), stock: stock === null || stock === undefined ? null : stock + held(variant) };
          }),
          shipping: String(order.shipping ?? 0),
          discount: String(order.discount ?? 0),
          method: order.payment_method ?? "cod",
          warehouse: !order.stock_taken ? "none" : used.length === 1 ? used[0] : "",
          notes: order.notes ?? "",
        }}
      />
    </>
  );
}
