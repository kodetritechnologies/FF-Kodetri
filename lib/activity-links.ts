import "server-only";
import { recordModuleFor } from "@/lib/cms/registry";

/** Where in the admin panel the record of an activity log entry is opened. */
export function activityRecordHref(module: string, targetId: string): string {
  if (!/^[0-9a-f]{24}$/.test(targetId)) return "";
  if (module === "Order") return `/admin/orders/${targetId}`;
  if (module === "Customer") return `/admin/customers/${targetId}`;
  if (module === "Role") return `/admin/roles/${targetId}`;
  if (module === "Team") return `/admin/team/${targetId}`;
  const entry = recordModuleFor(module);
  return entry ? `${entry.basePath}/${targetId}/edit` : "";
}

/** "a.b.c" → value, for every leaf of a snapshot (arrays kept whole). */
export function flatten(value: unknown, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (["updated_at", "created_at", "_id"].includes(key) && !prefix) continue;
      flatten(item, prefix ? `${prefix}.${key}` : key, out);
    }
  } else out[prefix] = value === null || value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value);
  return out;
}

/** The fields that differ between two snapshots. */
export function diffSnapshots(before: unknown, after: unknown): Array<{ field: string; before: string; after: string }> {
  const a = flatten(before ?? {});
  const b = flatten(after ?? {});
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((field) => (a[field] ?? "") !== (b[field] ?? ""))
    .sort()
    .map((field) => ({ field, before: a[field] ?? "", after: b[field] ?? "" }));
}
