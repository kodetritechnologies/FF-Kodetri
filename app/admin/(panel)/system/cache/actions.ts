"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { cacheClearAll, cacheDeletePattern, cacheMemoryInfo } from "@/lib/cache";
import { browse, deleteFolder, deleteKeys, readKey } from "@/lib/system/redis-browser";

type Done = { ok: boolean; message: string };
const denied = { ok: false, message: "You do not have permission to do this." } as const;
const failed = (error: unknown) => ({ ok: false, message: (error as Error).message || "Something went wrong." });

/** "Clear Website Cache": every page is built fresh on its next visit. */
export async function clearWebsiteCacheAction(): Promise<Done> {
  const actor = await authorize("System", "update");
  if (!actor) return denied;
  const removed = await cacheClearAll();
  revalidatePath("/", "layout");
  await logActivity({ module: "System", action: "cleared", actorId: actor.id, actorName: actor.name, summary: "Cleared the website cache" });
  return { ok: true, message: `Cache cleared successfully! (${removed} entr${removed === 1 ? "y" : "ies"})` };
}

/** "Clear Specific Key": a cache key, or a pattern with * ("site:page:*"). */
export async function clearCacheKeyAction(pattern: string): Promise<Done> {
  const actor = await authorize("System", "update");
  if (!actor) return denied;
  const key = String(pattern ?? "").trim();
  if (!key || key.length > 300) return { ok: false, message: "Enter a cache key, for example site:page:about or site:*." };
  if (/^\*+$/.test(key)) return { ok: false, message: "To remove everything use Clear Website Cache." };
  const removed = await cacheDeletePattern(key);
  if (removed) revalidatePath("/", "layout");
  await logActivity({ module: "System", action: "cleared", actorId: actor.id, actorName: actor.name, summary: `Cleared cache key "${key}" (${removed})` });
  return { ok: removed > 0, message: removed ? `${removed} cache entr${removed === 1 ? "y" : "ies"} removed.` : "No cache entry matches this key." };
}

export async function memoryKeysAction() {
  if (!(await authorize("System", "view"))) return { ok: false as const, message: denied.message };
  return { ok: true as const, info: await cacheMemoryInfo() };
}

export async function browseRedisAction(path: string) {
  if (!(await authorize("System", "view"))) return { ok: false as const, message: denied.message };
  try {
    return { ok: true as const, result: await browse(String(path ?? "").slice(0, 300)) };
  } catch (error) {
    return { ok: false as const, message: failed(error).message };
  }
}

export async function readRedisKeyAction(key: string) {
  if (!(await authorize("System", "view"))) return { ok: false as const, message: denied.message };
  try {
    return { ok: true as const, result: await readKey(String(key ?? "")) };
  } catch (error) {
    return { ok: false as const, message: failed(error).message };
  }
}

export async function deleteRedisKeysAction(keys: string[]): Promise<Done> {
  const actor = await authorize("System", "update");
  if (!actor) return denied;
  try {
    const list = (Array.isArray(keys) ? keys : []).map(String).filter(Boolean).slice(0, 1000);
    const removed = await deleteKeys(list);
    await logActivity({ module: "System", action: "deleted", actorId: actor.id, actorName: actor.name, summary: `Deleted ${removed} Redis key(s)` });
    return { ok: true, message: `${removed} key(s) deleted.` };
  } catch (error) {
    return failed(error);
  }
}

export async function deleteRedisFolderAction(path: string): Promise<Done> {
  const actor = await authorize("System", "update");
  if (!actor) return denied;
  const folder = String(path ?? "").trim();
  if (!folder) return { ok: false, message: "Choose a folder." };
  try {
    const removed = await deleteFolder(folder);
    await logActivity({ module: "System", action: "deleted", actorId: actor.id, actorName: actor.name, summary: `Deleted Redis folder "${folder}" (${removed} keys)` });
    return { ok: true, message: `${removed} key(s) deleted from ${folder}.` };
  } catch (error) {
    return failed(error);
  }
}

/** Danger Zone: every key of this app in Redis (cache, request limits). Sessions live in MongoDB and stay. */
export async function flushRedisAction(confirmation: string): Promise<Done> {
  const actor = await authorize("System", "update");
  if (!actor) return denied;
  if (confirmation !== "CONFIRM") return { ok: false, message: 'Type CONFIRM to flush.' };
  try {
    const removed = await deleteFolder("");
    await cacheClearAll();
    revalidatePath("/", "layout");
    await logActivity({ module: "System", action: "flushed", actorId: actor.id, actorName: actor.name, summary: `Flushed this app's Redis data (${removed} keys)` });
    return { ok: true, message: `Redis flushed: ${removed} key(s) removed.` };
  } catch (error) {
    return failed(error);
  }
}
