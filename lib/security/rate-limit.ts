import { getEnv } from "@/lib/config/env";
import { tooManyRequests } from "@/lib/errors";
import { getRedis } from "@/lib/redis";

export interface RateLimitOptions {
  /** What is being limited, for example "login" or "api". */
  scope: string;
  /** Who is being limited, usually the client IP. */
  identifier: string;
  max?: number;
  windowMs?: number;
  /** How long to block the identifier after it goes over the limit. 0 disables banning. */
  banMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/** Someone who was refused: shown in Admin → System → Blocked IPs until the wait is over. */
export interface LimitedEntry {
  scope: string;
  identifier: string;
  until: number;
  refused: number;
}

interface MemoryEntry {
  count: number;
  resetAt: number;
}

const store = globalThis as typeof globalThis & {
  __rateHits?: Map<string, MemoryEntry>;
  __rateBans?: Map<string, number>;
  __rateLimited?: Map<string, LimitedEntry>;
};
const hits = store.__rateHits ?? (store.__rateHits = new Map());
const bans = store.__rateBans ?? (store.__rateBans = new Map());
const limited = store.__rateLimited ?? (store.__rateLimited = new Map());
const limitedKey = (scope: string, identifier: string) => `rl:limited:${scope}:${identifier}`;

/** Remembers a refusal (in Redis too, so every server process sees it). */
async function recordRefusal(scope: string, identifier: string, retryAfterSeconds: number): Promise<void> {
  const key = limitedKey(scope, identifier);
  const until = Date.now() + retryAfterSeconds * 1000;
  const previous = limited.get(key);
  const entry = { scope, identifier, until, refused: (previous && previous.until > Date.now() ? previous.refused : 0) + 1 };
  limited.set(key, entry);
  if (limited.size > 5_000) for (const [name, item] of limited) if (item.until <= Date.now()) limited.delete(name);
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.set(key, JSON.stringify(entry), "PX", Math.max(1000, retryAfterSeconds * 1000));
  } catch {}
}

/** Everyone currently refused by a limit, longest wait first. */
export async function listLimited(): Promise<LimitedEntry[]> {
  const now = Date.now();
  const found = new Map<string, LimitedEntry>();
  for (const [key, entry] of limited) if (entry.until > now) found.set(key, entry);
  const redis = getRedis();
  if (redis) {
    try {
      const prefix = (redis.options.keyPrefix as string | undefined) ?? "";
      let cursor = "0";
      do {
        const [next, keys] = await redis.scan(cursor, "MATCH", `${prefix}rl:limited:*`, "COUNT", 500);
        cursor = next;
        const names = keys.map((key) => key.slice(prefix.length));
        const values = names.length ? await redis.mget(...names) : [];
        names.forEach((name, index) => {
          try {
            const entry = JSON.parse(values[index] ?? "") as LimitedEntry;
            if (entry.until > now) found.set(name, entry);
          } catch {}
        });
      } while (cursor !== "0");
    } catch {}
  }
  return [...found.values()].sort((a, b) => b.until - a.until);
}

function sweep(now: number): void {
  if (hits.size < 10_000) return;
  for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  for (const [key, until] of bans) if (until <= now) bans.delete(key);
}

function checkInMemory(
  hitKey: string,
  banKey: string,
  max: number,
  windowMs: number,
  banMs: number,
): RateLimitResult {
  const now = Date.now();
  sweep(now);

  const bannedUntil = bans.get(banKey);
  if (bannedUntil && bannedUntil > now) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil((bannedUntil - now) / 1000),
    };
  }

  let entry = hits.get(hitKey);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    hits.set(hitKey, entry);
  }
  entry.count += 1;

  if (entry.count > max) {
    if (banMs > 0) bans.set(banKey, now + banMs);
    const waitMs = banMs > 0 ? banMs : entry.resetAt - now;
    return { allowed: false, remaining: 0, retryAfterSeconds: Math.ceil(waitMs / 1000) };
  }
  return { allowed: true, remaining: max - entry.count, retryAfterSeconds: 0 };
}

/** Counts one request and says whether it may go ahead. A refusal is remembered for Blocked IPs. */
export async function checkRateLimit(options: RateLimitOptions): Promise<RateLimitResult> {
  const result = await count(options);
  if (!result.allowed) await recordRefusal(options.scope, options.identifier, result.retryAfterSeconds);
  return result;
}

async function count(options: RateLimitOptions): Promise<RateLimitResult> {
  const env = getEnv();
  const max = options.max ?? env.RATE_LIMIT_MAX;
  const windowMs = options.windowMs ?? env.RATE_LIMIT_WINDOW_MS;
  const banMs = options.banMs ?? 0;

  const hitKey = `rl:${options.scope}:${options.identifier}`;
  const banKey = `rl:ban:${options.scope}:${options.identifier}`;

  const redis = getRedis();
  if (!redis) return checkInMemory(hitKey, banKey, max, windowMs, banMs);

  try {
    const banTtl = await redis.pttl(banKey);
    if (banTtl > 0) {
      return { allowed: false, remaining: 0, retryAfterSeconds: Math.ceil(banTtl / 1000) };
    }

    const count = await redis.incr(hitKey);
    if (count === 1) await redis.pexpire(hitKey, windowMs);

    if (count > max) {
      if (banMs > 0) await redis.set(banKey, "1", "PX", banMs);
      const ttl = banMs > 0 ? banMs : Math.max(await redis.pttl(hitKey), 0);
      return { allowed: false, remaining: 0, retryAfterSeconds: Math.ceil(ttl / 1000) };
    }
    return { allowed: true, remaining: max - count, retryAfterSeconds: 0 };
  } catch {
    // Redis is unreachable: keep limiting from memory instead of letting everything through.
    return checkInMemory(hitKey, banKey, max, windowMs, banMs);
  }
}

/** Throws a 429 AppError when the caller is over the limit. */
export async function enforceRateLimit(options: RateLimitOptions): Promise<void> {
  const result = await checkRateLimit(options);
  if (!result.allowed) throw tooManyRequests(result.retryAfterSeconds);
}

export async function clearRateLimit(scope: string, identifier: string): Promise<void> {
  const hitKey = `rl:${scope}:${identifier}`;
  const banKey = `rl:ban:${scope}:${identifier}`;
  hits.delete(hitKey);
  bans.delete(banKey);
  limited.delete(limitedKey(scope, identifier));
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.del(hitKey, banKey, limitedKey(scope, identifier));
  } catch {}
}
