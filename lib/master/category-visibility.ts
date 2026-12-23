import "server-only";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { Setting } from "@/models/Setting";

const KEY = "visible-category-types";

/**
 * Category types offered in the menu builder. Null means the switch has never been used,
 * in which case every type is offered.
 */
export async function visibleCategoryTypes(): Promise<string[] | null> {
  await connectDb();
  const doc = await Setting.findOne({ key: KEY }).lean();
  return Array.isArray(doc?.value) ? (doc.value as string[]) : null;
}

export async function setCategoryTypeVisible(type: string, visible: boolean, allTypes: string[]): Promise<string[]> {
  const current = (await visibleCategoryTypes()) ?? allTypes;
  const next = visible ? [...new Set([...current, type])] : current.filter((item) => item !== type);
  await saveSetting(KEY, next);
  return next;
}
