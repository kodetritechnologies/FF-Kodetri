import type { Metadata } from "next";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { TicketForm } from "../ticket-form";

export const metadata: Metadata = { title: "Create New Ticket" };

const MENU = [
  { href: "/admin/support-tickets/create", label: "Create New Ticket", icon: "pencil" },
  { href: "/admin/support-tickets", label: "All Support Tickets", icon: "list" },
  { href: "/admin/support-tickets/trash", label: "Trash Support Tickets", icon: "trash" },
];

export default async function CreateTicketPage() {
  await requirePermission("SupportTicket", "create");
  return (
    <>
      <ModuleBar label="Create New Ticket" items={MENU} />
      <TicketForm />
    </>
  );
}
