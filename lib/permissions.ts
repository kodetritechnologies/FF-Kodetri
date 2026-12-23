export const ACTIONS = ["view", "create", "update", "delete", "trash"] as const;
export type Action = (typeof ACTIONS)[number];

export type PermissionSet = Record<Action, boolean>;

/**
 * Every module that can be granted to a role. Later phases add their modules here;
 * the role editor and the permission checks pick them up from this one list.
 */
export const MODULES = [
  { key: "Dashboard", label: "Dashboard", group: "General", actions: ["view"] },
  { key: "Analytics", label: "Website Analytics & Live Traffic", group: "General", actions: ["view"] },
  { key: "Page", label: "Pages", group: "CMS", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Blog", label: "Blogs", group: "CMS", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Navigation", label: "Navigation", group: "CMS", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Faq", label: "FAQ", group: "CMS", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Slider", label: "Slider", group: "CMS", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "MobileApp", label: "Mobile App (screens, settings, builds)", group: "CMS", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Marketing", label: "Marketing", group: "CMS", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Inquiry", label: "Inquiry", group: "CMS", actions: ["view", "update", "delete", "trash"] },
  { key: "SupportTicket", label: "Support Ticket", group: "CMS", actions: ["view", "update", "delete", "trash"] },
  {
    key: "Team",
    label: "Team members",
    group: "Access",
    actions: ["view", "create", "update", "delete"],
  },
  { key: "Role", label: "Roles", group: "Access", actions: ["view", "create", "update", "delete"] },
  { key: "ActivityLog", label: "Activity log", group: "Access", actions: ["view", "delete"] },
  { key: "DataTools", label: "Import & Export", group: "System", actions: ["view", "create", "delete"] },
  { key: "MailLog", label: "Mail logs", group: "System", actions: ["view", "delete"] },
  { key: "LoginLog", label: "Login logs", group: "System", actions: ["view", "delete"] },
  { key: "RequestLog", label: "Traffic logs (every request)", group: "System", actions: ["view", "update", "delete"] },
  { key: "ApiKey", label: "API Keys", group: "System", actions: ["view", "create", "delete"] },
  { key: "System", label: "System Tools (status, logs, blocked IPs, cache)", group: "System", actions: ["view", "update"] },
  { key: "ThemeEditor", label: "Theme Code Editor", group: "System", actions: ["view", "update", "delete"] },
  { key: "File", label: "File Manager", group: "System", actions: ["view", "create", "delete"] },
  { key: "Setting", label: "Settings", group: "System", actions: ["view", "update"] },
  { key: "Form", label: "Form Builder", group: "Builders", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "FormSubmission", label: "Form Submissions", group: "Builders", actions: ["view", "delete"] },
  { key: "CustomField", label: "Custom Field", group: "Builders", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "ModuleBuilder", label: "Module Builder", group: "Builders", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "MailTemplate", label: "Mail Templates", group: "System", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Category", label: "Category", group: "Master data", actions: ["view", "create", "update", "delete"] },
  { key: "Tag", label: "Tags", group: "Master data", actions: ["view", "create", "update", "delete"] },
  {
    key: "Language",
    label: "Languages",
    group: "Master data",
    actions: ["view", "create", "update", "delete"],
  },
  {
    key: "Currency",
    label: "Currencies",
    group: "Master data",
    actions: ["view", "create", "update", "delete"],
  },
  {
    key: "Region",
    label: "Regions",
    group: "Master data",
    actions: ["view", "create", "update", "delete"],
  },
  {
    key: "Unit",
    label: "Units",
    group: "Master data",
    actions: ["view", "create", "update", "delete"],
  },
  {
    key: "Status",
    label: "Statuses",
    group: "Master data",
    actions: ["view", "create", "update", "delete"],
  },
  { key: "Product", label: "Products", group: "Store", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Brand", label: "Brands", group: "Store", actions: ["view", "create", "update", "delete"] },
  { key: "Warehouse", label: "Warehouses, stock and transfers", group: "Store", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Order", label: "Orders", group: "Store", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Customer", label: "Customers", group: "Store", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Coupon", label: "Coupons", group: "Store", actions: ["view", "create", "update", "delete", "trash"] },
  { key: "Wallet", label: "Customer wallets", group: "Store", actions: ["view", "create"] },
  { key: "Report", label: "Store reports", group: "Store", actions: ["view"] },
] as const satisfies ReadonlyArray<{
  key: string;
  label: string;
  group: string;
  actions: readonly Action[];
}>;

export type ModuleKey = (typeof MODULES)[number]["key"];

/**
 * Records of a module made in the Module Builder have their own permission, keyed by the
 * module's id ("dm_<id>") so renaming the module or its slug keeps the roles working.
 */
export type ModulePermissionKey = `dm_${string}`;
export type PermissionKey = ModuleKey | ModulePermissionKey;

export const modulePermissionKey = (moduleId: string): ModulePermissionKey => `dm_${moduleId}`;

/** What module records support; "trash" only matters for modules with Soft Delete on. */
export const MODULE_RECORD_ACTIONS: readonly Action[] = ["view", "create", "update", "delete", "trash"];

export interface RoleAccess {
  fullAccess: boolean;
  permissions: Record<string, Partial<PermissionSet>>;
}

export function can(
  access: RoleAccess | null | undefined,
  module: PermissionKey,
  action: Action,
): boolean {
  if (!access) return false;
  if (access.fullAccess) return true;
  return access.permissions[module]?.[action] === true;
}

/** A module that can be granted to a role: a fixed one, or one made in the Module Builder. */
export interface GrantableModule {
  key: PermissionKey;
  label: string;
  group: string;
  actions: readonly Action[];
}

/**
 * True when every permission a role grants is also held by `access`. A limited admin may
 * only hand out, manage or edit roles that are no stronger than their own.
 */
export function roleWithinAccess(
  access: RoleAccess | null | undefined,
  role: { full_access?: boolean; permissions?: unknown },
): boolean {
  if (!access) return false;
  if (access.fullAccess) return true;
  if (role.full_access) return false;

  const raw = role.permissions;
  const entries: [string, unknown][] =
    raw instanceof Map ? [...raw.entries()] : raw && typeof raw === "object" ? Object.entries(raw) : [];
  for (const [module, granted] of entries) {
    if (!granted || typeof granted !== "object") continue;
    for (const action of ACTIONS) {
      if ((granted as Record<string, unknown>)[action] === true && access.permissions[module]?.[action] !== true) {
        return false;
      }
    }
  }
  return true;
}
