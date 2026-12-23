import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import type { Model } from "mongoose";
import { menuLocation } from "@/lib/cms/menu-locations";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import { mediaUrl, resolveUploadFile, saveUpload, todayFolder, uploadRoot } from "@/lib/files";
import { cleanFormContent } from "@/lib/forms/clean";
import { cleanModuleLayout } from "@/lib/modules/clean";
import { can, type PermissionKey, type RoleAccess } from "@/lib/permissions";
import { plainText, richText } from "@/lib/security/sanitize";
import { cleanLayout } from "@/lib/builder/validate";
import { resolveActiveTheme } from "@/lib/theme/loader";
import { safeLink } from "@/lib/builder/render-utils";
import { cleanMenuTree } from "@/lib/cms/menu-clean";
import { isStore } from "@/lib/store/site";
import { Blog } from "@/models/Blog";
import { Category } from "@/models/Category";
import { Faq } from "@/models/Faq";
import { File as FileModel } from "@/models/File";
import { Form } from "@/models/Form";
import { ModuleDef } from "@/models/ModuleDef";
import { ModuleRecord } from "@/models/ModuleRecord";
import { Navigation } from "@/models/Navigation";
import { Page } from "@/models/Page";
import { Slider } from "@/models/Slider";
import { Status } from "@/models/Status";
import { Tag } from "@/models/Tag";
import {
  exportStore,
  trashedAt,
  importStore,
  STORE_DATA_KEYS,
  STORE_SECTIONS,
  storeInventory,
  type StoreSection,
} from "./backup-store";

const CONTENT_SECTIONS = [
  { key: "pages", label: "Pages", icon: "file-earmark-text", nameField: "name" },
  { key: "blogs", label: "Blogs", icon: "journal-text", nameField: "name" },
  { key: "navigation", label: "Navigation", icon: "compass", nameField: "name" },
  { key: "modules", label: "Module Builder", icon: "boxes", nameField: "name" },
  { key: "forms", label: "Form Builder", icon: "ui-checks", nameField: "name" },
  { key: "sliders", label: "Sliders", icon: "sliders", nameField: "name" },
  { key: "faq", label: "FAQ", icon: "question-circle", nameField: "title" },
  { key: "media", label: "Media Library", icon: "images", nameField: "original_name" },
] as const;

/** Every section; the store ones (`store: true`) only count when the website is a store. */
export const BACKUP_SECTIONS = [...CONTENT_SECTIONS, ...STORE_SECTIONS];

export type BackupSection = (typeof BACKUP_SECTIONS)[number]["key"];

/** The module permission that guards each backup section, on top of Data Management itself. */
export const SECTION_PERMISSION: Record<BackupSection, PermissionKey> = {
  pages: "Page",
  blogs: "Blog",
  navigation: "Navigation",
  modules: "ModuleBuilder",
  forms: "Form",
  sliders: "Slider",
  faq: "Faq",
  media: "File",
  products: "Product",
  orders: "Order",
  customers: "Customer",
  coupons: "Coupon",
  wallet: "Wallet",
  wishlists: "Customer",
};

/** Sections the admin may export ("view") or import ("create") with their own role. */
export function allowedSections(access: RoleAccess, action: "view" | "create"): Set<BackupSection> {
  return new Set(BACKUP_SECTIONS.map((section) => section.key).filter((key) => can(access, SECTION_PERMISSION[key], action)));
}
type ContentSection = (typeof CONTENT_SECTIONS)[number]["key"];

