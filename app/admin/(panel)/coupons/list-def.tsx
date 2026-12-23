import Link from "next/link";
import type { ListDef } from "@/components/admin/record-list-page";
import { formatDateTime, timeAgo } from "@/lib/format";
import { Coupon } from "@/models/Coupon";

const TYPE: Record<string, string> = { percentage: "Percentage", fixed: "Fixed amount", free_shipping: "Free shipping", buy_x_get_y: "Buy X Get Y" };

export const couponList: ListDef = {
  moduleKey: "coupons",
  module: "Coupon",
  model: Coupon,
  basePath: "/admin/coupons",
  plural: "Coupons",
  singular: "Coupon",
  createLabel: "Add Coupon",
  searchFields: ["code", "description"],
  columns: ({ now, trash, timezone }) => [
    { key: "code", label: "Code", render: (row) => (trash ? <code>{row.code}</code> : <Link href={`/admin/coupons/${row._id}/edit`} className="fw-semibold"><code>{row.code}</code></Link>) },
    { key: "type", label: "Type", width: "12%", render: (row) => TYPE[row.type] ?? row.type },
    {
      key: "discount",
      label: "Discount",
      width: "10%",
      render: (row) => (
        <>
          {row.type === "percentage" ? `${row.value}%${row.max_discount ? ` (max ${row.max_discount})` : ""}` : row.type === "fixed" ? row.value : row.type === "buy_x_get_y" ? `Buy ${row.buy_qty} get ${row.get_qty}${row.get_percent === 100 ? " free" : ` −${row.get_percent}%`}` : "—"}
          {row.auto_apply ? <div><span className="badge bg-info-subtle text-info-emphasis">Auto</span></div> : null}
          {row.stackable ? <div><span className="badge bg-secondary-subtle text-secondary-emphasis">Stackable</span></div> : null}
        </>
      ),
    },
    { key: "dates", label: "Valid", width: "18%", render: (row) => <span className="small">{row.starts_at ? formatDateTime(row.starts_at, timezone) : "Now"} → {row.ends_at ? formatDateTime(row.ends_at, timezone) : "no end"}</span> },
    { key: "usage", label: "Usage", width: "9%", render: (row) => `${row.used_count}${row.usage_limit ? ` / ${row.usage_limit}` : ""}` },
    { key: "min", label: "Min. order", width: "9%", render: (row) => row.min_subtotal || "—" },
    { key: "status", label: "Status", width: "9%", render: (row) => (row.active && (!row.ends_at || new Date(row.ends_at).getTime() > now) ? <span className="badge bg-success">Active</span> : <span className="badge bg-secondary">{row.active ? "Expired" : "Inactive"}</span>) },
    trash ? { key: "deleted", label: "Deleted", width: "9%", render: (row) => timeAgo(row.deleted_at, now) } : { key: "created", label: "Created", width: "9%", render: (row) => timeAgo(row.created_at, now) },
  ],
  messages: { created: "Coupon created successfully!", updated: "Coupon updated successfully!" },
  filters: [
    {
      name: "status",
      label: "Status",
      options: [
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
        { value: "expired", label: "Expired" },
        { value: "scheduled", label: "Not started yet" },
      ],
      query: (value, now) =>
        value === "active"
          ? { active: true, $and: [{ $or: [{ ends_at: null }, { ends_at: { $gt: now } }] }, { $or: [{ starts_at: null }, { starts_at: { $lte: now } }] }] }
          : value === "inactive"
            ? { active: false }
            : value === "expired"
              ? { ends_at: { $ne: null, $lte: now } }
              : { starts_at: { $gt: now } },
    },
    {
      name: "type",
      label: "Type",
      options: Object.entries(TYPE).map(([value, label]) => ({ value, label })),
      query: (value) => ({ type: value }),
    },
    {
      name: "auto",
      label: "Applied",
      options: [
        { value: "auto", label: "Automatically" },
        { value: "code", label: "With the code" },
      ],
      query: (value) => (value === "auto" ? { auto_apply: true } : { auto_apply: { $ne: true } }),
    },
  ],
};
