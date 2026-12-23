import type { Model } from "mongoose";

/** "Hello World!" → "hello-world". With allowPath, "/" is kept for nested page paths. */
export function toSlug(text: string, allowPath = false): string {
  const cleaned = text
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(allowPath ? /[^a-z0-9\-/]/g : /[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/\/+/g, "/")
    .replace(/^[-/]+|[-/]+$/g, "");
  return cleaned.slice(0, 90);
}

/** Returns `base`, or `base-1`, `base-2`, ... — the first one no other document uses. */
export async function uniqueSlug(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- works with every model that has a slug
  model: Model<any>,
  base: string,
  excludeId?: string,
): Promise<string> {
  const root = base || "item";
  for (let n = 0; n < 200; n++) {
    const candidate = n === 0 ? root : `${root}-${n}`;
    const taken = await model.exists(
      excludeId ? { slug: candidate, _id: { $ne: excludeId } } : { slug: candidate },
    );
    if (!taken) return candidate;
  }
  return `${root}-${Date.now()}`;
}
