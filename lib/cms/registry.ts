import "server-only";
import type { Model } from "mongoose";
import type { PermissionKey } from "@/lib/permissions";
import { Blog } from "@/models/Blog";
import { CustomField } from "@/models/CustomField";
import { DataSyncLog } from "@/models/DataSyncLog";
import { Campaign } from "@/models/Campaign";
import { CampaignRun } from "@/models/CampaignRun";
import { Faq } from "@/models/Faq";
import { Inquiry } from "@/models/Inquiry";
import { Form } from "@/models/Form";
import { FormSubmission } from "@/models/FormSubmission";
import { Cart } from "@/models/Cart";
import { Coupon } from "@/models/Coupon";
import { Customer } from "@/models/Customer";
import { CustomerSession } from "@/models/CustomerSession";
import { Inventory } from "@/models/Inventory";
import { Order } from "@/models/Order";
import { Wishlist } from "@/models/Wishlist";
import { ActivityLog } from "@/models/ActivityLog";
import { LoginLog } from "@/models/LoginLog";
import { RequestLog } from "@/models/RequestLog";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Warehouse } from "@/models/Warehouse";
import { MailLog } from "@/models/MailLog";
import { MailTemplate } from "@/models/MailTemplate";
import { ModuleDef } from "@/models/ModuleDef";
import { ModuleRecord } from "@/models/ModuleRecord";
import { Revision } from "@/models/Revision";
import { getModuleBySlug } from "@/lib/modules/load";
import { Navigation } from "@/models/Navigation";
import { Page } from "@/models/Page";
import { Slider } from "@/models/Slider";
import { MobileAppPage } from "@/models/MobileAppPage";
import { SupportTicket } from "@/models/SupportTicket";

export interface RecordModule {
  key: string;
  module: PermissionKey;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- shared actions work with every model
  model: Model<any>;
  /** Used in messages: "N Page(s) moved to trash". */
  label: string;
  /** Field that holds the record's display name. */
  nameField: string;
  basePath: string;
  /** Records that are deleted straight away instead of going to a trash first (logs). */
  noTrash?: boolean;
  /** Extra filter every action adds, so it only touches this module's records. */
  scope?: Record<string, unknown>;
  /** Clean-up before records are deleted for good; a returned message refuses the delete. */
  beforeDelete?: (ids: string[]) => Promise<void | string>;
  /** Other admin paths to refresh after a change (the sidebar, for modules). */
  revalidate?: string;
}

