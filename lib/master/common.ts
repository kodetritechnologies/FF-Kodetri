import "server-only";
import type { Model } from "mongoose";
import { plainText } from "@/lib/security/sanitize";

export const isId = (value: unknown) => /^[0-9a-f]{24}$/.test(String(value ?? ""));

/** Names typed one per line: trimmed, cleaned, blank lines and repeats dropped. */
export function linesOf(text: string, maxLength: number, maxLines = 50): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const name = plainText(raw).slice(0, maxLength).trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
    if (out.length >= maxLines) break;
  }
  return out;
}

/** The "Type" value of a form with a type select and an "other" box. */
export function typeFrom(formData: FormData): string {
  const picked = String(formData.get("type") ?? "").trim();
  const other = String(formData.get("type_other") ?? "").trim();
  return plainText(picked === "other" ? other : picked)
    .toLowerCase()
    .slice(0, 50);
}

/** Every distinct value of `field`, sorted, merged with `base`. */
export async function distinctValues(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any master model
  model: Model<any>,
  field: string,
  base: string[] = [],
): Promise<string[]> {
  const found = (await model.distinct(field)) as unknown[];
  return [...new Set([...base, ...found.map((value) => String(value ?? "").trim()).filter(Boolean)])].sort();
}

/** Case-insensitive exact match, safe against regex input. */
export const exactly = (text: string) => ({ $regex: `^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" });

/** Ids of a record and everything below it in a parent tree. */
export async function withDescendants(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Category or Region
  model: Model<any>,
  rootId: string,
): Promise<string[]> {
  const all = [rootId];
  let level = [rootId];
  for (let depth = 0; depth < 20 && level.length > 0; depth++) {
    const children = await model.find({ parent: { $in: level } }).select("_id").lean();
    level = children.map((child) => String(child._id));
    all.push(...level);
  }
  return all;
}

/** True when `candidateParent` is `id` itself or sits somewhere below it. */
export async function wouldLoop(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Category or Region
  model: Model<any>,
  id: string,
  candidateParent: string,
): Promise<boolean> {
  let cursor: string | null = candidateParent;
  for (let hops = 0; cursor && hops < 50; hops++) {
    if (cursor === id) return true;
    const up: { parent?: unknown } | null = await model.findById(cursor).select("parent").lean();
    cursor = up?.parent ? String(up.parent) : null;
  }
  return false;
}

export function fieldErrors(issues: Array<{ path: PropertyKey[]; message: string }>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}
