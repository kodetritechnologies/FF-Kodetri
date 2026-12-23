"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { applyProposal, productChat, type ChatAnswer, type ChatMessage, type ChatProposal } from "@/lib/store/product-chat";

/** Products → AI Chat: one message. Reading needs Product view; nothing is saved here. */
export async function productChatAction(history: ChatMessage[]): Promise<ChatAnswer> {
  const admin = await authorize("Product", "view");
  if (!admin) return { ok: false, message: "You do not have permission to do this.", reply: "", products: [], proposal: null, steps: [] };
  if (!Array.isArray(history) || JSON.stringify(history).length > 40_000) return { ok: false, message: "This conversation is too long. Start a new chat.", reply: "", products: [], proposal: null, steps: [] };
  return productChat(history, admin.id);
}

/** "Apply" on a change the assistant prepared: needs Product create (new) or update (change). */
export async function applyProductChatAction(proposal: ChatProposal): Promise<{ ok: boolean; message: string; id?: string }> {
  const kind = proposal?.kind === "update" ? "update" : "create";
  const admin = await authorize("Product", kind);
  if (!admin) return { ok: false, message: kind === "create" ? "You do not have permission to create products." : "You do not have permission to change products." };
  if (!proposal || typeof proposal !== "object" || typeof proposal.changes !== "object" || !proposal.changes) return { ok: false, message: "Nothing to apply." };
  const result = await applyProposal({ kind, id: String(proposal.id ?? ""), name: String(proposal.name ?? ""), changes: proposal.changes, lines: [] }, { name: admin.name });
  if (!result.ok) return result;
  await logActivity({ module: "Product", action: kind === "create" ? "created" : "updated", actorId: admin.id, actorName: admin.name, targetId: result.id, summary: `${kind === "create" ? "Created" : "Updated"} product "${proposal.name}" with the AI chat` });
  revalidatePath("/admin/products");
  return result;
}