/** The sections this website offers: the store ones only on a store. */
export async function backupSections() {
  const store = await isStore();
  return BACKUP_SECTIONS.filter((section) => store || !("store" in section));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the section models differ
const MODELS: Record<ContentSection, Model<any>> = {
  pages: Page,
  blogs: Blog,
  navigation: Navigation,
  modules: ModuleDef,
  forms: Form,
  sliders: Slider,
  faq: Faq,
  media: FileModel,
};

/** What each section holds, for the Export Data card. */
export async function backupInventory() {
  await connectDb();
  const out: Record<string, Array<{ id: string; name: string; records?: number }>> = {};
  for (const section of CONTENT_SECTIONS) {
    const rows = await MODELS[section.key]
      .find({ deleted_at: null })
      .select(`${section.nameField} slug`)
      .sort({ created_at: -1 })
      .limit(2000)
      .lean();
    out[section.key] = rows.map((row) => ({
      id: String(row._id),
      name: String(row[section.nameField] ?? row.slug),
    }));
  }
  const counts = await ModuleRecord.aggregate<{ _id: unknown; n: number }>([
    { $match: { deleted_at: null } },
    { $group: { _id: "$module", n: { $sum: 1 } } },
  ]);
  for (const item of out.modules)
    item.records = counts.find((row) => String(row._id) === item.id)?.n ?? 0;
  if (await isStore()) Object.assign(out, await storeInventory());
  return out;
}

const plain = (value: unknown) => JSON.parse(JSON.stringify(value));
const ID = /\b[0-9a-f]{24}\b/g;
const MEDIA = /\/media\/(\d{4}\/\d{2}\/\d{2}\/[\w.-]+)/g;

export interface ExportRequest {
  /** Per section: "all", a list of ids, or nothing (left out). */
  sections: Partial<Record<BackupSection, "all" | string[]>>;
  /** Module ids whose records go along. */
  moduleRecords: string[];
  /** Trashed items go along too (Delete Data keeps everything it removes); restored, they stay in the trash. */
  includeTrash?: boolean;
}

/** Builds the backup .zip: data.json plus every media file the chosen items use. */
export async function exportBackup(
  request: ExportRequest,
): Promise<{ zip: Uint8Array; count: number; summary: string }> {
  await connectDb();
  const data: Record<string, unknown> = {
    meta: { app: "Standalone", format: 1, exported_at: new Date().toISOString() },
  };
  let count = 0;
  const names: string[] = [];
  for (const section of CONTENT_SECTIONS) {
    const pick = request.sections[section.key];
    if (!pick || (Array.isArray(pick) && pick.length === 0)) continue;
    const filter = {
      ...(request.includeTrash ? {} : { deleted_at: null }),
      ...(pick === "all" ? {} : { _id: { $in: pick.filter((id) => /^[0-9a-f]{24}$/.test(id)) } }),
    };
    const rows = plain(await MODELS[section.key].find(filter).lean()) as Array<
      Record<string, unknown>
    >;
    if (section.key === "pages") {
      const statuses = await Status.find({ _id: { $in: rows.map((row) => row.status) } })
        .select("slug")
        .lean();
      for (const row of rows)
        row.status_slug =
          statuses.find((status) => String(status._id) === row.status)?.slug ?? "draft";
    }
    if (section.key === "blogs") {
      const [categories, tags] = await Promise.all([
        Category.find({ _id: { $in: rows.flatMap((row) => row.categories as string[]) } })
          .select("name slug")
          .lean(),
        Tag.find({ _id: { $in: rows.flatMap((row) => row.tags as string[]) } })
          .select("name slug")
          .lean(),
      ]);
      for (const row of rows) {
        row.category_refs = categories
          .filter((item) => (row.categories as string[]).includes(String(item._id)))
          .map((item) => ({ name: item.name, slug: item.slug }));
        row.tag_refs = tags
          .filter((item) => (row.tags as string[]).includes(String(item._id)))
          .map((item) => ({ name: item.name, slug: item.slug }));
      }
    }
    if (section.key === "modules")
      for (const row of rows)
        row.records = request.moduleRecords.includes(String(row._id))
          ? plain(await ModuleRecord.find({ module: String(row._id), ...(request.includeTrash ? {} : { deleted_at: null }) }).lean())
          : [];
    data[section.key] = rows;
    count += rows.length;
    names.push(`${section.label} (${rows.length})`);
  }
  if (await isStore()) {
    const storePick: Partial<Record<StoreSection, "all" | string[]>> = {};
    for (const section of STORE_SECTIONS) storePick[section.key] = request.sections[section.key];
    const store = await exportStore(storePick, data, request.includeTrash === true);
    count += store.count;
    names.push(...store.names);
  }

  // Media: every File id or /media/ address that appears in the exported data, or picked directly.
  const text = JSON.stringify(data);
  const ids = [...new Set(text.match(ID) ?? [])];
  const paths = [...new Set([...text.matchAll(MEDIA)].map((match) => match[1]))];
  const mediaPick = request.sections.media;
  const isMediaAll = mediaPick === "all";
  const mediaIds = Array.isArray(mediaPick) ? mediaPick.filter((id) => /^[0-9a-f]{24}$/.test(id)) : [];
  const orConditions = [
    ...(ids.length ? [{ _id: { $in: ids } }] : []),
    ...(paths.length ? [{ path: { $in: paths } }] : []),
    ...(mediaIds.length ? [{ _id: { $in: mediaIds } }] : []),
  ];
  const files = await FileModel.find(
    isMediaAll ? {} : orConditions.length ? { $or: orConditions } : { _id: null },
  ).lean();
  const zip: Zippable = {};
  const fileRows: Array<Record<string, unknown>> = [];
  for (const file of files) {
    try {
      const resolved = (await resolveUploadFile(file.path)) ?? path.join(uploadRoot(), file.path);
      zip[`assets/${file.path}`] = new Uint8Array(await fs.readFile(resolved));
      fileRows.push({
        id: String(file._id),
        path: file.path,
        original_name: file.original_name,
        mime: file.mime,
        kind: file.kind,
        alt_text: file.alt_text,
      });
    } catch {
      // A file missing on disk is left out; the item keeps working without it.
    }
  }
  data.files = fileRows;
  zip["data.json"] = strToU8(JSON.stringify(data, null, 1));
  return { zip: zipSync(zip, { level: 6 }), count, summary: names.join(", ") || "Nothing" };
}

export interface ImportSummary {
  created: number;
  skipped: number;
  failed: number;
  files: number;
  bySection: Record<string, { created: number; skipped: number; failed: number }>;
  errors: string[];
}

/**
 * Brings a backup .zip into this site. Media is stored again, and every id and media address in
 * the data is pointed at the new copies. Items whose slug is taken are skipped, or copied
 * with a new slug when `duplicates` is "copy". Pages never take over the homepage.
 * Store data follows lib/data-sync/backup-store.ts (orders by number, customers by email).
 */
const MAX_UNPACKED = 500 * 1024 * 1024;

const rowsOf = (value: unknown): Array<Record<string, unknown>> =>
  Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === "object") : [];

