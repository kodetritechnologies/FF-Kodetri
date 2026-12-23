"use server";

import {
  tcpCheck,
  isProjectWritable,
  testMongo,
  testRedis,
  type CheckResult,
} from "@/lib/install/checks";
import { runInstall } from "@/lib/install/finalize";
import {
  databaseSchema,
  installSchema,
  redisSchema,
  toFieldErrors,
  type FieldErrors,
} from "@/lib/install/schema";
import { isInstalled } from "@/lib/install/state";
import { createLogger } from "@/lib/logger";

const logger = createLogger("install");

// Every action here is reachable by anyone until installation finishes, and by no one after.
const CLOSED = "Installation is already complete.";

export interface SystemCheck {
  nodeVersion: string;
  nodeOk: boolean;
  writable: boolean;
  mongoReachable: boolean;
  redisReachable: boolean;
}

export async function systemCheckAction(): Promise<SystemCheck | null> {
  if (isInstalled()) return null;
  const [mongoReachable, redisReachable] = await Promise.all([
    tcpCheck("127.0.0.1", 27017),
    tcpCheck("127.0.0.1", 6379),
  ]);
  const major = Number(process.versions.node.split(".")[0]);
  return {
    nodeVersion: process.versions.node,
    nodeOk: major >= 20,
    writable: isProjectWritable(),
    mongoReachable,
    redisReachable,
  };
}

export async function testDatabaseAction(input: unknown): Promise<CheckResult> {
  if (isInstalled()) return { ok: false, error: CLOSED };
  const parsed = databaseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  return testMongo(parsed.data);
}

export async function testRedisAction(input: unknown): Promise<CheckResult> {
  if (isInstalled()) return { ok: false, error: CLOSED };
  const parsed = redisSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  return testRedis(parsed.data);
}

export interface InstallResult {
  ok: boolean;
  error?: string;
  fieldErrors?: FieldErrors;
}

let installing = false;

export async function installAction(input: unknown): Promise<InstallResult> {
  if (isInstalled()) return { ok: false, error: CLOSED };
  if (installing) return { ok: false, error: "Installation is already running. Please wait." };

  const parsed = installSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Some details are missing or invalid. Please review the highlighted steps.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }
  const data = parsed.data;

  installing = true;
  try {
    // Check the connections before anything is written to disk.
    const database = await testMongo(data.database);
    if (!database.ok) {
      return {
        ok: false,
        error: `Database: ${database.error}`,
        fieldErrors: { "database.host": database.error! },
      };
    }
    if (data.redis.enabled) {
      const redis = await testRedis(data.redis);
      if (!redis.ok) {
        return {
          ok: false,
          error: `Redis: ${redis.error}`,
          fieldErrors: { "redis.host": redis.error! },
        };
      }
    }
    if (!isProjectWritable()) {
      return {
        ok: false,
        error: "The project folder is not writable, so the configuration cannot be saved.",
      };
    }

    await runInstall(data);
    logger.info("Installation complete");
    return { ok: true };
  } catch (error) {
    logger.error("Installation failed", error);
    return {
      ok: false,
      error: `Installation failed: ${(error as Error).message || "unknown error"}. The configuration was not saved, so you can try again.`,
    };
  } finally {
    installing = false;
  }
}
