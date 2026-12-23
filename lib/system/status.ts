import "server-only";
import fs from "fs";
import os from "os";
import mongoose from "mongoose";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { getRedis } from "@/lib/redis";
import { Job } from "@/models/Job";
import { PageView } from "@/models/PageView";

export type Health = "good" | "warning" | "critical" | "off";

export interface SystemStatus {
  at: string;
  overall: Health;
  cpu: { percent: number; cores: number; model: string; load: number[]; status: Health };
  memory: { percent: number; usedBytes: number; totalBytes: number; status: Health };
  disk: { percent: number; usedBytes: number; totalBytes: number; mount: string; status: Health };
  network: { downBytesPerSec: number; upBytesPerSec: number; available: boolean };
  process: { rssBytes: number; heapUsedBytes: number; heapTotalBytes: number; uptimeSeconds: number; node: string; pid: number };
  server: { hostname: string; platform: string; uptimeSeconds: number };
  mongodb: { status: Health; connected: boolean; pingMs: number | null; connections: number | null; opsPerSec: number | null; version: string };
  redis: { status: Health; enabled: boolean; pingMs: number | null; memory: string; opsPerSec: number | null; clients: number | null; version: string; error: string };
  jobs: { queued: number; running: number; failed: number };
  visitors: { active: number };
}

/** Readings from the previous call, so CPU, network and database figures are per second. */
interface Sample {
  at: number;
  cpu: { idle: number; total: number };
  net: { rx: number; tx: number } | null;
  mongoOps: number | null;
}
const samples = globalThis as typeof globalThis & { __systemSample?: Sample };

function cpuTimes() {
  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    idle += cpu.times.idle;
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.irq + cpu.times.idle;
  }
  return { idle, total };
}

/** Linux: received and sent bytes on every network card except loopback. */
function networkBytes(): { rx: number; tx: number } | null {
  try {
    const lines = fs.readFileSync("/proc/net/dev", "utf8").split("\n").slice(2);
    let rx = 0;
    let tx = 0;
    for (const line of lines) {
      const [name, data] = line.split(":");
      if (!data || name.trim() === "lo") continue;
      const fields = data.trim().split(/\s+/).map(Number);
      rx += fields[0] || 0;
      tx += fields[8] || 0;
    }
    return { rx, tx };
  } catch {
    return null;
  }
}

/** Linux counts disk cache as used; MemAvailable is what programs can really still get. */
function memoryNumbers() {
  const total = os.totalmem();
  try {
    const available = Number(/MemAvailable:\s+(\d+)/.exec(fs.readFileSync("/proc/meminfo", "utf8"))?.[1]) * 1024;
    if (available > 0) return { total, used: total - available };
  } catch {}
  return { total, used: total - os.freemem() };
}

const level = (percent: number): Health => (percent >= 90 ? "critical" : percent >= 75 ? "warning" : "good");
const round = (value: number) => Math.round(value * 10) / 10;

async function timed<T>(work: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const started = performance.now();
  const value = await work();
  return { value, ms: Math.round(performance.now() - started) };
}

async function mongoStatus(seconds: number | null, previous: Sample | undefined) {
  try {
    await connectDb();
    const db = mongoose.connection.db;
    if (!db) throw new Error("Not connected");
    const ping = await timed(() => db.admin().ping());
    // serverStatus needs the clusterMonitor role; without it the counts are just left out.
    const server = await db
      .admin()
      .serverStatus()
      .catch(() => null);
    const ops = server?.opcounters ? Object.values(server.opcounters as Record<string, number>).reduce((sum, value) => sum + Number(value || 0), 0) : null;
    const opsPerSec = ops !== null && previous?.mongoOps != null && seconds ? Math.max(0, Math.round((ops - previous.mongoOps) / seconds)) : null;
    return {
      ops,
      info: {
        status: (ping.ms > 500 ? "warning" : "good") as Health,
        connected: true,
        pingMs: ping.ms,
        connections: server?.connections?.current ?? null,
        opsPerSec,
        version: String(server?.version ?? ""),
      },
    };
  } catch {
    return { ops: null, info: { status: "critical" as Health, connected: false, pingMs: null, connections: null, opsPerSec: null, version: "" } };
  }
}

