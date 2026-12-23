import type { Metadata } from "next";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { getSite } from "@/lib/site";
import { requireStore } from "@/lib/store/site";
import { walletBalance } from "@/lib/store/wallet";
import { WalletEntry } from "@/models/WalletEntry";
import { AccountShell, requireCustomer } from "../shell";

export const metadata: Metadata = { title: "My Wallet", robots: { index: false, follow: false } };

export default async function AccountWalletPage() {
  const customer = await requireCustomer("/account/wallet");
  const store = await requireStore();
  await connectDb();
  const [balance, lines, site] = await Promise.all([walletBalance(customer.id), WalletEntry.find({ customer: customer.id }).sort({ created_at: -1, _id: -1 }).limit(100).lean(), getSite()]);
  const money = (value: number) => `${store.symbol}${value.toFixed(2)}`;
  return (
    <AccountShell title="My Wallet" active="/account/wallet" customer={customer}>
      <div className="card mb-3">
        <div className="card-body">
          <div className="small text-body-secondary">Wallet balance</div>
          <div className="fs-3 fw-semibold" data-testid="account-wallet-balance">
            {money(balance)}
          </div>
          <div className="small text-body-secondary">You can pay for an order with your wallet at checkout.</div>
        </div>
      </div>
      {lines.length ? (
        <div className="table-responsive">
          <table className="table align-middle">
            <thead>
              <tr>
                <th>Date</th>
                <th>Details</th>
                <th className="text-end">Amount</th>
                <th className="text-end">Balance</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={String(line._id)}>
                  <td className="small text-nowrap">{formatDateTime((line as unknown as { created_at: Date }).created_at, site?.timezone)}</td>
                  <td>{line.note}</td>
                  <td className={`text-end fw-semibold ${line.type === "credit" ? "text-success" : "text-danger"}`}>
                    {line.type === "credit" ? "+" : "−"}
                    {money(line.amount)}
                  </td>
                  <td className="text-end">{money(line.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-body-secondary">No wallet activity yet.</p>
      )}
    </AccountShell>
  );
}
