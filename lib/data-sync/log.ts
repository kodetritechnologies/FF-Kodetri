import "server-only";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { DataSyncLog } from "@/models/DataSyncLog";

const logger = createLogger("data-sync");

export interface SyncTotals {
  total: number;
  ok: number;
  failed: number;
  skipped?: number;
  errors?: string[];
}

/** Starts a log entry (status pending) and returns its id. Never throws. */
export async function startSyncLog(input: {
  action: "Import" | "Export";
  what: string;
  source: string;
  fileName?: string;
  actor: { id: string; name: string } | null;
  userAgent?: string;
}): Promise<string | null> {
  try {
    await connectDb();
    const doc = await new DataSyncLog({
      action: input.action,
      model_name: input.what.slice(0, 200),
      source: input.source,
      file_name: (input.fileName ?? "").slice(0, 200),
      actor: input.actor?.id ?? null,
      actor_name: input.actor?.name ?? "",
      user_agent: (input.userAgent ?? "").slice(0, 300),
    }).save();
    return String(doc._id);
  } catch (error) {
    logger.error("Could not start an import/export log", error);
    return null;
  }
}

/** Finishes a log entry with its totals; the status follows from them. */
export async function finishSyncLog(id: string | null, totals: SyncTotals, fatal?: string): Promise<void> {
  if (!id) return;
  const errors = [...(totals.errors ?? []), ...(fatal ? [fatal] : [])].slice(0, 500).map((line) => line.slice(0, 500));
  const status = fatal || (totals.failed > 0 && totals.ok === 0 && (totals.skipped ?? 0) === 0) ? "failed" : totals.failed > 0 ? "partial_success" : "completed";
  try {
    await DataSyncLog.updateOne(
      { _id: id },
      { $set: { status, total_records: totals.total, successful_records: totals.ok, failed_records: totals.failed, skipped_records: totals.skipped ?? 0, error_logs: errors, finished_at: new Date() } },
    );
  } catch (error) {
    logger.error("Could not finish an import/export log", error);
  }
}

/** For exports that happen in one go: start and finish together. */
export async function logExport(input: { what: string; source: string; fileName: string; actor: { id: string; name: string }; count: number; userAgent?: string }) {
  const id = await startSyncLog({ action: "Export", what: input.what, source: input.source, fileName: input.fileName, actor: input.actor, userAgent: input.userAgent });
  await finishSyncLog(id, { total: input.count, ok: input.count, failed: 0 });
}
