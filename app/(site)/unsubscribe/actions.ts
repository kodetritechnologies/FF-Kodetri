"use server";

import { redirect } from "next/navigation";
import { connectDb } from "@/lib/db";
import { readUnsubscribe } from "@/lib/marketing/send";
import { Unsubscribe } from "@/models/Unsubscribe";

/** Confirms an unsubscribe link: the address gets no more marketing messages. */
export async function unsubscribeAction(formData: FormData): Promise<void> {
  const a = String(formData.get("a") ?? "");
  const t = String(formData.get("t") ?? "");
  const address = readUnsubscribe(a, t);
  if (!address) redirect("/unsubscribe?invalid=1");
  await connectDb();
  await Unsubscribe.updateOne({ address }, { $setOnInsert: { address, created_at: new Date() } }, { upsert: true });
  redirect(`/unsubscribe?done=1&a=${encodeURIComponent(a)}&t=${encodeURIComponent(t)}`);
}
