import "server-only";
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Model } from "mongoose";
import { connectDb } from "@/lib/db";
import { Blog } from "@/models/Blog";
import { Cart } from "@/models/Cart";
import { Coupon } from "@/models/Coupon";
import { Customer } from "@/models/Customer";
import { CustomerSession } from "@/models/CustomerSession";
import { Faq } from "@/models/Faq";
import { File as FileModel } from "@/models/File";
import { Form } from "@/models/Form";
import { dataDir, siteDataDir } from "@/lib/data-dir";
import { resolveUploadRoot } from "@/lib/files";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import { Inventory } from "@/models/Inventory";
import { ModuleDef } from "@/models/ModuleDef";
import { ModuleRecord } from "@/models/ModuleRecord";
import { Navigation } from "@/models/Navigation";
import { Order } from "@/models/Order";
import { Page } from "@/models/Page";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Revision } from "@/models/Revision";
import { Slider } from "@/models/Slider";
import { WalletEntry } from "@/models/WalletEntry";
import { Wishlist } from "@/models/Wishlist";
import { BACKUP_SECTIONS, exportBackup, importBackup, type BackupSection, type ImportSummary } from "./backup";

/**
 * Data Management → Delete Data: chosen sections are saved as a backup first, then removed
 * (trash included). Restore brings the backup back with the normal import.
 */
export const DELETED_DIR = dataDir("deleted-data");

async function deletedDir(): Promise<string> {
  const ctx = await resolveWebsiteContext();
  return ctx ? siteDataDir(ctx.websiteId, "deleted-data") : DELETED_DIR;
}

export interface DeletedBackup {
  id: string;
  sections: BackupSection[];
  counts: Record<string, number>;
  by: string;
  at: string;
  bytes: number;
  restored_at: string | null;
  restored_by: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the models differ
const WIPES: Record<BackupSection, Array<{ model: Model<any>; filter?: Record<string, unknown>; label?: string }>> = {
  pages: [{ model: Page, label: "pages" }, { model: Revision, filter: { model_name: "Page" } }],
  blogs: [{ model: Blog, label: "blogs" }, { model: Revision, filter: { model_name: "Blog" } }],
  navigation: [{ model: Navigation, label: "menus" }],
  modules: [{ model: ModuleRecord, label: "module records" }, { model: ModuleDef, label: "modules" }],
  forms: [{ model: Form, label: "forms" }],
  sliders: [{ model: Slider, label: "sliders" }],
  faq: [{ model: Faq, label: "FAQs" }],
  media: [{ model: FileModel, label: "files" }],
  products: [{ model: Inventory }, { model: ProductVariant, label: "variants" }, { model: Product, label: "products" }],
  orders: [{ model: Order, label: "orders" }],
  customers: [{ model: CustomerSession }, { model: Cart, filter: { customer: { $ne: null } } }, { model: Customer, label: "customers" }],
  coupons: [{ model: Coupon, label: "coupons" }],
  wallet: [{ model: WalletEntry, label: "wallet lines" }],
  wishlists: [{ model: Wishlist, label: "wishlists" }],
};

const valid = (id: string) => /^[0-9a-z-]{10,60}$/.test(id);

export async function listDeletedBackups(): Promise<DeletedBackup[]> {
  const dir = await deletedDir();
  const names = await fs.readdir(dir).catch(() => [] as string[]);
  const rows: DeletedBackup[] = [];
  for (const name of names.filter((item) => item.endsWith(".json"))) {
    try {
      rows.push(JSON.parse(await fs.readFile(path.join(dir, name), "utf8")) as DeletedBackup);
    } catch {}
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

/** Saves the chosen sections as a backup, then deletes them. */
export async function deleteSections(sections: BackupSection[], by: string): Promise<DeletedBackup> {
  const chosen = BACKUP_SECTIONS.map((section) => section.key).filter((key) => sections.includes(key));
  if (!chosen.length) throw new Error("Choose at least one section to delete.");
  await connectDb();
  const modules = chosen.includes("modules") ? (await ModuleDef.find().select("_id").lean()).map((row) => String(row._id)) : [];
  const backup = await exportBackup({ sections: Object.fromEntries(chosen.map((key) => [key, "all"])), moduleRecords: modules, includeTrash: true });
  const id = `${new Date().toISOString().replace(/[:.]/g, "-").toLowerCase()}-${randomBytes(3).toString("hex")}`;
  const dir = await deletedDir();
  await fs.mkdir(dir, { recursive: true });
  // The backup is on disk before anything is deleted.
  await fs.writeFile(path.join(dir, `${id}.zip`), backup.zip);
  const counts: Record<string, number> = {};
  for (const key of chosen)
    for (const step of WIPES[key]) {
      const { deletedCount } = await step.model.deleteMany(step.filter ?? {});
      if (step.label) counts[step.label] = (counts[step.label] ?? 0) + deletedCount;
    }
  if (chosen.includes("media")) {
    const uploadDir = await resolveUploadRoot();
    const items = await fs.readdir(uploadDir).catch(() => [] as string[]);
    for (const item of items) {
      if (item === ".gitkeep") continue;
      await fs.rm(path.join(uploadDir, item), { recursive: true, force: true }).catch(() => null);
    }
  }
  if (chosen.includes("wallet")) await Customer.updateMany({}, { $set: { wallet_balance: 0 } });
  const meta: DeletedBackup = { id, sections: chosen, counts, by, at: new Date().toISOString(), bytes: backup.zip.length, restored_at: null, restored_by: "" };
  await fs.writeFile(path.join(dir, `${id}.json`), JSON.stringify(meta));
  return meta;
}

/** Brings a deleted backup back (items already here again are skipped). */
export async function restoreDeleted(id: string, by: string, uploadedBy: string): Promise<{ meta: DeletedBackup; summary: ImportSummary }> {
  if (!valid(id)) throw new Error("Backup not found.");
  const dir = await deletedDir();
  const metaFile = path.join(dir, `${id}.json`);
  const meta = JSON.parse(await fs.readFile(metaFile, "utf8").catch(() => "null")) as DeletedBackup | null;
  if (!meta) throw new Error("Backup not found.");
  const bytes = await fs.readFile(path.join(dir, `${id}.zip`)).catch(() => null);
  if (!bytes) throw new Error("The backup file is missing.");
  const summary = await importBackup(new Uint8Array(bytes), "skip", uploadedBy);
  const updated = { ...meta, restored_at: new Date().toISOString(), restored_by: by };
  await fs.writeFile(metaFile, JSON.stringify(updated));
  return { meta: updated, summary };
}

/** Removes a deleted backup for good. */
export async function forgetDeleted(id: string): Promise<void> {
  if (!valid(id)) return;
  const dir = await deletedDir();
  await fs.rm(path.join(dir, `${id}.zip`), { force: true });
  await fs.rm(path.join(dir, `${id}.json`), { force: true });
}

/** Path of a deleted backup's .zip, for downloading. */
export async function deletedZipPath(id: string): Promise<string | null> {
  if (!valid(id)) return null;
  const dir = await deletedDir();
  return path.join(dir, `${id}.zip`);
}
