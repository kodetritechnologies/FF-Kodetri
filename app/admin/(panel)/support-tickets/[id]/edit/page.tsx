import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { PriorityBadge, StatusBadge, ticketNumber } from "@/lib/cms/inquiry";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { SupportTicket } from "@/models/SupportTicket";
import { updateTicketAction } from "../../actions";

export const metadata: Metadata = { title: "Support Ticket" };

const MENU = [
  { href: "/admin/support-tickets/create", label: "Create New Ticket", icon: "pencil" },
  { href: "/admin/support-tickets", label: "All Support Tickets", icon: "list" },
  { href: "/admin/support-tickets/trash", label: "Trash Support Tickets", icon: "trash" },
];

export default async function EditTicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePermission("SupportTicket", "view");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const [ticket, site] = await Promise.all([SupportTicket.findOne({ _id: id, deleted_at: null }).lean(), getSite()]);
  if (!ticket) notFound();
  const canUpdate = can(admin.access, "SupportTicket", "update");

  const details: Array<[string, string]> = [
    ["Submitter Name", ticket.name],
    ["Email", ticket.email || "—"],
    ["Phone", ticket.phone || "—"],
    ["Ticket Type", ticket.ticket_type],
    ["Date Submitted", formatDateTime(ticket.created_at, site?.timezone)],
  ];

  return (
    <>
      <ModuleBar label={`Ticket ${ticketNumber(ticket.ticket_number)}`} items={MENU} />
      <Flash
        params={await searchParams}
        messages={{ created: "Ticket created successfully!", updated: "Ticket updated successfully!", invalid: "Pick a valid status and priority." }}
      />
      <form action={updateTicketAction}>
        <input type="hidden" name="id" value={id} />
        <div className="row g-3">
          <div className="col-lg-8">
            <div className="card">
              <div className="card-header card-header-dark d-flex flex-wrap justify-content-between gap-2">
                <span>
                  {ticketNumber(ticket.ticket_number)} — {ticket.subject}
                </span>
                <span className="d-flex gap-2">
                  <PriorityBadge priority={ticket.priority} />
                  <StatusBadge status={ticket.status} />
                </span>
              </div>
              <div className="card-body">
                <div className="fw-semibold mb-2">Message</div>
                <p className="mb-0" style={{ whiteSpace: "pre-wrap" }}>
                  {ticket.message}
                </p>
              </div>
              <ul className="list-group list-group-flush">
                {details.map(([label, value]) => (
                  <li key={label} className="list-group-item d-flex justify-content-between gap-3">
                    <span className="text-body-secondary">{label}</span>
                    <span className="fw-medium text-break text-end">{value}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="col-lg-4">
            <div className="card">
              <div className="card-header card-header-dark">Manage Ticket</div>
              <div className="card-body u-stack">
                <div>
                  <label htmlFor="status" className="form-label">
                    Status
                  </label>
                  <select id="status" name="status" className="form-select" defaultValue={ticket.status} disabled={!canUpdate}>
                    <option value="new">New</option>
                    <option value="viewed">Viewed</option>
                    <option value="pending">Pending</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="priority" className="form-label">
                    Priority
                  </label>
                  <select id="priority" name="priority" className="form-select" defaultValue={ticket.priority} disabled={!canUpdate}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>
              <div className="card-footer bg-white d-flex gap-2">
                {canUpdate ? (
                  <button type="submit" className="btn btn-primary">
                    Update
                  </button>
                ) : null}
                <Link href="/admin/support-tickets" className="btn btn-secondary text-white">
                  Cancel
                </Link>
              </div>
            </div>
          </div>
        </div>
      </form>
    </>
  );
}
