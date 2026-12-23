import Link from "next/link";
import type { AnyRow, ListDef } from "@/components/admin/record-list-page";
import { timeAgo } from "@/lib/format";
import { Customer } from "@/models/Customer";
import { Order } from "@/models/Order";

const STATUS: Record<string, string> = { active: "bg-success", inactive: "bg-secondary", blocked: "bg-danger" };

export const customerList: ListDef = {
  moduleKey: "customers",
  module: "Customer",
  model: Customer,
  basePath: "/admin/customers",
  plural: "Customers",
  singular: "Customer",
  createLabel: "Add Customer",
  searchFields: ["name", "email", "phone"],
  prepare: async (rows: AnyRow[]) => {
    const totals = await Order.aggregate<{ _id: unknown; orders: number; spent: number }>([
      { $match: { customer: { $in: rows.map((row) => row._id) }, deleted_at: null, status: { $nin: ["cancelled"] } } },
      { $group: { _id: "$customer", orders: { $sum: 1 }, spent: { $sum: { $cond: [{ $in: ["$payment_status", ["paid", "partially_paid"]] }, "$total", 0] } } } },
    ]);
    for (const row of rows) {
      const total = totals.find((item) => String(item._id) === String(row._id));
      row.orders = total?.orders ?? 0;
      row.spent = total?.spent ?? 0;
    }
  },
  columns: ({ now, trash }) => [
    {
      key: "name",
      label: "Name",
      render: (row) => (trash ? <span className="fw-semibold">{row.name}</span> : <Link href={`/admin/customers/${row._id}`} className="fw-semibold">{row.name}</Link>),
    },
    {
      key: "contact",
      label: "Contact",
      render: (row) => (
        <div className="small">
          <div className="text-break">{row.email || "—"}</div>
          <div className="text-body-secondary">{row.phone || ""}</div>
        </div>
      ),
    },
    { key: "orders", label: "Orders", width: "8%", render: (row) => row.orders },
    { key: "spent", label: "Spent", width: "10%", render: (row) => Number(row.spent).toLocaleString("en-IN", { maximumFractionDigits: 2 }) },
    { key: "status", label: "Status", width: "9%", render: (row) => <span className={`badge text-capitalize ${STATUS[row.status] ?? "bg-secondary"}`}>{row.status}</span> },
    { key: "login", label: "Last sign-in", width: "11%", render: (row) => (row.last_login_at ? timeAgo(row.last_login_at, now) : "—") },
    trash ? { key: "deleted", label: "Deleted", width: "10%", render: (row) => timeAgo(row.deleted_at, now) } : { key: "created", label: "Created", width: "10%", render: (row) => timeAgo(row.created_at, now) },
  ],
  messages: { created: "Customer created successfully!", updated: "Customer updated successfully!" },
};
