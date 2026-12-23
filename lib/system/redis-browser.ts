import "server-only";
import { getRedis } from "@/lib/redis";

/**
 * The Redis key browser of Cache & Redis. Only the keys under this app's prefix
 * (REDIS_KEY_PREFIX) are listed or touched, so a shared Redis server stays safe.
 */
export interface RedisFolder {
  name: string;
  path: string;
  keys: number;
}
export interface RedisKeyRow {
  key: string;
  type: string;
  ttl: number;
  size: number;
}

const MAX_SCAN = 20_000;

function client() {
  const redis = getRedis();
  if (!redis) throw new Error("Redis is switched off (REDIS_ENABLED=false).");
  return { redis, prefix: (redis.options.keyPrefix as string | undefined) ?? "" };
}

async function scanAll(match: string): Promise<{ keys: string[]; truncated: boolean }> {
  const { redis, prefix } = client();
  const keys: string[] = [];
  let cursor = "0";
  do {
    const [next, batch] = await redis.scan(cursor, "MATCH", `${prefix}${match}`, "COUNT", 1000);
    cursor = next;
    keys.push(...batch.map((key) => key.slice(prefix.length)));
  } while (cursor !== "0" && keys.length < MAX_SCAN);
  return { keys, truncated: cursor !== "0" };
}

/** Folders (by ":") and keys directly under `path` ("" = the top). */
export async function browse(path: string): Promise<{ folders: RedisFolder[]; keys: RedisKeyRow[]; total: number; truncated: boolean }> {
  const { redis } = client();
  const base = path && !path.endsWith(":") ? `${path}:` : path;
  const { keys, truncated } = await scanAll(`${base.replace(/[*?[\]\\]/g, "\\$&")}*`);
  const folders = new Map<string, number>();
  const direct: string[] = [];
  for (const key of keys) {
    const rest = key.slice(base.length);
    const cut = rest.indexOf(":");
    if (cut > 0) folders.set(rest.slice(0, cut), (folders.get(rest.slice(0, cut)) ?? 0) + 1);
    else direct.push(key);
  }
  direct.sort();
  const shown = direct.slice(0, 500);
  const pipeline = redis.pipeline();
  for (const key of shown) pipeline.type(key).pttl(key).memory("USAGE", key);
  const answers = shown.length ? ((await pipeline.exec()) ?? []) : [];
  return {
    total: keys.length,
    truncated,
    folders: [...folders.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, count]) => ({ name, path: `${base}${name}`, keys: count })),
    keys: shown.map((key, index) => ({
      key,
      type: String(answers[index * 3]?.[1] ?? "none"),
      ttl: Number(answers[index * 3 + 1]?.[1] ?? -1),
      size: Number(answers[index * 3 + 2]?.[1] ?? 0),
    })),
  };
}

/** A key's value, cut short when long. */
export async function readKey(key: string): Promise<{ type: string; ttl: number; value: string }> {
  const { redis } = client();
  const type = await redis.type(key);
  const ttl = await redis.pttl(key);
  let value: unknown;
  if (type === "string") value = await redis.get(key);
  else if (type === "hash") value = await redis.hgetall(key);
  else if (type === "set") value = await redis.sscan(key, "0", "COUNT", 200).then(([, items]) => items);
  else if (type === "list") value = await redis.lrange(key, 0, 199);
  else if (type === "zset") value = await redis.zrange(key, "0", "199", "WITHSCORES");
  else value = null;
  let text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  try {
    if (typeof value === "string") text = JSON.stringify(JSON.parse(value), null, 2);
  } catch {}
  return { type, ttl, value: (text ?? "").slice(0, 20_000) };
}

export async function deleteKeys(keys: string[]): Promise<number> {
  const { redis } = client();
  return keys.length ? redis.del(...keys) : 0;
}

/** Every key under a folder ("" = every key of this app). */
export async function deleteFolder(path: string): Promise<number> {
  const base = path && !path.endsWith(":") ? `${path}:` : path;
  let removed = 0;
  for (;;) {
    const { keys } = await scanAll(`${base.replace(/[*?[\]\\]/g, "\\$&")}*`);
    if (!keys.length) break;
    for (let i = 0; i < keys.length; i += 500) removed += await deleteKeys(keys.slice(i, i + 500));
    if (keys.length < MAX_SCAN) break;
  }
  return removed;
}

export async function redisOverview(): Promise<{ version: string; memory: string; uptimeDays: number; appKeys: number; truncated: boolean; prefix: string; db: number }> {
  const { redis, prefix } = client();
  const info = await redis.info();
  const field = (name: string) => new RegExp(`^${name}:(.*)$`, "m").exec(info)?.[1]?.trim() ?? "";
  const { keys, truncated } = await scanAll("*");
  return {
    version: field("redis_version"),
    memory: field("used_memory_human"),
    uptimeDays: Number(field("uptime_in_days")) || 0,
    appKeys: keys.length,
    truncated,
    prefix,
    db: Number(redis.options.db ?? 0),
  };
}
