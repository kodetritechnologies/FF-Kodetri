import { createLogger } from "@/lib/logger";

const logger = createLogger("scheduler");
const TICK_MS = 15 * 1000;

declare global {
  var __saScheduler: ReturnType<typeof setInterval> | undefined;
}

/**
 * Runs the background work every 15 seconds in this server process: queued jobs, then the
 * scheduled tasks that are due (see lib/jobs/cron). Work is claimed in the database first, so
 * several servers never do the same job twice. No Redis needed.
 */
export function startScheduler() {
  // Development reloads this file; keep a single timer.
  if (globalThis.__saScheduler) return;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const { processQueue } = await import("./queue");
      const { runDueTasks } = await import("./cron");
      await processQueue();
      await runDueTasks();
    } catch (error) {
      logger.error("A background job failed", error);
    } finally {
      running = false;
    }
  };
  globalThis.__saScheduler = setInterval(() => void tick(), TICK_MS);
  globalThis.__saScheduler.unref?.();
  setTimeout(() => void tick(), 5000);
  logger.info("Background scheduler started", { tickMs: TICK_MS });
}