/** Schema markup must be JSON; anything else is dropped. */
function jsonLd(value: unknown): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  try {
    JSON.parse(text);
    return text.slice(0, 20000);
  } catch {
    return "";
  }
}
class BackupTooLarge extends Error {}

export async function importBackup(
  bytes: Uint8Array,
  duplicates: "skip" | "copy",
  uploadedBy: string,
  allowed?: Set<BackupSection>,
): Promise<ImportSummary> {
  let entries: Record<string, Uint8Array>;
  // A small zip can unpack to gigabytes; stop before memory runs out.
  let unpacked = 0;
  try {
    entries = unzipSync(bytes, {
      filter: (file) => {
        unpacked += file.originalSize;
        if (unpacked > MAX_UNPACKED) throw new BackupTooLarge();
        return true;
      },
    });
  } catch (error) {
    if (error instanceof BackupTooLarge) throw new Error("This backup is too large once unpacked (over 500 MB).");
    throw new Error("This is not a valid .zip file.");
  }
  if (!entries["data.json"]) throw new Error("Invalid backup: data.json missing");
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(strFromU8(entries["data.json"]));
  } catch {
    throw new Error("Invalid backup: data.json cannot be read");
  }
  if ((data.meta as { app?: string } | undefined)?.app !== "Standalone")
    throw new Error("This backup was not made by Standalone (Data Management → Export Data).");
  if (allowed) {
    const refused = BACKUP_SECTIONS.filter(
      (section) => Array.isArray(data[section.key]) && (data[section.key] as unknown[]).length > 0 && !allowed.has(section.key),
    );
    if (refused.length)
      throw new Error(`You do not have permission to import: ${refused.map((section) => section.label).join(", ")}.`);
  }
  await connectDb();
  const summary: ImportSummary = {
    created: 0,
    skipped: 0,
    failed: 0,
    files: 0,
    bySection: {},
    errors: [],
  };
  const tally = (section: string, kind: "created" | "skipped" | "failed") => {
    summary[kind]++;
    (summary.bySection[section] ??= { created: 0, skipped: 0, failed: 0 })[kind]++;
  };
  const idMap = new Map<string, string>();
  const urlMap = new Map<string, string>();

  const folder = todayFolder();
  for (const file of (Array.isArray(data.files) ? data.files : []) as Array<
    Record<string, string>
  >) {
    const content = entries[`assets/${file.path}`];
    if (!content) continue;
    try {
      const saved = await saveUpload(
        new File([new Uint8Array(content)], file.original_name || path.basename(file.path), {
          type: file.mime,
        }),
        folder,
        uploadedBy,
      );
      idMap.set(file.id, saved.id);
      urlMap.set(mediaUrl(file.path), saved.url);
      if (file.alt_text)
        await FileModel.updateOne({ _id: saved.id }, { $set: { alt_text: file.alt_text } });
      summary.files++;
    } catch (error) {
      summary.errors.push(`File ${file.original_name}: ${(error as Error).message}`);
    }
  }

  /** The item with old ids and media addresses swapped for the new ones, without its own id and dates. */
  const remap = (row: Record<string, unknown>) => {
    const rest = { ...row };
    for (const key of ["_id", "__v", "created_at", "updated_at"]) delete rest[key];
    let text = JSON.stringify(rest);
    for (const [from, to] of urlMap) text = text.split(from).join(to);
    text = text.replace(ID, (id) => idMap.get(id) ?? id);
    return JSON.parse(text) as Record<string, unknown>;
  };
  const place = async (
    section: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the section models differ
    model: Model<any>,
    row: Record<string, unknown>,
    build: (doc: Record<string, unknown>) => Promise<Record<string, unknown>>,
    slugPath = false,
    /** Another field that also marks an item as already here (menus are one per location name). */
    alsoMatch?: string,
  ) => {
    const label = String(row.name ?? row.title ?? row.slug ?? "item");
    try {
      const doc = remap(row);
      const wanted = toSlug(String(doc.slug ?? ""), slugPath) || toSlug(label) || section;
      const taken = await model
        .findOne(
          alsoMatch && doc[alsoMatch]
            ? { $or: [{ slug: wanted }, { [alsoMatch]: doc[alsoMatch] }] }
            : { slug: wanted },
        )
        .select("_id")
        .lean();
      if (taken && duplicates === "skip") {
        idMap.set(String(row._id), String((taken as { _id: unknown })._id));
        tally(section, "skipped");
        return null;
      }
      const saved = await new model({
        ...(await build(doc)),
        slug: taken ? await uniqueSlug(model, wanted) : wanted,
        deleted_at: trashedAt(row.deleted_at),
      }).save();
      idMap.set(String(row._id), String(saved._id));
      tally(section, "created");
      return saved;
    } catch (error) {
      tally(section, "failed");
      summary.errors.push(`${section} "${label}": ${(error as Error).message}`);
      return null;
    }
  };
  const list = (key: string) =>
    Array.isArray(data[key]) ? (data[key] as Array<Record<string, unknown>>) : [];

  const statuses = await Status.find({ group: "content" }).lean();
  const statusId = (slug: unknown) =>
    statuses.find((row) => row.slug === slug)?._id ??
    statuses.find((row) => row.slug === "draft")?._id;
  const activeTheme = await resolveActiveTheme();
  for (const row of list("pages"))
    await place(
      "pages",
      Page,
      row,
      async (doc) => ({
        ...doc,
        // The same cleaning as a normal save: a backup file can be edited by hand.
        content: richText(String(doc.content ?? "")),
        layout: cleanLayout(doc.layout, activeTheme),
        draft_layout: Array.isArray(doc.draft_layout) ? cleanLayout(doc.draft_layout, activeTheme) : null,
        schema_markup: jsonLd(doc.schema_markup),
        status: statusId(doc.status_slug),
        is_homepage: false,
        custom_fields: doc.custom_fields ?? {},
      }),
      true,
    );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Category or Tag
  const term = async (model: Model<any>, ref: { name: string; slug: string }) => {
    const found = await model.findOne({ slug: ref.slug }).select("_id").lean<{ _id: unknown }>();
    if (found) return found._id;
    return (await new model({ name: ref.name, slug: ref.slug, type: "blog" }).save())._id;
  };
  for (const row of list("blogs"))
    await place("blogs", Blog, row, async (doc) => ({
      ...doc,
      content: richText(String(doc.content ?? "")),
      categories: await Promise.all(
        ((doc.category_refs ?? []) as Array<{ name: string; slug: string }>).map((ref) =>
          term(Category, ref),
        ),
      ),
      tags: await Promise.all(
        ((doc.tag_refs ?? []) as Array<{ name: string; slug: string }>).map((ref) =>
          term(Tag, ref),
        ),
      ),
    }));
  for (const row of list("faq"))
    await place("faq", Faq, row, async (doc) => ({
      ...doc,
      title: plainText(String(doc.title ?? "")),
      question_answers: rowsOf(doc.question_answers).map((item) => ({
        ques: plainText(String(item.ques ?? "")),
        ans: richText(String(item.ans ?? "")),
      })),
    }));
  for (const row of list("sliders"))
    await place("sliders", Slider, row, async (doc) => ({
      ...doc,
      name: plainText(String(doc.name ?? "")),
      content: rowsOf(doc.content).map((slide) => ({
        ...slide,
        heading: plainText(String(slide.heading ?? "")),
        description: plainText(String(slide.description ?? "")),
        link: safeLink(slide.link),
        alt_text: plainText(String(slide.alt_text ?? "")),
      })),
    }));
  for (const row of list("forms"))
    await place("forms", Form, row, async (doc) => {
      const { rows, error } = cleanFormContent(doc.content);
      if (error) throw new Error(error);
      return { ...doc, content: rows };
    });
  for (const row of list("modules")) {
    const saved = await place("modules", ModuleDef, { ...row, records: undefined }, async (doc) => {
      const { columns, fields, problems } = cleanModuleLayout(doc.layout);
      if (problems.length) throw new Error(problems[0]);
      return { ...doc, layout: columns, fields, api_key_hash: "", api_key_hint: "" };
    });
    if (!saved) continue;
    for (const record of (Array.isArray(row.records) ? row.records : []) as Array<
      Record<string, unknown>
    >) {
      try {
        const doc = remap(record);
        await new ModuleRecord({
          module: saved._id,
          slug: String(doc.slug ?? ""),
          status: doc.status === "inactive" ? "inactive" : "active",
          data: doc.data ?? {},
          deleted_at: trashedAt(doc.deleted_at),
        }).save();
        tally("module records", "created");
      } catch (error) {
        tally("module records", "failed");
        summary.errors.push(`Record of "${String(row.name)}": ${(error as Error).message}`);
      }
    }
  }
  // Menus last: links to pages imported above now point at the new pages.
  for (const row of list("navigation"))
    await place(
      "navigation",
      Navigation,
      row,
      async (doc) => {
        const tree = cleanMenuTree(doc.value ?? []);
        if (typeof tree === "string") throw new Error(tree);
        return { ...doc, value: tree, view: doc.view || menuLocation(String(doc.name ?? ""))?.type || "header" };
      },
      false,
      "name",
    );

  // Store data: products, customers, orders, coupons, wallets and wishlists.
  if (STORE_DATA_KEYS.some((key) => list(key).length > 0)) {
    if (await isStore())
      await importStore({ data, duplicates, idMap, remap, tally, errors: summary.errors });
    else
      summary.errors.push("Store data in this backup was left out: this website is not a store.");
  }
  return summary;
}