async function redisStatus(): Promise<SystemStatus["redis"]> {
  const off = { pingMs: null, memory: "", opsPerSec: null, clients: null, version: "", error: "" };
  if (!getEnv().REDIS_ENABLED) return { status: "off", enabled: false, ...off };
  const redis = getRedis();
  try {
    if (!redis) throw new Error("No client");
    const ping = await timed(() => redis.ping());
    const info = await redis.info();
    const field = (name: string) => new RegExp(`^${name}:(.*)$`, "m").exec(info)?.[1]?.trim() ?? "";
    return {
      status: ping.ms > 200 ? "warning" : "good",
      enabled: true,
      pingMs: ping.ms,
      memory: field("used_memory_human"),
      opsPerSec: Number(field("instantaneous_ops_per_sec")) || 0,
      clients: Number(field("connected_clients")) || 0,
      version: field("redis_version"),
      error: "",
    };
  } catch (error) {
    return { status: "critical", enabled: true, ...off, error: (error as Error).message || "Redis is not reachable" };
  }
}

/** One reading of the server, the databases and the app. */
export async function systemStatus(): Promise<SystemStatus> {
  const now = Date.now();
  const previous = samples.__systemSample;
  const seconds = previous ? (now - previous.at) / 1000 : null;

  // CPU use is measured between two readings: the last call's, or one taken a moment ago.
  let before = previous?.cpu;
  if (!before || seconds === null || seconds > 60) {
    before = cpuTimes();
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const cpu = cpuTimes();
  const cores = os.cpus().length || 1;
  const cpuPercent = cpu.total > before.total ? round(100 * (1 - (cpu.idle - before.idle) / (cpu.total - before.total))) : 0;

  const memory = memoryNumbers();
  const memoryPercent = round((memory.used / memory.total) * 100);

  let disk = { total: 0, used: 0 };
  try {
    const stats = fs.statfsSync(process.cwd());
    disk = { total: stats.blocks * stats.bsize, used: (stats.blocks - stats.bavail) * stats.bsize };
  } catch {}
  const diskPercent = disk.total ? round((disk.used / disk.total) * 100) : 0;

  const net = networkBytes();
  const network =
    net && previous?.net && seconds
      ? { downBytesPerSec: Math.max(0, Math.round((net.rx - previous.net.rx) / seconds)), upBytesPerSec: Math.max(0, Math.round((net.tx - previous.net.tx) / seconds)), available: true }
      : { downBytesPerSec: 0, upBytesPerSec: 0, available: net !== null };

  const [mongo, redis] = await Promise.all([mongoStatus(seconds, previous), redisStatus()]);
  const [queued, running, failed, active] = mongo.info.connected
    ? await Promise.all([
        Job.countDocuments({ status: "queued" }),
        Job.countDocuments({ status: "running" }),
        Job.countDocuments({ status: "failed", finished_at: { $gte: new Date(now - 24 * 3600_000) } }),
        PageView.distinct("visitor", { last_seen: { $gte: new Date(now - 5 * 60_000) }, left: false }).then((list) => list.length),
      ])
    : [0, 0, 0, 0];

  samples.__systemSample = { at: now, cpu, net, mongoOps: mongo.ops };

  const usage = process.memoryUsage();
  const parts: Health[] = [level(cpuPercent), level(memoryPercent), level(diskPercent), mongo.info.status, redis.status];
  const overall: Health = parts.includes("critical") ? "critical" : parts.includes("warning") ? "warning" : "good";
  return {
    at: new Date(now).toISOString(),
    overall,
    cpu: { percent: cpuPercent, cores, model: os.cpus()[0]?.model?.trim() ?? "", load: os.loadavg().map(round), status: level(cpuPercent) },
    memory: { percent: memoryPercent, usedBytes: memory.used, totalBytes: memory.total, status: level(memoryPercent) },
    disk: { percent: diskPercent, usedBytes: disk.used, totalBytes: disk.total, mount: process.cwd(), status: level(diskPercent) },
    network,
    process: { rssBytes: usage.rss, heapUsedBytes: usage.heapUsed, heapTotalBytes: usage.heapTotal, uptimeSeconds: Math.round(process.uptime()), node: process.version, pid: process.pid },
    server: { hostname: os.hostname(), platform: `${os.type()} ${os.release()}`, uptimeSeconds: Math.round(os.uptime()) },
    mongodb: mongo.info,
    redis,
    jobs: { queued, running, failed },
    visitors: { active },
  };
}
