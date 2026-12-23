"use server";

import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { INQUIRY_STATUSES, Inquiry } from "@/models/Inquiry";

/** Only the status can be changed: the message itself is the visitor's and stays as sent. */
export async function updateInquiryAction(formData: FormData): Promise<void> {
  const actor = await authorize("Inquiry", "update");
  if (!actor) redirect("/admin/inquiry?error=forbidden");

  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) redirect("/admin/inquiry?error=not_found");
  if (!(INQUIRY_STATUSES as readonly string[]).includes(status)) redirect(`/admin/inquiry/${id}/edit?error=status`);

  await connectDb();
  const inquiry = await Inquiry.findOneAndUpdate({ _id: id, deleted_at: null }, { $set: { status } }, { returnDocument: "after" }).lean();
  if (!inquiry) redirect("/admin/inquiry?error=not_found");

  await logActivity({
    module: "Inquiry",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    targetId: id,
    summary: `Marked inquiry from "${inquiry.name}" as ${status}`,
  });
  redirect(`/admin/inquiry/${id}/edit?notice=updated`);
}
