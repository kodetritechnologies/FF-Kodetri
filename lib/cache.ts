import { LRUCache } from "lru-cache";
import { getRedis } from "@/lib/redis";
import { getWebsiteContext, resolveWebsiteContext } from "@/lib/tenant/context";

/**
 * Two-level cache: a small in-process LRU in front of Redis.
 * With Redis off, the LRU is the only level, which is fine for a single web process.
 * Keys and tags are automatically namespaced per active Website (`w:<websiteId>:...`).
 */
const MEMORY_TTL_MS = 180_000;

const store = globalThis as typeof globalThis & {
  __memoryCache?: LRUCache<string, { value: unknown }>;
};

const memory =
  store.__memoryCache ??
  (store.__memoryCache = new LRUCache<string, { value: unknown }>({
    max: 2_000,
    ttl: MEMORY_TTL_MS,
  }));

/** Every cache entry lives under "cache:" in Redis, so clearing the cache never touches sessions or rate limits. */
const NS = "cache:";
const redisKey = (key: string) => `${NS}${key}`;
const tagKey = (tag: string) => `${NS}tag:${tag}`;

async function scopePrefix(websiteId?: string | null, global?: boolean): Promise<string> {
  if (global) return "";
  if (websiteId) return `w:${websiteId}:`;
  const syncCtx = getWebsiteContext();
  if (syncCtx) return `w:${syncCtx.websiteId}:`;
  const ctx = await resolveWebsiteContext();
  return ctx ? `w:${ctx.websiteId}:` : "";
}

export async function cacheGet<T>(key: string, opts?: { websiteId?: string | null; global?: boolean }): Promise<T | undefined> {
  const fullKey = `${await scopePrefix(opts?.websiteId, opts?.global)}${key}`;
  const local = memory.get(fullKey);
  if (local) return local.value as T;

  const redis = getRedis();
  if (!redis) return undefined;
  try {
    const raw = await redis.get(redisKey(fullKey));
    if (raw === null) return undefined;
    const value = JSON.parse(raw) as T;
    memory.set(fullKey, { value });
    return value;
  } catch {
    return undefined;
  }
}

export async function cacheSet(
  key: string,
  value: unknown,
  ttlSeconds = 3600,
  tags: string[] = [],
  opts?: { websiteId?: string | null; global?: boolean },
): Promise<void> {
  const prefix = await scopePrefix(opts?.websiteId, opts?.global);
  const fullKey = `${prefix}${key}`;
  const fullTags = tags.map((tag) => `${prefix}${tag}`);
  memory.set(fullKey, { value }, { ttl: Math.min(ttlSeconds * 1000, MEMORY_TTL_MS) });

  const redis = getRedis();
  if (!redis) return;
  try {
    const pipeline = redis.pipeline().set(redisKey(fullKey), JSON.stringify(value), "EX", ttlSeconds);
    for (const tag of fullTags) pipeline.sadd(tagKey(tag), fullKey);
    await pipeline.exec();
  } catch {
    // A cache write failure is not an error for the caller.
  }
}

export async function cacheDelete(...keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const prefix = await scopePrefix();
  const fullKeys = keys.map((key) => `${prefix}${key}`);
  for (const key of fullKeys) memory.delete(key);
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.del(...fullKeys.map(redisKey));
  } catch {}
}

/** Removes every entry that was stored with this tag. */
export async function cacheInvalidateTag(
  tag: string,
  opts?: { websiteId?: string | null; global?: boolean },
): Promise<void> {
  const prefix = await scopePrefix(opts?.websiteId, opts?.global);
  const fullTag = `${prefix}${tag}`;
  const redis = getRedis();
  if (!redis) {
    if (!prefix) {
      memory.clear();
      return;
    }
    for (const key of [...memory.keys()]) {
      if (key.startsWith(prefix)) memory.delete(key);
    }
    return;
  }
  try {
    const keys = await redis.smembers(tagKey(fullTag));
    for (const key of keys) memory.delete(key);
    await redis.del(tagKey(fullTag), ...keys.map(redisKey));
  } catch {
    memory.clear();
  }
}

/** Returns the cached value, or computes, stores and returns it. */
export async function cacheRemember<T>(
  key: string,
  ttlSeconds: number,
  compute: () => Promise<T>,
  tags: string[] = [],
  opts?: { websiteId?: string | null; global?: boolean },
): Promise<T> {
  const hit = await cacheGet<T>(key, opts);
  if (hit !== undefined) return hit;
  const value = await compute();
  if (value !== undefined) await cacheSet(key, value, ttlSeconds, tags, opts);
  return value;
}

/** "Clear Cache": empties both levels for the active website (or everything globally). */
export async function cacheClearAll(): Promise<number> {
  const prefix = await scopePrefix();
  if (prefix) return cacheDeletePattern("*");
  const removed = memory.size;
  memory.clear();
  const redis = getRedis();
  if (!redis) return removed;
  const redisPrefix = (redis.options.keyPrefix as string | undefined) ?? "";
  let cursor = "0";
  let count = 0;
  do {
    const [next, keys] = await redis.scan(cursor, "MATCH", `${redisPrefix}${NS}*`, "COUNT", 500);
    cursor = next;
    if (keys.length) {
      await redis.del(...keys.map((key) => key.slice(redisPrefix.length)));
      count += keys.length;
    }
  } while (cursor !== "0");
  return Math.max(removed, count);
}

/** For Admin → System → Cache & Redis: what the in-process level holds for the active website. */
export async function cacheMemoryInfo(): Promise<{ size: number; max: number; ttlMs: number; keys: string[] }> {
  const prefix = await scopePrefix();
  const keys = prefix
    ? [...memory.keys()].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length))
    : [...memory.keys()];
  return { size: keys.length, max: memory.max, ttlMs: MEMORY_TTL_MS, keys: keys.slice(0, 1000) };
}

/** "*" matches anything: "site:page:*" → every cached page. */
const patternTest = (pattern: string) => {
  const source = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${source}$`);
};

/** "Clear Specific Key": removes the cache entries whose key matches, from both levels. */
export async function cacheDeletePattern(
  pattern: string,
  opts?: { websiteId?: string | null; global?: boolean },
): Promise<number> {
  const prefix = await scopePrefix(opts?.websiteId, opts?.global);
  const scopedPattern = `${prefix}${pattern}`;
  const test = patternTest(scopedPattern);
  let removed = 0;
  for (const key of [...memory.keys()]) {
    if (test.test(key)) {
      memory.delete(key);
      removed++;
    }
  }
  const redis = getRedis();
  if (!redis) return removed;
  const redisPrefix = (redis.options.keyPrefix as string | undefined) ?? "";
  const match = `${redisPrefix}${NS}${scopedPattern.replace(/[?[\]\\]/g, "\\$&")}`;
  let cursor = "0";
  let found = 0;
  do {
    const [next, keys] = await redis.scan(cursor, "MATCH", match, "COUNT", 500);
    cursor = next;
    if (keys.length) {
      await redis.del(...keys.map((key) => key.slice(redisPrefix.length)));
      found += keys.length;
    }
  } while (cursor !== "0");
  return Math.max(removed, found);
}
