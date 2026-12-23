import "server-only";
import { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import {
  resolveWebsiteById,
  resolveWebsiteContext,
  runWithoutWebsiteScope,
  runWithWebsite,
} from "@/lib/tenant/context";
import { Job } from "@/models/Job";

const logger = createLogger("jobs");
const LOCK_MS = 10 * 60 * 1000;
const PER_TICK = 25;

export type JobHandler = (data: Record<string, unknown>) => Promise<string | void>;

const handlers = new Map<string, JobHandler>();

/** Registers what a job name does. Handlers throw to fail (and be tried again). */
export function defineJob(name: string, handler: JobHandler) {
  handlers.set(name, handler);
}

/** Queues work for the background. Captures active website_id when present. */
export async function enqueue(
  name: string,
  data: Record<string, unknown>,
  options: { label?: string; runAt?: Date; maxAttempts?: number } = {},
) {
  await connectDb();
  const ctx = await resolveWebsiteContext();
  const job = await runWithoutWebsiteScope(() =>
    new Job({
      ...(ctx ? { website_id: new Types.ObjectId(ctx.websiteId) } : {}),
      name,
      data,
      label: options.label ?? name,
      run_at: options.runAt ?? new Date(),
      max_attempts: options.maxAttempts ?? 3,
    }).save(),
  );
  logger.info(`Job queued: "${job.label}" (${name})`, { jobId: String(job._id), name, runAt: job.run_at });
  setTimeout(() => void processQueue().catch(() => {}), 50);
  return String(job._id);
}

const backoff = (attempt: number) => 30_000 * 4 ** Math.max(0, attempt - 1);

let busy = false;

/** Runs the jobs that are due across all websites inside each job's Website context. */
export async function processQueue(): Promise<number> {
  if (busy) return 0;
  busy = true;
  let ran = 0;
  try {
    await connectDb();
    await import("./handlers");
    for (let i = 0; i < PER_TICK; i++) {
      const now = new Date();
      const job = await Job.findOneAndUpdate(
        { $or: [{ status: "queued", run_at: { $lte: now } }, { status: "running", locked_until: { $lt: now } }] },
        { $set: { status: "running", started_at: now, locked_until: new Date(now.getTime() + LOCK_MS) }, $inc: { attempts: 1 } },
        { sort: { run_at: 1 }, returnDocument: "after" },
      ).setOptions({ skipWebsiteScope: true });
      if (!job) break;
      ran++;
      const handler = handlers.get(job.name);
      try {
        if (!handler) throw new Error(`No handler for "${job.name}"`);
        const rawWebsiteId = (job as unknown as { website_id?: unknown }).website_id;
        const siteId = rawWebsiteId ? String(rawWebsiteId) : "";
        let result: string | void;
        if (siteId) {
          const siteCtx = await resolveWebsiteById(siteId);
          if (!siteCtx) throw new Error(`Website ${siteId} no longer exists`);
          result = await runWithWebsite(siteCtx, () => handler((job.data ?? {}) as Record<string, unknown>));
        } else {
          result = await runWithoutWebsiteScope(() => handler((job.data ?? {}) as Record<string, unknown>));
        }
        await Job.updateOne(
          { _id: job._id },
          { $set: { status: "done", finished_at: new Date(), locked_until: null, last_error: "", result: String(result ?? "").slice(0, 500) } },
        ).setOptions({ skipWebsiteScope: true });
        logger.info(`Job completed: "${job.label}" (${job.name})`, { jobId: String(job._id), attempt: job.attempts, result: result ?? "" });
      } catch (error) {
        const message = (error as Error).message?.slice(0, 1000) || "Failed";
        const again = job.attempts < job.max_attempts;
        if (again) {
          logger.warn(`Job "${job.label}" failed on attempt ${job.attempts}/${job.max_attempts}, retrying`, {
            jobId: String(job._id),
            name: job.name,
            error: message,
          });
        } else {
          logger.error(`Job "${job.label}" failed for good`, error);
        }
        await Job.updateOne(
          { _id: job._id },
          {
            $set: again
              ? { status: "queued", run_at: new Date(Date.now() + backoff(job.attempts)), locked_until: null, last_error: message }
              : { status: "failed", finished_at: new Date(), locked_until: null, last_error: message },
          },
        ).setOptions({ skipWebsiteScope: true });
      }
    }
  } finally {
    busy = false;
  }
  return ran;
}

/** "Retry" in Background Jobs: a failed job runs again now, with its tries reset. */
export async function retryJob(id: string): Promise<boolean> {
  await connectDb();
  const result = await Job.updateOne({ _id: id, status: "failed" }, { $set: { status: "queued", run_at: new Date(), attempts: 0, last_error: "" } });
  if (result.modifiedCount) setTimeout(() => void processQueue().catch(() => {}), 50);
  return result.modifiedCount > 0;
}
