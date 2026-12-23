import Link from "next/link";
import { DataTable, type Column } from "@/components/admin/data-table";
import { ModuleBar, RowIconAction, RowIconLink } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { RecordList } from "@/components/admin/record-list";
import { dayIn, startOfDay } from "@/lib/analytics/stats";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { paginate, readListQuery, searchFilter } from "@/lib/paginate";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { Customer } from "@/models/Customer";
import { ORDER_STATUSES, Order, PAYMENT_STATUSES, type OrderDoc } from "@/models/Order";
import { ORDER_MENU, PAYMENT_BADGE, PAYMENT_LABEL, STATUS_BADGE } from "./menu";

type Row = OrderDoc & { _id: unknown; created_at: Date };
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function OrderList({ searchParams, trash = false }: { searchParams: Promise<Record<string, string | string[] | undefined>>; trash?: boolean }) {
  const admin = await requirePermission("Order", "view");
  const params = await searchParams;
  const query = readListQuery(params, [], { sort: "", dir: "desc" });
  const status = (ORDER_STATUSES as readonly string[]).includes(one(params.status)) ? one(params.status) : "";
  const payment = (PAYMENT_STATUSES as readonly string[]).includes(one(params.payment)) ? one(params.payment) : "";
  const from = DAY.test(one(params.from)) ? one(params.from) : "";
  const to = DAY.test(one(params.to)) ? one(params.to) : "";
  const site = await getSite();
  const timeZone = site?.timezone ?? "UTC";
  await connectDb();
  const filter: Record<string, unknown> = { deleted_at: trash ? { $ne: null } : null };
  if (status) filter.status = status;
  if (payment) filter.payment_status = payment;
  // Dates are whole days in the site's time zone; the end day is included.
  if (from || to) {
    const next = (day: string) => dayIn(new Date(startOfDay(day, timeZone).getTime() + 36 * 3600_000), timeZone);
    filter.created_at = { ...(from ? { $gte: startOfDay(from, timeZone) } : {}), ...(to ? { $lt: startOfDay(next(to), timeZone) } : {}) };
  }
  if (query.q) {
    // Order number, the buyer's email or phone, or the customer's name.
    const customers = await Customer.find(searchFilter(query.q, ["name", "email", "phone"])).select("_id").limit(200).lean();
    filter.$or = [searchFilter(query.q, ["number", "email", "phone", "billing.name"]).$or, ...(customers.length ? [[{ customer: { $in: customers.map((row) => row._id) } }]] : [])].flat();
  }
  const page = await paginate<Row>(Order, filter, { page: query.page, limit: query.count, sort: trash ? { deleted_at: -1 } : { created_at: -1 } });
  const canTrash = can(admin.access, "Order", "trash");
  const canDelete = can(admin.access, "Order", "delete");
  const canCreate = can(admin.access, "Order", "create");
  const columns: Column<Row>[] = [
    { key: "number", label: "Order ID", render: (row) => (trash ? `#${row.number}` : <Link href={`/admin/orders/${row._id}`} className="fw-semibold">#{row.number}</Link>) },
    {
      key: "customer",
      label: "Customer",
      render: (row) => (
        <div className="small">
          <div className="fw-semibold">{row.billing?.name || "—"}</div>
          <div className="text-body-secondary text-break">{row.email}</div>
        </div>
      ),
    },
    { key: "total", label: "Total", width: "10%", render: (row) => `${row.currency?.symbol ?? ""}${row.total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` },
    { key: "payment", label: "Payment", width: "11%", render: (row) => <span className={`badge ${PAYMENT_BADGE[row.payment_status] ?? "bg-secondary"}`}>{PAYMENT_LABEL[row.payment_status] ?? row.payment_status}</span> },
    { key: "status", label: "Status", width: "10%", render: (row) => <span className={`badge text-capitalize ${STATUS_BADGE[row.status] ?? "bg-secondary"}`}>{row.status}</span> },
    { key: "date", label: "Date", width: "15%", render: (row) => <span className="small">{formatDateTime(row.created_at, timeZone)}</span> },
    {
      key: "actions",
      label: "Action",
      width: "10%",
      render: (row) => {
        const id = String(row._id);
        return trash ? (
          <div className="d-flex gap-1">
            {canTrash ? <RowIconAction action="restore" id={id} icon="arrow-counterclockwise" title="Restore Order" tone="success" /> : null}
            {canDelete ? <RowIconAction action="delete" id={id} icon="trash" title="Permanent Delete" tone="danger" /> : null}
          </div>
        ) : (
          <div className="d-flex gap-1">
            <RowIconLink href={`/admin/orders/${id}`} icon="eye" title="View Order" />
            <RowIconLink href={`/admin/print/orders/${id}`} icon="receipt" title="Invoice" />
            {canTrash ? <RowIconAction action="trash" id={id} icon="trash" title="Move to Trash" tone="danger" /> : null}
          </div>
        );
      },
    },
  ];
  const keep: Record<string, string> = Object.fromEntries(Object.entries({ status, payment, from, to }).filter(([, value]) => value));
  const basePath = trash ? "/admin/orders/trash" : "/admin/orders";
  return (
    <RecordList moduleKey="orders" trash={trash}>
      <ModuleBar
        label={trash ? "Trash Orders" : "All Orders"}
        items={ORDER_MENU.filter((item) => item.icon !== "pencil" || canCreate)}
        addHref={canCreate && !trash ? "/admin/orders/create" : undefined}
        extra={
          trash && canDelete ? (
            <button type="button" className="btn btn-outline-danger" data-empty-trash>
              <i className="bi bi-trash-fill me-1" aria-hidden="true" /> Empty Trash
            </button>
          ) : null
        }
      />
      <Flash params={params} messages={{ created: "Order created successfully!", not_found: "That order no longer exists." }} />
      <form className="card mb-3" action={basePath}>
        <div className="card-body row g-2 align-items-end">
          <div className="col-md-3">
            <label htmlFor="of-q" className="form-label small">
              Search
            </label>
            <input id="of-q" name="q" className="form-control" placeholder="Order ID, customer, email…" defaultValue={query.q} />
          </div>
          <div className="col-md-2">
            <label htmlFor="of-status" className="form-label small">
              Order Status
            </label>
            <select id="of-status" name="status" className="form-select" defaultValue={status}>
              <option value="">All</option>
              {ORDER_STATUSES.map((item) => (
                <option key={item} value={item} className="text-capitalize">
                  {item[0].toUpperCase() + item.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <label htmlFor="of-payment" className="form-label small">
              Payment
            </label>
            <select id="of-payment" name="payment" className="form-select" defaultValue={payment}>
              <option value="">All</option>
              {PAYMENT_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {PAYMENT_LABEL[item]}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <label htmlFor="of-from" className="form-label small">
              Start Date
            </label>
            <input id="of-from" name="from" type="date" className="form-control" defaultValue={from} />
          </div>
          <div className="col-md-2">
            <label htmlFor="of-to" className="form-label small">
              End Date
            </label>
            <input id="of-to" name="to" type="date" className="form-control" defaultValue={to} />
          </div>
          <div className="col-md-1 d-flex gap-1">
            <button type="submit" className="btn btn-primary">
              Apply
            </button>
          </div>
          {query.q || status || payment || from || to ? (
            <div className="col-12">
              <Link href={basePath} className="small">
                Clear
              </Link>
            </div>
          ) : null}
        </div>
      </form>
      <DataTable basePath={basePath} columns={columns} page={page} query={query} keep={keep} rowKey={(row) => String(row._id)} emptyText={trash ? "No Trash Order found" : "No Order found"} selectable={canTrash || canDelete} />
    </RecordList>
  );
}
