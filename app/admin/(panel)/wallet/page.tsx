import type { Metadata } from "next";
import { DataTable } from "@/components/admin/data-table";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { paginate, readListQuery, searchFilter } from "@/lib/paginate";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { requestNow } from "@/lib/site/now";
import { Customer } from "@/models/Customer";
import { WalletEntry } from "@/models/WalletEntry";
import { WalletMove } from "./wallet-move";
import { walletColumns, type WalletRow } from "./wallet-table";

export const metadata: Metadata = { title: "Customer Wallets" };
export const dynamic = "force-dynamic";

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export default async function WalletPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Wallet", "view");
  const params = await searchParams;
  const query = readListQuery(params, [], { sort: "", dir: "desc" });
  const type = ["credit", "debit"].includes(first(params.type)) ? first(params.type) : "";
  const source = ["admin", "order", "refund", "reversal"].includes(first(params.source)) ? first(params.source) : "";
  await connectDb();
  const filter: Record<string, unknown> = {};
  if (type) filter.type = type;
  if (source) filter.source = source;
  if (query.q) {
    const matches = await Customer.find(searchFilter(query.q, ["name", "email", "phone"])).select("_id").limit(500).lean();
    filter.$or = [{ customer: { $in: matches.map((row) => row._id) } }, ...[searchFilter(query.q, ["note", "order_number"]).$or as object[]].flat()];
  }
  const monthStart = new Date(requestNow().getTime() - 30 * 86_400_000);
  const [page, held, month, site] = await Promise.all([
    paginate<WalletRow>(WalletEntry, filter, { page: query.page, limit: query.count, sort: { created_at: -1, _id: -1 } }),
    Customer.aggregate<{ total: number; count: number }>([{ $match: { deleted_at: null, wallet_balance: { $gt: 0 } } }, { $group: { _id: null, total: { $sum: "$wallet_balance" }, count: { $sum: 1 } } }]),
    WalletEntry.aggregate<{ _id: string; total: number }>([{ $match: { created_at: { $gte: monthStart } } }, { $group: { _id: "$type", total: { $sum: "$amount" } } }]),
    getSite(),
  ]);
  const symbol = site?.currency?.symbol ?? "";
  const customers = new Map((await Customer.find({ _id: { $in: page.items.map((row) => row.customer) } }).select("name").lean()).map((row) => [String(row._id), row.name]));
  const money = (value: number) => `${symbol}${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const sum = (key: string) => month.find((row) => row._id === key)?.total ?? 0;
  const href = (changes: Record<string, string>) => {
    const next = new URLSearchParams({ ...(query.q ? { q: query.q } : {}), ...(type ? { type } : {}), ...(source ? { source } : {}), ...changes });
    for (const [key, value] of [...next.entries()]) if (!value) next.delete(key);
    return `/admin/wallet${next.size ? `?${next}` : ""}`;
  };
  return (
    <>
      <ModuleBar label="Customer Wallets" items={[]} search={{ basePath: "/admin/wallet", query, placeholder: "Customer, reason or order", keep: { ...(type ? { type } : {}), ...(source ? { source } : {}) } }} extra={can(admin.access, "Wallet", "create") ? <WalletMove symbol={symbol} /> : null} />
      <div className="row g-3 mb-3">
        {[
          { label: "Held in wallets", value: money(held[0]?.total ?? 0), hint: `${held[0]?.count ?? 0} customer(s) with a balance` },
          { label: "Credited (30 days)", value: money(sum("credit")), hint: "Added to wallets" },
          { label: "Debited (30 days)", value: money(sum("debit")), hint: "Spent or taken" },
        ].map((card) => (
          <div key={card.label} className="col-md-4">
            <div className="card h-100">
              <div className="card-body">
                <div className="small text-body-secondary">{card.label}</div>
                <div className="fs-4 fw-semibold" data-testid={`wallet-${card.label}`}>
                  {card.value}
                </div>
                <div className="small text-body-secondary">{card.hint}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="d-flex flex-wrap gap-2 mb-3">
        {[
          ["", "All"],
          ["credit", "Credits"],
          ["debit", "Debits"],
        ].map(([value, label]) => (
          <a key={label} href={href({ type: value, page: "" })} className={`btn btn-sm ${type === value ? "btn-primary" : "btn-outline-primary"}`}>
            {label}
          </a>
        ))}
        <span className="vr mx-1" />
        {[
          ["", "Any reason"],
          ["admin", "By the store"],
          ["order", "Order payments"],
          ["refund", "Refunds"],
        ].map(([value, label]) => (
          <a key={label} href={href({ source: value, page: "" })} className={`btn btn-sm ${source === value ? "btn-secondary text-white" : "btn-outline-secondary"}`}>
            {label}
          </a>
        ))}
      </div>
      <DataTable basePath="/admin/wallet" columns={walletColumns({ symbol, timezone: site?.timezone, customers })} page={page} query={query} keep={{ ...(type ? { type } : {}), ...(source ? { source } : {}) }} rowKey={(row) => String(row._id)} emptyText="No wallet transactions yet." />
    </>
  );
}
