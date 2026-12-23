import Link from "next/link";
import type { AnyRow, ListDef } from "@/components/admin/record-list-page";
import { timeAgo } from "@/lib/format";
import { Inventory } from "@/models/Inventory";
import { Region } from "@/models/Region";
import { Warehouse } from "@/models/Warehouse";

const STATUS: Record<string, [string, string]> = { active: ["Active", "bg-success"], inactive: ["Inactive", "bg-secondary"], maintenance: ["Under Maintenance", "bg-warning text-dark"], full: ["Full", "bg-danger"] };


export const warehouseList: ListDef = {
  moduleKey: "warehouses",
  module: "Warehouse",
  model: Warehouse,
  basePath: "/admin/warehouses",
  plural: "Warehouses",
  singular: "Warehouse",
  createLabel: "Add Warehouse",
  searchFields: ["name", "pincode", "address"],
  prepare: async (rows: AnyRow[]) => {
    const ids = rows.flatMap((row) => [row.country, row.state, row.city]).filter(Boolean);
    const regions = new Map((await Region.find({ _id: { $in: ids } }).select("name").lean()).map((row) => [String(row._id), row.name]));
    const totals = await Inventory.aggregate<{ _id: unknown; n: number }>([{ $match: { warehouse: { $in: rows.map((row) => row._id) } } }, { $group: { _id: "$warehouse", n: { $sum: "$quantity" } } }]);
    const units = new Map(totals.map((row) => [String(row._id), row.n]));
    // Looked up once per page and kept on the rows, for the columns.
    for (const row of rows) {
      row.cityName = regions.get(String(row.city)) ?? "—";
      row.stateName = regions.get(String(row.state)) ?? "—";
      row.countryName = regions.get(String(row.country)) ?? "—";
      row.units = units.get(String(row._id)) ?? 0;
    }
  },
  columns: ({ now, trash }) => [
    {
      key: "name",
      label: "Name",
      render: (row) => (
        <>
          {trash ? <span className="fw-semibold">{row.name}</span> : <Link href={`/admin/warehouses/${row._id}`} className="fw-semibold">{row.name}</Link>}
          {row.is_default ? <span className="badge bg-primary ms-2">Default</span> : null}
          <div className="small text-body-secondary">{row.address}</div>
        </>
      ),
    },
    { key: "city", label: "City", width: "12%", render: (row) => row.cityName },
    { key: "state", label: "State", width: "12%", render: (row) => row.stateName },
    { key: "country", label: "Country", width: "12%", render: (row) => row.countryName },
    { key: "pincode", label: "Pincode", width: "9%", render: (row) => row.pincode || "—" },
    { key: "units", label: "Stock (units)", width: "10%", render: (row) => Number(row.units).toLocaleString() },
    {
      key: "status",
      label: "Status",
      width: "10%",
      render: (row) => {
        const [label, badge] = STATUS[row.status] ?? [row.status, "bg-secondary"];
        return <span className={`badge ${badge}`}>{label}</span>;
      },
    },
    trash ? { key: "deleted", label: "Deleted", width: "10%", render: (row) => timeAgo(row.deleted_at, now) } : { key: "created", label: "Created", width: "10%", render: (row) => timeAgo(row.created_at, now) },
  ],
  messages: { created: "Warehouse created successfully!", updated: "Warehouse updated successfully!" },
};