/** Modules whose records can be trashed, restored and deleted through the shared actions. */
const MODULES: RecordModule[] = [
  {
    key: "pages",
    module: "Page",
    model: Page,
    label: "Page",
    nameField: "name",
    basePath: "/admin/pages",
  },
  {
    key: "blogs",
    module: "Blog",
    model: Blog,
    label: "Blog",
    nameField: "name",
    basePath: "/admin/blogs",
  },
  {
    key: "navigation",
    module: "Navigation",
    model: Navigation,
    label: "Navigation",
    nameField: "name",
    basePath: "/admin/navigation",
  },
  {
    key: "faq",
    module: "Faq",
    model: Faq,
    label: "FAQ",
    nameField: "title",
    basePath: "/admin/faq",
  },
  {
    key: "sliders",
    module: "Slider",
    model: Slider,
    label: "Slider",
    nameField: "name",
    basePath: "/admin/sliders",
  },
  {
    key: "mobile-app",
    module: "MobileApp",
    model: MobileAppPage,
    label: "Screen",
    nameField: "name",
    basePath: "/admin/mobile-app",
  },
  {
    key: "inquiry",
    module: "Inquiry",
    model: Inquiry,
    label: "Inquiry",
    nameField: "name",
    basePath: "/admin/inquiry",
  },
  {
    key: "mail-templates",
    module: "MailTemplate",
    model: MailTemplate,
    label: "Mail Template",
    nameField: "title",
    basePath: "/admin/mail-templates",
  },
  {
    key: "forms",
    module: "Form",
    model: Form,
    label: "Form",
    nameField: "name",
    basePath: "/admin/forms",
  },
  {
    key: "form-submissions",
    module: "FormSubmission",
    model: FormSubmission,
    label: "Submission",
    nameField: "email",
    basePath: "/admin/forms",
    noTrash: true,
  },
  {
    key: "custom-fields",
    module: "CustomField",
    model: CustomField,
    label: "Custom Field",
    nameField: "name",
    basePath: "/admin/custom-fields",
  },
  {
    key: "modules",
    module: "ModuleBuilder",
    model: ModuleDef,
    label: "Module",
    nameField: "name",
    basePath: "/admin/modules",
    revalidate: "/admin",
    // A module deleted for good takes its records and their revisions with it.
    beforeDelete: async (ids) => {
      const records = await ModuleRecord.find({ module: { $in: ids } }).select("_id").lean();
      await Revision.deleteMany({ document: { $in: records.map((record) => record._id) } });
      await ModuleRecord.deleteMany({ module: { $in: ids } });
    },
  },
  {
    key: "data-sync-logs",
    module: "DataTools",
    model: DataSyncLog,
    label: "Log",
    nameField: "model_name",
    basePath: "/admin/logs/import-export",
    noTrash: true,
  },
  {
    key: "marketing",
    module: "Marketing",
    model: Campaign,
    label: "Campaign",
    nameField: "name",
    basePath: "/admin/marketing",
    beforeDelete: async (ids) => {
      await CampaignRun.deleteMany({ campaign: { $in: ids } });
    },
  },
  {
    key: "products",
    module: "Product",
    model: Product,
    label: "Product",
    nameField: "name",
    basePath: "/admin/products",
    // Deleting a product for good takes its variants and warehouse stock with it.
    beforeDelete: async (ids) => {
      await Inventory.deleteMany({ product: { $in: ids } });
      await ProductVariant.deleteMany({ product: { $in: ids } });
    },
  },
  {
    key: "warehouses",
    module: "Warehouse",
    model: Warehouse,
    label: "Warehouse",
    nameField: "name",
    basePath: "/admin/warehouses",
    // A warehouse can only be deleted for good once it holds no stock; its empty rows go with it.
    beforeDelete: async (ids) => {
      if (await Inventory.exists({ warehouse: { $in: ids }, quantity: { $gt: 0 } })) return "This warehouse still holds stock. Move it with a stock transfer first.";
      await Inventory.deleteMany({ warehouse: { $in: ids } });
    },
  },
  {
    key: "customers",
    module: "Customer",
    model: Customer,
    label: "Customer",
    nameField: "name",
    basePath: "/admin/customers",
    // Their orders stay (they are the store's records); sessions, cart and wishlist go.
    beforeDelete: async (ids) => {
      await CustomerSession.deleteMany({ customer: { $in: ids } });
      await Cart.deleteMany({ customer: { $in: ids } });
      await Wishlist.deleteMany({ customer: { $in: ids } });
    },
  },
  {
    key: "orders",
    module: "Order",
    model: Order,
    label: "Order",
    nameField: "number",
    basePath: "/admin/orders",
    // Stock still held by an order goes back when it is deleted for good.
    beforeDelete: async (ids) => {
      const { releaseOrderStock } = await import("@/lib/store/orders");
      for (const id of ids) await releaseOrderStock(id, "Order deleted", "Admin");
    },
  },
  {
    key: "coupons",
    module: "Coupon",
    model: Coupon,
    label: "Coupon",
    nameField: "code",
    basePath: "/admin/coupons",
  },
  {
    key: "login-logs",
    module: "LoginLog",
    model: LoginLog,
    label: "Login Log",
    nameField: "email",
    basePath: "/admin/logs/login",
    noTrash: true,
  },
  {
    key: "activity-logs",
    module: "ActivityLog",
    model: ActivityLog,
    label: "Activity Log",
    nameField: "summary",
    basePath: "/admin/activity",
    noTrash: true,
  },
  {
    key: "traffic-logs",
    module: "RequestLog",
    model: RequestLog,
    label: "Traffic Log",
    nameField: "url",
    basePath: "/admin/logs/traffic",
    noTrash: true,
  },
  {
    key: "mail-logs",
    module: "MailLog",
    model: MailLog,
    label: "Mail Log",
    nameField: "to",
    basePath: "/admin/logs/mail",
    noTrash: true,
  },
  {
    key: "support-tickets",
    module: "SupportTicket",
    model: SupportTicket,
    label: "Support Ticket",
    nameField: "subject",
    basePath: "/admin/support-tickets",
  },
];

export function getRecordModule(key: string): RecordModule | undefined {
  return MODULES.find((entry) => entry.key === key);
}

/** A registered module, or the records of a Module Builder module ("module:<slug>"). */
export async function resolveRecordModule(key: string): Promise<RecordModule | undefined> {
  if (!key.startsWith("module:")) return getRecordModule(key);
  const def = await getModuleBySlug(key.slice(7));
  if (!def) return undefined;
  return {
    key,
    module: def.permission,
    model: ModuleRecord,
    label: "Record",
    nameField: "slug",
    basePath: def.basePath,
    noTrash: !def.softDelete,
    scope: { module: def.id },
    beforeDelete: async (ids) => {
      await Revision.deleteMany({ model_name: `Module:${def.id}`, document: { $in: ids } });
    },
  };
}

/** The module whose records an activity log entry points at (logs and submissions left out). */
export function recordModuleFor(module: string): RecordModule | undefined {
  return MODULES.find((entry) => entry.module === module && !entry.noTrash && entry.key !== "form-submissions");
}
