"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getSiteUrl } from "@/lib/site";
import { resolveWebsiteContext, runWithWebsite } from "@/lib/tenant/context";
import { connectDb } from "@/lib/db";
import { notify } from "@/lib/notifications";
import { plainText } from "@/lib/security/sanitize";
import { currentCustomer } from "@/lib/store/customer-auth";
import { SupportTicket, TICKET_PRIORITIES } from "@/models/SupportTicket";

const FIRST_NUMBER = 1001;

export async function createCustomerTicketAction(
  _prev: { ok: boolean; message: string },
  formData: FormData,
): Promise<{ ok: boolean; message: string }> {
  const customer = await currentCustomer();
  if (!customer) {
    return { ok: false, message: "You must be signed in to create a ticket." };
  }

  const subject = plainText(String(formData.get("subject") ?? "").trim());
  const message = plainText(String(formData.get("message") ?? "").trim());
  const priorityRaw = String(formData.get("priority") ?? "medium").trim();
  const priority = (TICKET_PRIORITIES as readonly string[]).includes(priorityRaw)
    ? (priorityRaw as (typeof TICKET_PRIORITIES)[number])
    : "medium";

  if (!subject) return { ok: false, message: "Please enter a subject." };
  if (!message) return { ok: false, message: "Please enter your message." };

  await connectDb();

  let ticketId = "";
  let ticketNum = 0;
  for (let attempt = 0; attempt < 5 && !ticketId; attempt++) {
    const last = await SupportTicket.findOne({})
      .sort({ ticket_number: -1 })
      .select("ticket_number")
      .lean();
    ticketNum = (last?.ticket_number ?? FIRST_NUMBER - 1) + 1;
    try {
      const ticket = await new SupportTicket({
        ticket_number: ticketNum,
        name: customer.name || "Customer",
        email: (customer.email || "").toLowerCase(),
        phone: customer.phone || "",
        ticket_type: "support",
        subject,
        message,
        priority,
        status: "new",
      }).save();
      ticketId = String(ticket._id);
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
    }
  }

  if (!ticketId) {
    return { ok: false, message: "Could not create ticket. Please try again." };
  }

  const siteCtx = await resolveWebsiteContext();
  after(async () => {
    const work = async () =>
      notify(
        "support_ticket",
        {
          subject: `New customer ticket #TKT-${ticketNum}: ${subject}`,
          text: [
            `Customer: ${customer.name} (${customer.email || customer.phone})`,
            `Priority: ${priority}`,
            "",
            message,
          ].join("\n"),
          link: `${await getSiteUrl()}/admin/support-tickets/${ticketId}/edit`,
        },
        { inbox: { module: "SupportTicket", icon: "life-preserver" } },
      );
    if (siteCtx) await runWithWebsite(siteCtx, work);
    else await work();
  });

  revalidatePath("/account/support-tickets");
  return { ok: true, message: `Ticket #TKT-${ticketNum} submitted successfully.` };
}

