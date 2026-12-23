import type { Metadata } from "next";
import { connectDb } from "@/lib/db";
import { SupportTicket } from "@/models/SupportTicket";
import { AccountShell, requireCustomer } from "../shell";
import { NewTicketForm } from "./new-ticket-form";

export const metadata: Metadata = {
  title: "Support Tickets",
  robots: { index: false, follow: false },
};

const STATUS_BADGE: Record<string, [string, string]> = {
  new: ["New", "bg-primary"],
  viewed: ["Viewed", "bg-info text-dark"],
  pending: ["In Progress", "bg-warning text-dark"],
  resolved: ["Resolved", "bg-success"],
  closed: ["Closed", "bg-secondary"],
};

const PRIORITY_BADGE: Record<string, [string, string]> = {
  low: ["Low", "text-bg-light border"],
  medium: ["Medium", "text-bg-secondary"],
  high: ["High", "text-bg-danger"],
};

export default async function SupportTicketsPage() {
  const customer = await requireCustomer("/account/support-tickets");
  await connectDb();

  const query: Record<string, unknown> = {
    deleted_at: null,
    $or: [{ email: (customer.email || "").toLowerCase() }],
  };
  if (customer.phone) {
    (query.$or as Array<Record<string, unknown>>).push({ phone: customer.phone });
  }

  const tickets = await SupportTicket.find(query)
    .sort({ created_at: -1 })
    .limit(50)
    .lean();

  return (
    <AccountShell title="Support Tickets" active="/account/support-tickets" customer={customer}>
      <NewTicketForm />

      {tickets.length === 0 ? (
        <div className="card text-center p-4">
          <div className="card-body">
            <i className="bi bi-headset fs-1 text-body-secondary mb-2" aria-hidden="true" />
            <h3 className="h6">No tickets raised</h3>
            <p className="text-body-secondary small mb-0">
              Have questions or need help with an order? Click &ldquo;New Ticket&rdquo; above to contact our support team.
            </p>
          </div>
        </div>
      ) : (
        <div className="table-responsive">
          <table className="table align-middle">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Subject</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((t) => {
                const [statusLabel, statusClass] = STATUS_BADGE[t.status] ?? [t.status, "bg-secondary"];
                const [prioLabel, prioClass] = PRIORITY_BADGE[t.priority] ?? [t.priority, "bg-light"];
                return (
                  <tr key={String(t._id)}>
                    <td className="fw-semibold">#TKT-{t.ticket_number}</td>
                    <td>
                      <div className="fw-medium">{t.subject}</div>
                      <div className="small text-body-secondary text-truncate" style={{ maxWidth: 320 }}>
                        {t.message}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${prioClass}`}>{prioLabel}</span>
                    </td>
                    <td>
                      <span className={`badge ${statusClass}`}>{statusLabel}</span>
                    </td>
                    <td className="small text-nowrap">
                      {new Date(t.created_at).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AccountShell>
  );
}

