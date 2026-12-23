import Link from "next/link";
import { formatDateTime } from "@/lib/format";
import type { WalletEntryDoc } from "@/models/WalletEntry";

export type WalletRow = WalletEntryDoc & { _id: unknown; created_at: Date };

const SOURCE: Record<string, string> = { admin: "By the store", order: "Order payment", refund: "Refund", reversal: "Reversal" };

/** Wallet lines; with `customers`, a customer column too. */
export function walletColumns({ symbol, timezone, customers }: { symbol: string; timezone?: string; customers?: Map<string, string> }) {
  const money = (value: number) => `${symbol}${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return [
    { key: "date", label: "Date", width: "16%", render: (row: WalletRow) => <span className="small">{formatDateTime(row.created_at, timezone)}</span> },
    ...(customers ? [{ key: "customer", label: "Customer", render: (row: WalletRow) => <Link href={`/admin/customers/${row.customer}?tab=wallet`}>{customers.get(String(row.customer)) ?? "Deleted customer"}</Link> }] : []),
    { key: "type", label: "Type", width: "9%", render: (row: WalletRow) => (row.type === "credit" ? <span className="badge bg-success">Credit</span> : <span className="badge bg-danger">Debit</span>) },
    {
      key: "amount",
      label: "Amount",
      width: "11%",
      render: (row: WalletRow) => (
        <span className={row.type === "credit" ? "text-success fw-semibold" : "text-danger fw-semibold"}>
          {row.type === "credit" ? "+" : "−"}
          {money(row.amount)}
        </span>
      ),
    },
    { key: "balance", label: "Balance", width: "11%", render: (row: WalletRow) => money(row.balance) },
    {
      key: "note",
      label: "Details",
      render: (row: WalletRow) => (
        <>
          <div>{row.note}</div>
          <div className="small text-body-secondary">
            {SOURCE[row.source] ?? row.source}
            {row.order_number ? (
              <>
                {" · "}
                <Link href={`/admin/orders/${row.order}`}>#{row.order_number}</Link>
              </>
            ) : null}
            {row.by ? ` · ${row.by}` : ""}
          </div>
        </>
      ),
    },
  ];
}
