import Redis from "ioredis";
import { getEnv } from "@/lib/config/env";
import { createLogger } from "@/lib/logger";

const logger = createLogger("redis");

const store = globalThis as typeof globalThis & { __redis?: Redis | null };

/**
 * Returns the shared Redis client, or null when Redis is switched off.
 * Callers must handle null: every Redis-backed feature has an in-memory fallback.
 */
export function getRedis(): Redis | null {
  const env = getEnv();
  if (!env.REDIS_ENABLED) return null;
  if (store.__redis) return store.__redis;

  const client = new Redis({
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    db: env.REDIS_DB,
    password: env.REDIS_PASSWORD || undefined,
    keyPrefix: env.REDIS_KEY_PREFIX,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    retryStrategy: (attempt) => Math.min(attempt * 500, 10_000),
  });

  let lastError = "";
  client.on("error", (error) => {
    // The client retries forever; log each distinct problem once, not every retry.
    if (error.message !== lastError) {
      lastError = error.message;
      logger.error("Redis error", error);
    }
  });
  client.on("ready", () => {
    lastError = "";
    logger.info("Redis ready");
  });

  store.__redis = client;
  return client;
}

/** "ok" | "down" | "disabled" */
export async function redisStatus(): Promise<"ok" | "down" | "disabled"> {
  const client = getRedis();
  if (!client) return "disabled";
  try {
    // Commands sent before the first connection is up are rejected, so give a
    // just-created client a moment to connect before calling it down.
    if (client.status !== "ready") {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 2000);
        client.once("ready", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
    return (await client.ping()) === "PONG" ? "ok" : "down";
  } catch {
    return "down";
  }
}
