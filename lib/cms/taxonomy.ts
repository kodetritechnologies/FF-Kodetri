import "server-only";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { plainText } from "@/lib/security/sanitize";
import { Tag } from "@/models/Tag";

const MAX_TAGS = 30;
const isId = (value: string) => /^[0-9a-f]{24}$/.test(value);

/** Turns submitted tag values into tag ids, creating tags that were typed in ("new:<name>"). */
export async function resolveTags(type: "blog" | "product", values: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const value of values.slice(0, MAX_TAGS)) {
    if (isId(value)) {
      if (await Tag.exists({ _id: value, type })) ids.push(value);
      continue;
    }
    if (!value.startsWith("new:")) continue;
    const name = plainText(value.slice(4)).slice(0, 100);
    if (!name) continue;
    // Typing the name of an existing tag reuses it instead of making a twin.
    const pattern = `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`;
    const existing = await Tag.findOne({ type, name: { $regex: pattern, $options: "i" } }).lean();
    if (existing) {
      ids.push(String(existing._id));
      continue;
    }
    const tag = await new Tag({ name, slug: await uniqueSlug(Tag, toSlug(name) || "tag"), type }).save();
    ids.push(String(tag._id));
  }
  return [...new Set(ids)];
}
