"use server";

import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { CRON_TASKS, runTask } from "@/lib/jobs/cron";
import { jobsOverview, type JobsOverview } from "@/lib/jobs/overview";
import { retryJob } from "@/lib/jobs/queue";

export async function jobsOverviewAction(status: string): Promise<JobsOverview | null> {
  if (!(await authorize("Setting", "view"))) return null;
  return jobsOverview(String(status ?? ""));
}

export async function retryJobAction(id: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!/^[0-9a-f]{24}$/.test(String(id))) return { ok: false, message: "Job not found" };
  const ok = await retryJob(id);
  if (ok) await logActivity({ module: "Setting", action: "job_retry", actorId: actor.id, actorName: actor.name, targetId: id, summary: "Retried a failed background job" });
  return { ok, message: ok ? "The job will run again in a moment." : "Only failed jobs can be retried." };
}

export async function runTaskNowAction(key: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const task = CRON_TASKS.find((item) => item.key === key);
  if (!task) return { ok: false, message: "Task not found" };
  const result = await runTask(task, true);
  await logActivity({ module: "Setting", action: "task_run", actorId: actor.id, actorName: actor.name, summary: `Ran "${task.name}" by hand: ${result.message}` });
  return result;
}
