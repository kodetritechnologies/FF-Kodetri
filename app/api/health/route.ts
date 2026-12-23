import { getEnv } from "@/lib/config/env";
import { pingDb } from "@/lib/db";
import { isInstalled } from "@/lib/install/state";
import { getRedis, redisStatus } from "@/lib/redis";

const WORKERS = ["cron", "queue"] as const;

const toMb = (bytes: number) => Math.round((bytes / 1024 / 1024) * 100) / 100;

function memory() {
  const usage = process.memoryUsage();
  return {
    rssMB: toMb(usage.rss),
    heapUsedMB: toMb(usage.heapUsed),
    heapTotalMB: toMb(usage.heapTotal),
    externalMB: toMb(usage.external),
  };
}

/** Workers write a heartbeat key to Redis every 30s; a missing key means the worker is down. */
async function workerStatus(): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const redis = getRedis();
  for (const name of WORKERS) {
    if (!redis) {
      result[name] = "disabled";
      continue;
    }
    try {
      result[name] = (await redis.get(`heartbeat:${name}`)) ? "alive" : "down";
    } catch {
      result[name] = "unknown";
    }
  }
  return result;
}

export async function GET() {
  const base = { timestamp: new Date().toISOString(), uptimeSeconds: Math.round(process.uptime()) };

  if (!isInstalled()) {
    return Response.json({ status: "not_installed", ...base, memory: memory() });
  }

  try {
    const env = getEnv();
    const [databaseOk, redis] = await Promise.all([pingDb(), redisStatus()]);
    const workers = await workerStatus();

    if (!databaseOk) {
      return Response.json(
        { status: "unhealthy", ...base, database: "down", redis, workers, memory: memory() },
        { status: 503 },
      );
    }

    const degraded = redis === "down" || Object.values(workers).includes("down");
    return Response.json({
      status: degraded ? "degraded" : "healthy",
      ...base,
      environment: env.NODE_ENV,
      database: "connected",
      redis,
      workers,
      memory: memory(),
    });
  } catch {
    return Response.json(
      {
        status: "unhealthy",
        ...base,
        error: "Configuration could not be loaded",
        memory: memory(),
      },
      { status: 503 },
    );
  }
}
