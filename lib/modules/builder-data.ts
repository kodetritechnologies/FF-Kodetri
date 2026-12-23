import "server-only";
import { distinctValues } from "@/lib/master/common";
import { Category } from "@/models/Category";
import { listModules } from "./load";

/** What the builder's field settings offer: category types and the other modules. */
export async function builderChoices(): Promise<{ categoryTypes: string[]; modules: Array<{ slug: string; name: string }> }> {
  const [categoryTypes, modules] = await Promise.all([distinctValues(Category, "type"), listModules()]);
  return { categoryTypes, modules: modules.map((item) => ({ slug: item.slug, name: item.name })) };
}
