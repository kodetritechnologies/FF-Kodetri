import "server-only";
import Link from "next/link";
import type { ListDef } from "@/components/admin/record-list-page";
import { formatDate, formatDateTime } from "@/lib/format";
import { Inquiry } from "@/models/Inquiry";
import { SupportTicket } from "@/models/SupportTicket";

const STATUS_BADGE: Record<string, [string, string]> = {
  new: ["bg-primary", "New"],
  viewed: ["bg-info text-dark", "Viewed"],
  pending: ["bg-warning text-dark", "Pending"],
  resolved: ["bg-success", "Resolved"],
  closed: ["bg-secondary", "Closed"],
};

export function StatusBadge({ status }: { status: string }) {
  const [tone, label] = STATUS_BADGE[status] ?? ["bg-secondary", status];
  return <span className={`badge ${tone}`}>{label}</span>;
}

const PRIORITY_BADGE: Record<string, [string, string]> = {
  high: ["bg-danger", "High"],
  medium: ["bg-warning text-dark", "Medium"],
  low: ["bg-success", "Low"],
};

export function PriorityBadge({ priority }: { priority: string }) {
  const [tone, label] = PRIORITY_BADGE[priority] ?? ["bg-secondary", priority];
  return <span className={`badge ${tone}`}>{label}</span>;
}

export const inquiryList: ListDef = {
  moduleKey: "inquiry",
  module: "Inquiry",
  model: Inquiry,
  basePath: "/admin/inquiry",
  plural: "Inquiries",
  singular: "Inquiry",
  searchFields: ["name", "email"],
  // Inquiries arrive from the website's contact form; they are not written in the admin panel.
  hasCreate: false,
  columns: ({ timezone, trash, basePath }) => [
    {
      key: "name",
      label: "Name",
      render: (row) => (
        <>
          <span className="fw-semibold d-block">{row.name}</span>
          {trash ? (
            <span className="text-body-secondary small">View Details</span>
          ) : (
            <Link href={`${basePath}/${row._id}/edit`} className="small text-body-secondary">
              View Details
            </Link>
          )}
        </>
      ),
    },
    {
      key: "type",
      label: "Type",
      render: (row) => <span className="badge bg-secondary">{row.inquiry_type}</span>,
    },
    { key: "status", label: "Status", render: (row) => <StatusBadge status={row.status} /> },
    trash
      ? { key: "deleted", label: "Deleted", render: (row) => formatDate(row.deleted_at, timezone) }
      : {
          key: "created",
          label: "Created",
          render: (row) => (
            <span title={formatDateTime(row.created_at, timezone)}>
              {formatDate(row.created_at, timezone)}
            </span>
          ),
        },
  ],
};

export const ticketNumber = (value: number) => `TKT-${value}`;

export const ticketList: ListDef = {
  moduleKey: "support-tickets",
  module: "SupportTicket",
  model: SupportTicket,
  basePath: "/admin/support-tickets",
  plural: "Support Tickets",
  singular: "Ticket",
  createLabel: "Create New Ticket",
  searchFields: ["name", "subject", "email"],
  columns: ({ timezone, trash, basePath }) => [
    {
      key: "number",
      label: "# Ticket",
      render: (row) =>
        trash ? (
          <span className="fw-semibold">{ticketNumber(row.ticket_number)}</span>
        ) : (
          <Link href={`${basePath}/${row._id}/edit`} className="fw-semibold">
            {ticketNumber(row.ticket_number)}
          </Link>
        ),
    },
    {
      key: "subject",
      label: "Subject",
      render: (row) => <span className="text-clip">{row.subject || "—"}</span>,
    },
    { key: "name", label: "Submitter Name", render: (row) => row.name },
    {
      key: "priority",
      label: "Priority",
      render: (row) => <PriorityBadge priority={row.priority} />,
    },
    { key: "status", label: "Status", render: (row) => <StatusBadge status={row.status} /> },
    trash
      ? { key: "deleted", label: "Deleted", render: (row) => formatDate(row.deleted_at, timezone) }
      : {
          key: "created",
          label: "Date Submitted",
          render: (row) => (
            <span title={formatDateTime(row.created_at, timezone)}>
              {formatDate(row.created_at, timezone)}
            </span>
          ),
        },
  ],
  messages: { created: "Ticket created successfully!", updated: "Ticket updated successfully!" },
};
