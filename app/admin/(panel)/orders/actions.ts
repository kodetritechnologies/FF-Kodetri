"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { plainText } from "@/lib/security/sanitize";
import { changeStatus, OrderAdminError, recordPayment, recordRefund } from "@/lib/store/order-admin";
import { ORDER_STATUSES, Order, type OrderStatus } from "@/models/Order";

type Done = { ok: boolean; message: string };
const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);

async function step(id: string, work: (actor: { id: string; name: string }) => Promise<string>): Promise<Done> {
  const actor = await authorize("Order", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(id)) return { ok: false, message: "Order not found." };
  try {
    const message = await work(actor);
    revalidatePath(`/admin/orders/${id}`);
    revalidatePath("/admin/orders");
    return { ok: true, message };
  } catch (error) {
    if (error instanceof OrderAdminError) return { ok: false, message: error.message };
    throw error;
  }
}

export async function changeStatusAction(id: string, input: { status: string; note: string; notify: boolean; carrier: string; tracking: string; trackingUrl: string }): Promise<Done> {
  return step(id, async (actor) => {
    if (!(ORDER_STATUSES as readonly string[]).includes(input?.status)) throw new OrderAdminError("Choose a status.");
    await changeStatus(id, input.status as OrderStatus, {
      note: plainText(String(input.note ?? "")).slice(0, 500),
      by: actor.name,
      notify: input.notify === true,
      tracking: { carrier: plainText(String(input.carrier ?? "")), number: plainText(String(input.tracking ?? "")), url: String(input.trackingUrl ?? "").trim() },
    });
    await logActivity({ module: "Order", action: "updated", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Order status changed to ${input.status}` });
    return `Order marked as ${input.status}.`;
  });
}

export async function recordPaymentAction(id: string, input: { amount: number; method: string; reference: string }): Promise<Done> {
  return step(id, async (actor) => {
    await recordPayment(id, { amount: Number(input?.amount), method: plainText(String(input?.method ?? "cash")), reference: plainText(String(input?.reference ?? "")), by: actor.name });
    await logActivity({ module: "Order", action: "updated", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Recorded a payment of ${input.amount}` });
    return "Payment recorded.";
  });
}

export async function recordRefundAction(id: string, input: { amount: number; note: string; restock: boolean; toWallet?: boolean }): Promise<Done> {
  return step(id, async (actor) => {
    await recordRefund(id, { amount: Number(input?.amount), note: plainText(String(input?.note ?? "")), restock: input?.restock === true, toWallet: input?.toWallet === true, by: actor.name });
    await logActivity({ module: "Order", action: "updated", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Recorded a refund of ${input.amount}` });
    return "Refund recorded.";
  });
}

export async function saveOrderNotesAction(id: string, input: { notes: string; tags: string }): Promise<Done> {
  return step(id, async () => {
    await connectDb();
    const tags = [...new Set(String(input?.tags ?? "").split(",").map((tag) => plainText(tag).trim().slice(0, 30)).filter(Boolean))].slice(0, 10);
    await Order.updateOne({ _id: id }, { $set: { admin_notes: plainText(String(input?.notes ?? "")).slice(0, 2000), tags } });
    return "Notes saved.";
  });
}
