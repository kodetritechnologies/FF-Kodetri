import fs from "fs";
import net from "net";
import path from "path";
import Redis from "ioredis";
import mongoose from "mongoose";
import { buildMongoUri, type MongoParams } from "@/lib/db";

export interface CheckResult {
  ok: boolean;
  error?: string;
}

export function tcpCheck(host: string, port: number, timeoutMs = 2500): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const done = (open: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
    socket.once("timeout", () => done(false));
    socket.connect(port, host);
  });
}

export function isProjectWritable(): boolean {
  const probe = path.join(process.cwd(), `.write-test-${process.pid}`);
  try {
    fs.writeFileSync(probe, "ok");
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

export async function testMongo(params: MongoParams): Promise<CheckResult> {
  const connection = mongoose.createConnection(buildMongoUri(params), {
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
  });
  try {
    await connection.asPromise();
    // Run a real command in the target database: a ping alone passes without valid access.
    await connection.db?.listCollections({}, { nameOnly: true }).toArray();
    return { ok: true };
  } catch (error) {
    const err = error as { codeName?: string; code?: number; message?: string };
    if (
      err.codeName === "AuthenticationFailed" ||
      err.code === 18 ||
      err.code === 8000 ||
      /bad auth|auth.*failed|authentication failed/i.test(err.message || "")
    ) {
      return {
        ok: false,
        error: "Authentication failed. Check the username, password and auth database.",
      };
    }
    if (err.codeName === "Unauthorized" || err.code === 13) {
      return {
        ok: false,
        error:
          "Connected, but this user has no access to the database. Enter credentials or grant access.",
      };
    }
    return { ok: false, error: err.message || "Could not connect to MongoDB" };
  } finally {
    await connection.close().catch(() => {});
  }
}

export interface RedisParams {
  host: string;
  port: number;
  db: number;
  password?: string;
}

export async function testRedis(params: RedisParams): Promise<CheckResult> {
  const client = new Redis({
    host: params.host,
    port: params.port,
    db: params.db,
    password: params.password || undefined,
    lazyConnect: true,
    connectTimeout: 4000,
    maxRetriesPerRequest: 0,
    retryStrategy: () => null,
  });
  // connect() rejects with a generic "Connection is closed"; the real cause arrives here.
  let cause = "";
  client.on("error", (error: NodeJS.ErrnoException) => {
    cause = error.code || error.message;
  });
  try {
    await client.connect();
    await client.ping();
    return { ok: true };
  } catch (error) {
    const message = (error as Error).message || "";
    if (/NOAUTH|WRONGPASS/i.test(`${message} ${cause}`)) {
      return { ok: false, error: "Redis rejected the password." };
    }
    if (cause === "ECONNREFUSED") {
      return {
        ok: false,
        error: `Nothing is listening on ${params.host}:${params.port}. Is Redis running?`,
      };
    }
    if (cause === "ENOTFOUND" || cause === "EAI_AGAIN") {
      return { ok: false, error: `The host "${params.host}" could not be found.` };
    }
    if (cause === "ETIMEDOUT") {
      return { ok: false, error: `Timed out connecting to ${params.host}:${params.port}.` };
    }
    return { ok: false, error: cause || message || "Could not connect to Redis" };
  } finally {
    client.disconnect();
  }
}
