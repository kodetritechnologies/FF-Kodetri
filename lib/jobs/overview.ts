import "server-only";
import { connectDb } from "@/lib/db";
import { CronState } from "@/models/CronState";
import { Job } from "@/models/Job";
import { CRON_TASKS } from "./cron";

export interface JobsOverview {
  counts: { queued: number; running: number; failed: number; done: number };
  tasks: Array<{ key: string; name: string; schedule: string; lastRun: string; lastStatus: string; lastMessage: string; duration: number; nextRun: string; running: boolean; runs: number }>;
  jobs: Array<{ id: string; label: string; name: string; status: string; attempts: number; maxAttempts: number; error: string; result: string; created: string; runAt: string; finished: string }>;
  at: string;
}

/** What Background Jobs shows: counts, the scheduled tasks, and the newest jobs. */
export async function jobsOverview(status = ""): Promise<JobsOverview> {
  await connectDb();
  const day = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [queued, running, failed, done, states, jobs] = await Promise.all([
    Job.countDocuments({ status: "queued" }),
    Job.countDocuments({ status: "running" }),
    Job.countDocuments({ status: "failed" }),
    Job.countDocuments({ status: "done", finished_at: { $gte: day } }),
    CronState.find({ key: { $in: CRON_TASKS.map((task) => task.key) } }).lean(),
    Job.find((["queued", "running", "failed", "done"].includes(status) ? { status } : {}) as Record<string, unknown>).sort({ created_at: -1 }).limit(50).lean(),
  ]);
  const iso = (value: Date | null | undefined) => (value ? new Date(value).toISOString() : "");
  return {
    counts: { queued, running, failed, done },
    tasks: CRON_TASKS.map((task) => {
      const state = states.find((row) => row.key === task.key);
      return {
        key: task.key,
        name: task.name,
        schedule: task.schedule,
        lastRun: iso(state?.last_run_at),
        lastStatus: state?.last_status ?? "",
        lastMessage: state?.last_message ?? "",
        duration: state?.last_duration_ms ?? 0,
        nextRun: iso(state?.next_run_at),
        running: Boolean(state?.running_since),
        runs: state?.runs ?? 0,
      };
    }),
    jobs: jobs.map((job) => ({
      id: String(job._id),
      label: job.label || job.name,
      name: job.name,
      status: job.status,
      attempts: job.attempts,
      maxAttempts: job.max_attempts,
      error: job.last_error,
      result: job.result,
      created: iso(job.created_at),
      runAt: iso(job.run_at),
      finished: iso(job.finished_at),
    })),
    at: new Date().toISOString(),
  };
}
