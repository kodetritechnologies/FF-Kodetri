"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { normalIp } from "@/lib/blocked-ips";
import { getClientIp } from "@/lib/http/request";
import { plainText } from "@/lib/security/sanitize";
import { clearRateLimit } from "@/lib/security/rate-limit";
import { getBlockedIps, saveBlockedIps } from "@/lib/system/blocked";

type Result = { ok: boolean; message: string; errors?: Record<string, string> };

const DURATIONS: Record<string, number | null> = { "1h": 3600_000, "1d": 86400_000, "7d": 7 * 86400_000, "30d": 30 * 86400_000, forever: null };

/** "Unblock" on a rate limit: the person may try again at once. */
export async function unblockLimitAction(scope: string, identifier: string): Promise<Result> {
  const actor = await authorize("System", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const name = String(scope ?? "").slice(0, 60);
  const who = String(identifier ?? "").slice(0, 200);
  if (!name || !who) return { ok: false, message: "Nothing to unblock." };
  await clearRateLimit(name, who);
  await logActivity({ module: "System", action: "unblocked", actorId: actor.id, actorName: actor.name, summary: `Lifted the "${name}" limit for ${who}` });
  revalidatePath("/admin/system/blocked-ips");
  return { ok: true, message: `${who} is unblocked.` };
}

/** "Block IP": every request from the address gets "Access denied" until the block ends. */
export async function blockIpAction(input: { ip: string; reason: string; duration: string }): Promise<Result> {
  const actor = await authorize("System", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const ip = normalIp(String(input?.ip ?? ""));
  if (!ip) return { ok: false, message: "Enter a valid IPv4 or IPv6 address.", errors: { ip: "Enter a valid IPv4 or IPv6 address." } };
  const own = normalIp(getClientIp(await headers()));
  if (own && own === ip) return { ok: false, message: "This is your own address: blocking it would lock you out.", errors: { ip: "This is your own address." } };
  const duration = String(input?.duration ?? "");
  if (!(duration in DURATIONS)) return { ok: false, message: "Choose how long to block it.", errors: { duration: "Choose how long to block it." } };
  const span = DURATIONS[duration];
  const list = (await getBlockedIps()).filter((row) => row.ip !== ip);
  if (list.length >= 5000) return { ok: false, message: "The block list is full (5000 addresses)." };
  list.unshift({ ip, reason: plainText(String(input?.reason ?? "")).slice(0, 200), until: span === null ? null : Date.now() + span, by: actor.name, at: Date.now() });
  await saveBlockedIps(list);
  await logActivity({ module: "System", action: "blocked", actorId: actor.id, actorName: actor.name, summary: `Blocked IP ${ip}` });
  revalidatePath("/admin/system/blocked-ips");
  return { ok: true, message: `${ip} is blocked.` };
}

export async function unblockIpAction(ip: string): Promise<Result> {
  const actor = await authorize("System", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const list = await getBlockedIps();
  const next = list.filter((row) => row.ip !== ip);
  if (next.length === list.length) return { ok: false, message: "This address is not blocked." };
  await saveBlockedIps(next);
  await logActivity({ module: "System", action: "unblocked", actorId: actor.id, actorName: actor.name, summary: `Unblocked IP ${ip}` });
  revalidatePath("/admin/system/blocked-ips");
  return { ok: true, message: `${ip} is unblocked.` };
}
