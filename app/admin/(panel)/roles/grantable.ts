import "server-only";
import type { CurrentAdmin } from "@/lib/auth/current";
import { listModules } from "@/lib/modules/load";
import { MODULES, MODULE_RECORD_ACTIONS, can, type Action, type GrantableModule } from "@/lib/permissions";

/** Every module a role can be given: the fixed ones, then the Module Builder modules. */
export async function grantableModules(): Promise<GrantableModule[]> {
  const built = (await listModules()).map((item) => ({
    key: item.permission,
    label: item.name,
    group: "Modules (Module Builder)",
    actions: item.softDelete ? MODULE_RECORD_ACTIONS : MODULE_RECORD_ACTIONS.filter((action) => action !== "trash"),
  }));
  return [...(MODULES as readonly GrantableModule[]), ...built];
}

/** The "Module:action" pairs this admin may give to a role: only what they hold themselves. */
export function grantablePairs(admin: CurrentAdmin, modules: GrantableModule[]): string[] {
  const pairs: string[] = [];
  for (const mod of modules) {
    for (const action of mod.actions as readonly Action[]) {
      if (can(admin.access, mod.key, action)) pairs.push(`${mod.key}:${action}`);
    }
  }
  return pairs;
}
