import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { StockTransfer } from "@/models/StockTransfer";
import { Warehouse } from "@/models/Warehouse";
import { WAREHOUSE_MENU } from "../../warehouses/menu";
import { TRANSFER_BADGE } from "../badges";
import { TransferSteps } from "./transfer-steps";

export const metadata: Metadata = { title: "Stock Transfer" };
export const dynamic = "force-dynamic";

export default async function TransferPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePermission("Warehouse", "view");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const transfer = await StockTransfer.findById(id).lean();
  if (!transfer) notFound();
  const [warehouses, site] = await Promise.all([Warehouse.find({ _id: { $in: [transfer.from, transfer.to] } }).select("name").lean(), getSite()]);
  const name = (value: unknown) => warehouses.find((row) => String(row._id) === String(value))?.name ?? "—";
  return (
    <>
      <ModuleBar label={`Transfer ${transfer.number}`} items={WAREHOUSE_MENU} extra={<Link href="/admin/transfers" className="btn btn-outline-secondary">All transfers</Link>} />
      <div className="row g-3">
        <div className="col-lg-8">
          <div className="card">
            <div className="card-header card-header-dark d-flex justify-content-between">
              <span>{transfer.number}</span>
              <span className={`badge text-capitalize ${TRANSFER_BADGE[transfer.status] ?? "bg-secondary"}`} data-testid="transfer-status">
                {transfer.status}
              </span>
            </div>
            <table className="table mb-0">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th>Quantity</th>
                </tr>
              </thead>
              <tbody>
                {transfer.items.map((item, index) => (
                  <tr key={index}>
                    <td>{item.name}</td>
                    <td>{item.sku || "—"}</td>
                    <td>{item.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card mb-3">
            <div className="card-header card-header-dark">Details</div>
            <div className="card-body small u-stack">
              <div>
                <strong>From:</strong> {name(transfer.from)}
              </div>
              <div>
                <strong>To:</strong> {name(transfer.to)}
              </div>
              {transfer.note ? (
                <div>
                  <strong>Note:</strong> {transfer.note}
                </div>
              ) : null}
              {can(admin.access, "Warehouse", "update") ? <TransferSteps id={id} status={transfer.status} /> : null}
            </div>
          </div>
          <div className="card">
            <div className="card-header card-header-dark">Order History</div>
            <ul className="list-group list-group-flush small">
              {transfer.history.map((step, index) => (
                <li key={index} className="list-group-item">
                  <span className="text-capitalize fw-semibold">{step.status}</span> · {formatDateTime(step.at, site?.timezone)}
                  {step.by ? ` · ${step.by}` : ""}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
