"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { getSiteUrl } from "@/lib/site";
import { resolveWebsiteContext, runWithWebsite } from "@/lib/tenant/context";
import { notify } from "@/lib/notifications";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { plainText } from "@/lib/security/sanitize";
import { SupportTicket, TICKET_PRIORITIES, TICKET_STATUSES } from "@/models/SupportTicket";

const FIRST_NUMBER = 1001;

const ticketSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  email: z.union([z.literal(""), z.email("Enter a valid email address")]),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[0-9+\-\s()]*$/, "Enter a valid phone number"),
  ticket_type: z.string().trim().min(1, "Ticket type is required").max(60),
  subject: z.string().trim().min(1, "Subject is required").max(200),
  message: z.string().trim().min(1, "Message is required").max(10_000),
  priority: z.enum(TICKET_PRIORITIES),
});

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}

export async function createTicketAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await authorize("SupportTicket", "create");
  if (!actor) return { error: "You do not have permission to create tickets." };

  const parsed = ticketSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email") ?? "",
    phone: formData.get("phone") ?? "",
    ticket_type: formData.get("ticket_type") || "support",
    subject: formData.get("subject"),
    message: formData.get("message"),
    priority: formData.get("priority") || "medium",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const data = parsed.data;

  await connectDb();
  // Numbers run in sequence. Two people saving at the same moment could pick the same number;
  // the unique index refuses the second, so try again with the next one.
  let ticketId = "";
  for (let attempt = 0; attempt < 5 && !ticketId; attempt++) {
    const last = await SupportTicket.findOne({})
      .sort({ ticket_number: -1 })
      .select("ticket_number")
      .lean();
    try {
      const ticket = await new SupportTicket({
        ticket_number: (last?.ticket_number ?? FIRST_NUMBER - 1) + 1,
        name: plainText(data.name),
        email: data.email.toLowerCase(),
        phone: data.phone,
        ticket_type: plainText(data.ticket_type),
        subject: plainText(data.subject),
        message: plainText(data.message),
        priority: data.priority,
      }).save();
      ticketId = String(ticket._id);
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
    }
  }
  if (!ticketId) return { error: "The ticket could not be saved. Please try again." };

  await logActivity({
    module: "SupportTicket",
    action: "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: ticketId,
    summary: `Created support ticket "${data.subject}"`,
  });
  const siteCtx = await resolveWebsiteContext();
  after(async () => {
    const work = async () =>
      notify("support_ticket", {
        subject: `New support ticket: ${plainText(data.subject)}`,
        text: [
          `From: ${plainText(data.name)}`,
          `Priority: ${data.priority}`,
          "",
          plainText(data.message),
        ].join("\n"),
        link: `${await getSiteUrl()}/admin/support-tickets/${ticketId}/edit`,
      }, { inbox: { module: "SupportTicket", icon: "life-preserver" } });
    if (siteCtx) await runWithWebsite(siteCtx, work);
    else await work();
  });
  redirect(`/admin/support-tickets/${ticketId}/edit?notice=created`);
}

export async function updateTicketAction(formData: FormData): Promise<void> {
  const actor = await authorize("SupportTicket", "update");
  if (!actor) redirect("/admin/support-tickets?error=forbidden");

  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) redirect("/admin/support-tickets?error=not_found");

  const status = String(formData.get("status") ?? "");
  const priority = String(formData.get("priority") ?? "");
  if (
    !(TICKET_STATUSES as readonly string[]).includes(status) ||
    !(TICKET_PRIORITIES as readonly string[]).includes(priority)
  ) {
    redirect(`/admin/support-tickets/${id}/edit?error=invalid`);
  }

  await connectDb();
  const ticket = await SupportTicket.findOneAndUpdate(
    { _id: id, deleted_at: null },
    { $set: { status, priority } },
    { returnDocument: "after" },
  ).lean();
  if (!ticket) redirect("/admin/support-tickets?error=not_found");

  await logActivity({
    module: "SupportTicket",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    targetId: id,
    summary: `Updated ticket TKT-${ticket.ticket_number}: ${status}, ${priority} priority`,
  });
  redirect(`/admin/support-tickets/${id}/edit?notice=updated`);
}
