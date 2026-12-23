import { createLogger } from "@/lib/logger";
import { ActivityLog } from "@/models/ActivityLog";

const logger = createLogger("activity");

export interface ActivityInput {
  module: string;
  action: string;
  actorId?: string | null;
  actorName?: string;
  targetId?: string;
  summary?: string;
  meta?: Record<string, unknown>;
  ip?: string;
}

const SECRET = /pass(word)?|token|secret|hash|otp|api_?key|private|signature|session|two_factor|backup_code/i;
const MAX_SNAPSHOT = 40_000;

/** A copy of a record that is safe to keep in the log: no secrets, long texts shortened. */
export function cleanSnapshot(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value.length > 3000 ? `${value.slice(0, 3000)}…` : value;
  if (typeof value !== "object") return value;
  const id = (value as { _bsontype?: string; toHexString?: () => string })._bsontype === "ObjectId" ? (value as { toHexString: () => string }).toHexString() : null;
  if (id) return id;
  if (depth > 5) return "…";
  if (Array.isArray(value)) return value.slice(0, 200).map((item) => cleanSnapshot(item, depth + 1));
  if (value instanceof Map) return cleanSnapshot(Object.fromEntries(value), depth);
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (key === "__v" || SECRET.test(key)) continue;
    out[key] = cleanSnapshot(item, depth + 1);
  }
  return out;
}

/** The record as it is after the change, for "View Changes". */
async function snapshot(module: string, targetId: string): Promise<unknown> {
  if (!/^[0-9a-f]{24}$/.test(targetId)) return undefined;
  const { recordModuleFor } = await import("@/lib/cms/registry");
  const entry = recordModuleFor(module);
  if (!entry) return undefined;
  const doc = await entry.model.findById(targetId).lean().catch(() => null);
  if (!doc) return { deleted: true };
  const clean = cleanSnapshot(doc);
  return JSON.stringify(clean).length > MAX_SNAPSHOT ? undefined : clean;
}

/** The address and browser of the request being handled, when there is one (not in background jobs). */
async function requestInfo(): Promise<{ ip: string; userAgent: string }> {
  try {
    const { headers } = await import("next/headers");
    const list = await headers();
    const { getClientIp } = await import("@/lib/http/request");
    return { ip: getClientIp(list) ?? "", userAgent: (list.get("user-agent") ?? "").slice(0, 400) };
  } catch {
    return { ip: "", userAgent: "" };
  }
}

/** Records an entry in the activity log. Never throws: a failed log must not fail the action. */
export async function logActivity(input: ActivityInput): Promise<void> {
  try {
    const [request, after] = await Promise.all([requestInfo(), input.targetId ? snapshot(input.module, input.targetId).catch(() => undefined) : undefined]);
    await new ActivityLog({
      module: input.module,
      action: input.action,
      actor: input.actorId ?? null,
      actor_name: input.actorName ?? "System",
      target_id: input.targetId ?? "",
      summary: input.summary ?? "",
      meta: input.meta ?? {},
      ip: input.ip || request.ip,
      user_agent: request.userAgent,
      ...(after !== undefined ? { snapshot: after } : {}),
    }).save();
  } catch (error) {
    logger.error("Could not write activity log", error);
  }
}
