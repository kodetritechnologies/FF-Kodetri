import "server-only";
import { logActivity } from "@/lib/activity";
import { finishSyncLog } from "@/lib/data-sync/log";
import { connectDb } from "@/lib/db";
import { getSite, getSiteUrl } from "@/lib/site";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { File as FileModel } from "@/models/File";
import { Inventory } from "@/models/Inventory";
import { Product, PRODUCT_STATUSES, type ProductStatus } from "@/models/Product";
import { ProductImport, ProductImportChunk } from "@/models/ProductImport";
import { ProductVariant } from "@/models/ProductVariant";
import { Warehouse } from "@/models/Warehouse";
import { ImportFileError, parseCsv, parseXlsx, type SheetRows } from "./import-file";
import { IMPORT_COLUMNS, MAX_IMPORT_ROWS, STOCK_COLUMN, type ColumnKey, type ImportMode, type MatchBy } from "./product-import-columns";
import { saveProduct, type ProductInput, type VariantInput } from "./products";
import { applyShopifyExtra, prepareShopifyGroup, type ShopifyExtra } from "./shopify-import";
import { defaultWarehouse, setStock, StockError } from "./stock";

export { ImportFileError };

/** Products per chunk: one background job works through one chunk. */
export const CHUNK_SIZE = 100;
const MAX_PROBLEMS = 5000;

export interface ImportRow {
  /** The spreadsheet row number (the header is row 1). */
  line: number;
  cells: Partial<Record<ColumnKey, string>>;
  /** Warehouse id → quantity text, from "Stock: <warehouse>" columns. */
  stock?: Record<string, string>;
}
/** The rows of one product (a variable product has a row per variant). */
export interface ImportGroup {
  line: number;
  rows: ImportRow[];
  /** Problems found across the whole file (a SKU on two products). */
  fileErrors?: string[];
  /** A product from a Shopify export: what the columns cannot carry. */
  shopify?: ShopifyExtra;
}
export interface WarehouseColumn {
  key: string;
  id: string;
  name: string;
}
export interface ImportFile {
  source: string;
  columns: ColumnKey[];
  warehouses: WarehouseColumn[];
  groups: ImportGroup[];
  rowCount: number;
  /** About the file as a whole: columns that are not used, unknown warehouses. */
  notices: string[];
}
export interface ImportOptions {
  mode: ImportMode;
  matchBy: MatchBy;
  columns: ColumnKey[];
  warehouses: WarehouseColumn[];
  /** Shopify files: missing categories and brands are made, images downloaded. */
  createMissing?: boolean;
  downloadImages?: boolean;
}
export interface Problem {
  level: "error" | "warning" | "note";
  message: string;
}
export interface Plan {
  line: number;
  name: string;
  action: "create" | "update" | "skip";
  /** A skip because of errors (counted as failed), not because of the mode. */
  failed: boolean;
  problems: Problem[];
  input?: ProductInput;
  /** After saving: stock to set, by the variant's position. */
  stock?: Array<{ position: number; set?: Record<string, number>; total?: number }>;
}

const normalize = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, "");
const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);
const lower = (value: string) => value.trim().toLowerCase();
/** The export puts ' before a value that starts with = + - @ so Excel does not run it. */
const clean = (value: string | undefined) => {
  const text = String(value ?? "").trim();
  return /^'[=+\-@\t\r]/.test(text) ? text.slice(1) : text;
};

/** Reads an uploaded .csv or .xlsx file into products (groups of rows). */
export async function readImportFile(fileName: string, bytes: Uint8Array): Promise<ImportFile> {
  const excel = /\.xlsx$/i.test(fileName);
  if (!excel && !/\.csv$/i.test(fileName)) throw new ImportFileError("Choose a .csv or .xlsx file.");
  let sheet: SheetRows;
  if (excel) sheet = parseXlsx(bytes);
  else {
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      // Not UTF-8: most likely a CSV saved by Excel in Windows-1252.
      text = new TextDecoder("windows-1252").decode(bytes);
    }
    sheet = parseCsv(text);
  }
  const headerIndex = sheet.findIndex((cells) => cells.some((cell) => cell.trim() !== ""));
  if (headerIndex === -1) throw new ImportFileError("The file is empty.");
  const header = sheet[headerIndex].map((cell) => cell.replace(/^﻿/, "").trim());

  await connectDb();
  const warehouseRows = await Warehouse.find({ deleted_at: null }).select("name").lean();
  const notices: string[] = [];
  const keys: Array<{ index: number; key: ColumnKey } | { index: number; warehouse: string }> = [];
  const columns = new Set<ColumnKey>();
  const warehouses: WarehouseColumn[] = [];
  header.forEach((title, index) => {
    if (!title) return;
    const stock = STOCK_COLUMN.exec(title);
    if (stock) {
      const found = warehouseRows.find((row) => lower(row.name) === lower(stock[1]));
      if (!found) return notices.push(`Column "${title}": there is no warehouse named "${stock[1]}", so it is not used.`);
      if (warehouses.some((item) => item.id === String(found._id))) return notices.push(`Column "${title}" appears twice; only the first is used.`);
      warehouses.push({ key: title, id: String(found._id), name: found.name });
      keys.push({ index, warehouse: String(found._id) });
      return;
    }
    const name = normalize(title);
    const column = IMPORT_COLUMNS.find((item) => normalize(item.header) === name || (item.aliases as readonly string[]).includes(name));
    if (!column) return notices.push(`Column "${title}" is not used.`);
    if (columns.has(column.key)) return notices.push(`Column "${title}" appears twice; only the first is used.`);
    columns.add(column.key);
    keys.push({ index, key: column.key });
  });
  if (!columns.has("name") && !columns.has("sku") && !columns.has("slug") && !columns.has("id"))
    throw new ImportFileError("The first row must hold the column names, with at least Title, SKU, Slug or ID (download the Sample CSV to see them).");

  const rows: ImportRow[] = [];
  for (let i = headerIndex + 1; i < sheet.length; i++) {
    const cells = sheet[i];
    if (!cells.some((cell) => cell.trim() !== "")) continue;
    const row: ImportRow = { line: i + 1, cells: {} };
    for (const item of keys) {
      const value = clean(cells[item.index]);
      if ("key" in item) {
        if (value !== "") row.cells[item.key] = value;
      } else if (value !== "") (row.stock ??= {})[item.warehouse] = value;
    }
    rows.push(row);
  }
  if (!rows.length) throw new ImportFileError("The file has column names but no rows.");
  if (rows.length > MAX_IMPORT_ROWS) throw new ImportFileError(`The file has ${rows.length.toLocaleString("en-US")} rows; at most ${MAX_IMPORT_ROWS.toLocaleString("en-US")} can be imported at once. Split it into smaller files.`);

  // Rows of one product share its No. (as in the export), else its ID, slug or title.
  const groups = new Map<string, ImportGroup>();
  for (const row of rows) {
    const c = row.cells;
    const key = c.no ? `no:${c.no}` : c.id ? `id:${lower(c.id)}` : c.slug ? `slug:${lower(c.slug)}` : c.name ? `name:${lower(c.name)}` : c.sku ? `sku:${lower(c.sku)}` : `line:${row.line}`;
    const group = groups.get(key);
    if (group) group.rows.push(row);
    else groups.set(key, { line: row.line, rows: [row] });
  }
  const list = [...groups.values()];
  markDuplicateSkus(list);
  return { source: excel ? "Excel (.xlsx)" : "CSV", columns: [...columns], warehouses, groups: list, rowCount: rows.length, notices };
}

/** A SKU may be used once in a file: later rows that repeat it get an error. */
export function markDuplicateSkus(groups: ImportGroup[]): void {
  const skuHolder = new Map<string, number>();
  for (const group of groups)
    for (const row of group.rows) {
      const sku = lower(row.cells.sku ?? "");
      if (!sku) continue;
      const holder = skuHolder.get(sku);
      if (holder === undefined) skuHolder.set(sku, group.line);
      else (group.fileErrors ??= []).push(holder === group.line ? `SKU "${row.cells.sku}" is on two rows of this product.` : `SKU "${row.cells.sku}" is also used on row ${holder}.`);
    }
}

/* ── Planning: what each product will do, checked against the database (no changes) ── */

interface LeanProduct {
  _id: unknown;
  name: string;
  slug: string;
  type: string;
  short_description: string;
  description: string;
  status: string;
  published_at: Date | null;
  categories: unknown[];
  tags: unknown[];
  brand: unknown;
  featured_image: unknown;
  gallery: unknown[];
  attributes: Array<{ name?: string | null; values?: string[] }>;
  taxable: boolean;
  tax_rate: number | null;
  featured: boolean;
  hot: boolean;
  trending: boolean;
  recommended: boolean;
  related_products: unknown[];
  requires_shipping: boolean;
  is_digital: boolean;
  digital_file: unknown;
  download_limit: number | null;
  download_days: number | null;
  meta_title: string;
  meta_keywords: string;
  meta_description: string;
  focus_keyword: string;
  robots_meta: string;
  canonical_url: string;
  schema_markup: string;
  deleted_at: Date | null;
}
interface LeanVariant {
  _id: unknown;
  product: unknown;
  name: string;
  options: Record<string, string> | null;
  sku: string;
  barcode: string;
  price: number;
  sale_price: number | null;
  track_stock: boolean;
  stock: number;
  weight: number | null;
  length: number | null;
  width: number | null;
  height: number | null;
  image: unknown;
  position: number;
}
interface Context {
  timeZone: string;
  products: Map<string, LeanProduct>;
  bySlug: Map<string, LeanProduct>;
  bySku: Map<string, LeanVariant>;
  variantsOf: Map<string, LeanVariant[]>;
  categories: Map<string, string>;
  brands: Map<string, string>;
  /** Media path → file id. */
  files: Map<string, string>;
}

const mediaPath = (url: string) => {
  const match = /\/media\/(.+?)(?:[?#].*)?$/.exec(url.trim());
  if (!match) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
};

type Lookups = Pick<Context, "categories" | "brands">;

const named = (rows: Array<{ _id: unknown; name?: string | null; slug?: string | null }>) => {
  const map = new Map<string, string>();
  for (const row of rows) {
    if (row.slug && !map.has(lower(row.slug))) map.set(lower(row.slug), String(row._id));
    if (row.name && !map.has(lower(row.name))) map.set(lower(row.name), String(row._id));
  }
  return map;
};

/** Categories and brands by lower-case name and slug. */
async function loadLookups(): Promise<Lookups> {
  const [categories, brands] = await Promise.all([Category.find({ type: "product" }).select("name slug").lean(), Brand.find().select("name slug").lean()]);
  return { categories: named(categories as never), brands: named(brands as never) };
}

async function loadContext(groups: ImportGroup[], timeZone: string, lookups?: Lookups): Promise<Context> {
  await connectDb();
  const all = groups.flatMap((group) => group.rows);
  const ids = [...new Set(all.map((row) => row.cells.id ?? "").filter(isId))];
  const slugs = [...new Set(all.map((row) => lower(row.cells.slug ?? "")).filter(Boolean))];
  const skus = [...new Set(all.map((row) => (row.cells.sku ?? "").trim()).filter(Boolean))];
  const paths = [...new Set(all.map((row) => mediaPath(row.cells.image ?? "")).filter(Boolean))];
  const skuVariants = skus.length ? ((await ProductVariant.find({ sku: { $in: skus } }).lean()) as unknown as LeanVariant[]) : [];
  const productIds = [...new Set([...ids, ...skuVariants.map((variant) => String(variant.product))])];
  const or: Record<string, unknown>[] = [];
  if (productIds.length) or.push({ _id: { $in: productIds } });
  if (slugs.length) or.push({ slug: { $in: slugs } });
  const products = or.length ? ((await Product.find({ $or: or }).lean()) as unknown as LeanProduct[]) : [];
  const live = products.filter((product) => !product.deleted_at);
  const [variants, lookup, files] = await Promise.all([
    live.length ? (ProductVariant.find({ product: { $in: live.map((product) => String(product._id)) } }).sort({ position: 1 }).lean() as unknown as Promise<LeanVariant[]>) : Promise.resolve([] as LeanVariant[]),
    lookups ?? loadLookups(),
    paths.length ? FileModel.find({ path: { $in: paths } }).select("path").lean() : Promise.resolve([]),
  ]);
  const variantsOf = new Map<string, LeanVariant[]>();
  for (const variant of variants) {
    const key = String(variant.product);
    variantsOf.set(key, [...(variantsOf.get(key) ?? []), variant]);
  }
  return {
    timeZone,
    products: new Map(products.map((product) => [String(product._id), product])),
    bySlug: new Map(live.map((product) => [product.slug, product])),
    bySku: new Map(skuVariants.map((variant) => [lower(variant.sku), variant])),
    variantsOf,
    ...lookup,
    files: new Map((files as Array<{ _id: unknown; path: string }>).map((file) => [file.path, String(file._id)])),
  };
}

function localInput(date: Date | null | undefined, timeZone: string): string {
  if (!date) return "";
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
const stripHtml = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const list = (value: string) => value.split(";").map((item) => item.trim()).filter(Boolean);
/** "1,299.50" or "₹ 499" → a number; "" → null; anything else → NaN. */
const number = (value: string | undefined): number | null => {
  const text = String(value ?? "").replace(/[\s₹$€£]/g, "");
  if (text === "") return null;
  const plain = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) ? text.replace(/,/g, "") : text;
  return /^-?\d+(\.\d+)?$/.test(plain) ? Number(plain) : NaN;
};
const STATUS_NAMES: Record<string, ProductStatus> = { draft: "draft", published: "published", publish: "published", comingsoon: "coming_soon", archived: "archived" };
const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));

function variantInput(variant: LeanVariant): VariantInput {
  return {
    id: String(variant._id),
    name: variant.name,
    options: { ...(variant.options ?? {}) },
    sku: variant.sku ?? "",
    barcode: variant.barcode ?? "",
    price: variant.price,
    sale_price: variant.sale_price ?? "",
    track: variant.track_stock,
    quantity: "",
    weight: text(variant.weight),
    length: text(variant.length),
    width: text(variant.width),
    height: text(variant.height),
    image: variant.image ? String(variant.image) : "",
  };
}

/** Works out what one product of the file will do, and the form values to save. */
function planGroup(group: ImportGroup, options: ImportOptions, ctx: Context): Plan {
  const has = (key: ColumnKey) => options.columns.includes(key);
  const first = (key: ColumnKey) => group.rows.map((row) => row.cells[key] ?? "").find((value) => value !== "") ?? "";
  const problems: Problem[] = [];
  const error = (message: string) => problems.push({ level: "error", message });
  const warn = (message: string) => problems.push({ level: "warning", message });
  const label = first("name") || first("slug") || first("sku") || "(no title)";
  const result = (action: Plan["action"], extra: Partial<Plan> = {}): Plan => ({ line: group.line, name: label, action, failed: false, problems, ...extra });
  const fail = () => result("skip", { failed: true });

  for (const message of group.fileErrors ?? []) error(message);

  // Matching an existing product.
  let existing: LeanProduct | null = null;
  let matchedBy = "";
  const idValue = first("id");
  if (idValue && (options.matchBy === "auto" || options.matchBy === "id")) {
    const found = isId(idValue) ? ctx.products.get(idValue) : undefined;
    if (found?.deleted_at) {
      error(`The product with ID ${idValue} is in the trash. Restore it first.`);
      return fail();
    }
    if (found) [existing, matchedBy] = [found, "ID"];
    else if (options.matchBy === "id") warn(`No product has the ID "${idValue}".`);
  }
  const skuHolders = new Map<string, LeanProduct | null>();
  for (const row of group.rows) {
    const variant = row.cells.sku ? ctx.bySku.get(lower(row.cells.sku)) : undefined;
    if (variant) skuHolders.set(row.cells.sku!, ctx.products.get(String(variant.product)) ?? null);
  }
  if (!existing && (options.matchBy === "auto" || options.matchBy === "sku")) {
    const holders = [...new Set([...skuHolders.values()].filter((product): product is LeanProduct => !!product && !product.deleted_at))];
    if (holders.length > 1) {
      error(`The SKUs of this product belong to different products (${holders.map((product) => product.name).join(", ")}).`);
      return fail();
    }
    if (holders.length === 1) [existing, matchedBy] = [holders[0], "SKU"];
  }
  if (!existing && (options.matchBy === "auto" || options.matchBy === "slug") && first("slug")) {
    const found = ctx.bySlug.get(lower(first("slug")));
    if (found) [existing, matchedBy] = [found, "Slug"];
  }

  if (existing && options.mode === "create_only") {
    problems.push({ level: "note", message: `Already exists (matched by ${matchedBy}); left unchanged in Create only mode.` });
    return result("skip", { name: existing.name });
  }
  if (!existing && options.mode === "update_only") {
    problems.push({ level: "note", message: "No existing product matches this row; nothing is created in Update only mode." });
    return result("skip");
  }
  for (const [sku, holder] of skuHolders) {
    if (existing && holder && String(holder._id) === String(existing._id)) continue;
    error(holder?.deleted_at || !holder ? `SKU "${sku}" belongs to a product in the trash.` : `SKU "${sku}" is used by another product ("${holder.name}").`);
  }

  // Product fields.
  const name = first("name") || existing?.name || "";
  if (!name) error("Title is required for a new product.");
  const slug = first("slug") || existing?.slug || "";
  const slugHolder = first("slug") ? ctx.bySlug.get(lower(first("slug"))) : undefined;
  if (slugHolder && (!existing || String(slugHolder._id) !== String(existing._id))) warn(`The slug "${first("slug")}" is used by another product; a unique one will be made.`);

  let shortDescription = existing?.short_description ?? "";
  const short = first("short");
  if (short && (!existing || stripHtml(existing.short_description) !== short.replace(/\s+/g, " "))) shortDescription = `<p>${escapeHtml(short)}</p>`;
  if (!stripHtml(shortDescription)) error("Short Description is required.");

  let status: string = existing?.status ?? "draft";
  if (first("status")) {
    const parsed = STATUS_NAMES[normalize(first("status"))];
    if (!parsed) error(`Status "${first("status")}" is not valid: use ${PRODUCT_STATUSES.map((value) => (value === "coming_soon" ? "Coming Soon" : value[0].toUpperCase() + value.slice(1))).join(", ")}.`);
    else status = parsed;
  }
  const publishedAt = existing ? localInput(existing.published_at, ctx.timeZone) : "";
  if (status === "coming_soon" && !publishedAt) error("Coming Soon needs a publish date: set it on the product form, or use another status.");

  let type = existing?.type ?? (group.rows.length > 1 || group.rows.some((row) => row.cells.options) ? "variable" : "simple");
  if (first("type")) {
    const value = normalize(first("type"));
    if (value === "simple" || value === "variable") type = value;
    else error(`Type "${first("type")}" is not valid: use Simple or Variable.`);
  }
  if (type === "simple" && group.rows.length > 1) error(`A Simple product has one row, but this one has ${group.rows.length}. Set Type to Variable.`);
  if (existing?.type === "variable" && type === "simple" && (ctx.variantsOf.get(String(existing._id))?.length ?? 0) > 1) warn("Changing to Simple keeps one variant; the other variants are removed.");

  let categories = (existing?.categories ?? []).map(String);
  if (has("categories")) {
    categories = [];
    for (const item of list(first("categories"))) {
      const id = ctx.categories.get(lower(item));
      if (id) categories.push(id);
      else if (options.createMissing) problems.push({ level: "note", message: `Category "${item}" will be created.` });
      else warn(`Category "${item}" does not exist; create it first (left out).`);
    }
  }
  let brand = existing?.brand ? String(existing.brand) : "";
  if (has("brand")) {
    const value = first("brand");
    if (!value) brand = "";
    else if (ctx.brands.get(lower(value))) brand = ctx.brands.get(lower(value))!;
    else if (options.createMissing) problems.push({ level: "note", message: `Brand "${value}" will be created.` });
    else warn(`Brand "${value}" does not exist; create it first (brand left unchanged).`);
  }
  const tags = has("tags") ? list(first("tags")).map((item) => `new:${item}`) : (existing?.tags ?? []).map(String);

  // Variants: rows update the variant with the same SKU, name or options; others are added.
  const current = existing ? (ctx.variantsOf.get(String(existing._id)) ?? []) : [];
  const variants: VariantInput[] = current.map(variantInput);
  const touched = new Set<VariantInput>();
  const stockFor = new Map<VariantInput, { set?: Record<string, number>; total?: number }>();
  const currentStock = new Map<VariantInput, { tracked: boolean; stock: number }>(variants.map((item, index) => [item, { tracked: current[index].track_stock, stock: current[index].stock ?? 0 }]));
  const imageFor = new Map<VariantInput, string>();
  const rowImages: string[] = [];
  const sameOptions = (a: Record<string, string>, b: Record<string, string>) => {
    const keys = Object.keys(a);
    return keys.length > 0 && keys.length === Object.keys(b).length && keys.every((key) => lower(String(b[key] ?? "")) === lower(String(a[key])));
  };

  for (const [index, row] of group.rows.entries()) {
    const c = row.cells;
    const where = group.rows.length > 1 ? ` (row ${row.line})` : "";
    const rowOptions: Record<string, string> = {};
    if (c.options) {
      for (const part of list(c.options)) {
        const at = part.indexOf(":");
        if (at <= 0 || !part.slice(at + 1).trim()) {
          error(`Options "${c.options}"${where} must look like "Color: Red; Size: M".`);
          break;
        }
        rowOptions[part.slice(0, at).trim()] = part.slice(at + 1).trim();
      }
    }
    const free = (item: VariantInput) => !touched.has(item);
    let target =
      (c.sku ? variants.find((item) => free(item) && item.id && lower(item.sku) === lower(c.sku!)) : undefined) ??
      (type === "simple" ? variants.find((item) => free(item) && item.id) : undefined) ??
      (type === "variable" && c.variant ? variants.find((item) => free(item) && item.id && lower(item.name) === lower(c.variant!)) : undefined) ??
      (type === "variable" && Object.keys(rowOptions).length ? variants.find((item) => free(item) && item.id && sameOptions(rowOptions, item.options)) : undefined) ??
      // A simple product turning variable: its one variant becomes the first row's.
      (index === 0 && existing?.type === "simple" && type === "variable" ? variants.find((item) => free(item) && item.id) : undefined);
    const isNew = !target;
    target ??= { name: "", options: {}, sku: "", barcode: "", price: "", sale_price: "", quantity: "", weight: "", length: "", width: "", height: "", image: "" };
    if (isNew) variants.push(target);
    touched.add(target);

    if (type === "variable") {
      if (Object.keys(rowOptions).length) target.options = rowOptions;
      if (c.variant) target.name = c.variant;
      else if (isNew || Object.keys(rowOptions).length) target.name = Object.values(target.options).join(" / ") || target.name;
      if (!target.name) error(`The variant${where} needs a Variant name or Options.`);
    }
    const price = number(c.price);
    if (price === null) {
      if (isNew) error(`Price is required${where}.`);
    } else if (Number.isNaN(price) || price < 0) error(`Price "${c.price}"${where} must be a number of 0 or more.`);
    else target.price = price;
    if (has("sale")) {
      const sale = number(c.sale);
      if (sale === null) target.sale_price = "";
      else if (Number.isNaN(sale) || sale < 0) error(`Sale Price "${c.sale}"${where} must be a number of 0 or more.`);
      else target.sale_price = sale;
    }
    if (target.sale_price !== "" && target.price !== "" && Number(target.sale_price) > Number(target.price)) error(`Sale Price cannot be greater than Price${where}.`);
    if (has("sku")) target.sku = (c.sku ?? "").slice(0, 64);
    if (has("barcode")) target.barcode = (c.barcode ?? "").slice(0, 64);
    if (has("weight")) {
      const weight = number(c.weight);
      if (weight !== null && (Number.isNaN(weight) || weight < 0)) error(`Weight "${c.weight}"${where} must be a number of 0 or more.`);
      else target.weight = weight === null ? "" : weight;
    }

    // Stock: "Unlimited", a total (Quantity), or per warehouse ("Stock: <warehouse>").
    const set: Record<string, number> = {};
    for (const warehouse of options.warehouses) {
      const value = row.stock?.[warehouse.id];
      if (value === undefined) continue;
      const quantity = number(value);
      if (quantity === null || Number.isNaN(quantity) || quantity < 0 || !Number.isInteger(quantity)) error(`Stock in ${warehouse.name} "${value}"${where} must be a whole number of 0 or more.`);
      else set[warehouse.id] = quantity;
    }
    let total: number | undefined;
    if (c.quantity) {
      if (/^(unlimited|∞)$/i.test(c.quantity)) target.track = false;
      else {
        const quantity = number(c.quantity);
        if (quantity === null || Number.isNaN(quantity) || quantity < 0 || !Number.isInteger(quantity)) error(`Quantity "${c.quantity}"${where} must be a whole number of 0 or more, or Unlimited.`);
        else {
          target.track = true;
          total = quantity;
        }
      }
    } else if (isNew) target.track = true;
    if (Object.keys(set).length) {
      if (target.track === false && c.quantity) warn(`Quantity is Unlimited${where}, so the warehouse stock columns are not used.`);
      else {
        target.track = true;
        stockFor.set(target, { set });
      }
    } else if (total !== undefined) {
      if (isNew) target.quantity = total;
      else if (!currentStock.get(target)?.tracked || currentStock.get(target)?.stock !== total) stockFor.set(target, { total });
    }

    if (c.image) {
      const file = ctx.files.get(mediaPath(c.image));
      if (file) {
        rowImages.push(file);
        imageFor.set(target, file);
      } else if (group.shopify && /^https?:\/\//i.test(c.image)) {
        // Downloaded when the import runs.
      } else warn(`The image${where} is not in the media library (only uploaded images can be used); left unchanged.`);
    }
  }

  let finalVariants = variants;
  if (type === "simple") finalVariants = [variants.find((item) => touched.has(item)) ?? variants[0]].filter(Boolean);
  let featured = existing?.featured_image ? String(existing.featured_image) : "";
  if (type === "simple" && rowImages[0]) featured = rowImages[0];
  if (type === "variable") {
    // A Shopify product brings its own featured image; variant images stay on their variant.
    if (!featured && rowImages[0] && !group.shopify?.images.length) featured = rowImages[0];
    for (const [item, file] of imageFor) if (file !== featured) item.image = file;
  }

  // Options must be among the product's attributes, or saving drops them.
  const attributes = (existing?.attributes ?? []).map((attribute) => ({ name: attribute.name ?? "", values: [...(attribute.values ?? [])] })).filter((attribute) => attribute.name);
  if (type === "variable")
    for (const item of finalVariants)
      for (const [key, value] of Object.entries(item.options)) {
        let attribute = attributes.find((entry) => lower(entry.name) === lower(key));
        if (!attribute) attributes.push((attribute = { name: key, values: [] }));
        if (attribute.name !== key) {
          item.options = Object.fromEntries(Object.entries(item.options).map(([k, v]) => [k === key ? attribute!.name : k, v]));
        }
        const known = attribute.values.find((entry) => lower(entry) === lower(value));
        if (known) item.options[attribute.name] = known;
        else attribute.values.push(value);
      }
  if (attributes.length > 5) error("A product can have at most 5 options (Color, Size, ...).");
  if (attributes.some((attribute) => attribute.values.length > 50)) error("An option can have at most 50 values.");
  if (finalVariants.length > 200) error("A product can have at most 200 variants.");
  const skus = finalVariants.map((item) => lower(item.sku)).filter(Boolean);
  if (new Set(skus).size !== skus.length && !group.fileErrors?.length) error("Two variants of this product have the same SKU.");

  if (problems.some((problem) => problem.level === "error")) return fail();

  const input: ProductInput = {
    id: existing ? String(existing._id) : "",
    name,
    slug,
    type,
    short_description: shortDescription,
    description: existing?.description ?? "",
    status,
    published_at: publishedAt,
    categories,
    tags,
    brand,
    featured_image: featured,
    gallery: (existing?.gallery ?? []).map(String),
    attributes: type === "variable" ? attributes : [],
    variants: finalVariants,
    taxable: existing ? existing.taxable !== false : true,
    tax_rate: existing?.tax_rate === null || existing?.tax_rate === undefined ? "" : String(existing.tax_rate),
    featured: existing?.featured ?? false,
    hot: existing?.hot ?? false,
    trending: existing?.trending ?? false,
    recommended: existing?.recommended ?? false,
    related_products: (existing?.related_products ?? []).map(String),
    requires_shipping: existing ? existing.requires_shipping !== false : true,
    is_digital: existing?.is_digital ?? false,
    digital_file: existing?.digital_file ? String(existing.digital_file) : "",
    download_limit: text(existing?.download_limit),
    download_days: text(existing?.download_days),
    meta_title: existing?.meta_title ?? "",
    meta_keywords: existing?.meta_keywords ?? "",
    meta_description: existing?.meta_description ?? "",
    advanced: { focus_keyword: existing?.focus_keyword ?? "", robots_meta: existing?.robots_meta ?? "index, follow", canonical_url: existing?.canonical_url ?? "", schema_markup: existing?.schema_markup ?? "" },
    warehouse: "",
  };
  const stock = finalVariants.flatMap((item, position) => (stockFor.has(item) ? [{ position, ...stockFor.get(item)! }] : []));
  return result(existing ? "update" : "create", { name, input, stock });
}

const siteTimeZone = async () => (await getSite())?.timezone ?? "UTC";

/** "Check file": what every product would do, without changing anything. */
export async function planImport(file: ImportFile, options: Omit<ImportOptions, "columns" | "warehouses">): Promise<Plan[]> {
  const ctx = await loadContext(file.groups, await siteTimeZone());
  return file.groups.map((group) => planGroup(group, { ...options, columns: file.columns, warehouses: file.warehouses }, ctx));
}

/* ── Running: one chunk per background job ── */

type Outcome = "created" | "updated" | "skipped" | "failed";

async function runPlan(plan: Plan, actor: string, timeZone: string): Promise<{ outcome: Outcome; problems: Problem[] }> {
  const problems = [...plan.problems];
  if (plan.action === "skip" || !plan.input) return { outcome: plan.failed ? "failed" : "skipped", problems };
  const saved = await saveProduct(plan.input, { name: actor }, timeZone);
  if (!saved.ok) return { outcome: "failed", problems: [...problems, { level: "error", message: saved.error ?? Object.values(saved.fieldErrors ?? {})[0] ?? "Could not be saved." }] };
  if (saved.warning) problems.push({ level: "warning", message: saved.warning });
  if (plan.stock?.length) {
    const variants = await ProductVariant.find({ product: saved.id }).sort({ position: 1 }).select("name track_stock stock").lean();
    for (const change of plan.stock) {
      const variant = variants[change.position];
      if (!variant?.track_stock) continue;
      try {
        if (change.set) {
          for (const [warehouse, quantity] of Object.entries(change.set)) await setStock({ variant: variant._id, warehouse, quantity, by: actor, note: "Set by product import" });
        } else if (change.total !== undefined && change.total !== variant.stock) {
          // A new total goes to (or comes from) the default warehouse.
          const warehouse = await defaultWarehouse();
          const here = (await Inventory.findOne({ variant: variant._id, warehouse: warehouse._id }).select("quantity").lean())?.quantity ?? 0;
          const wanted = here + (change.total - (variant.stock ?? 0));
          if (wanted < 0) problems.push({ level: "warning", message: `Stock of "${variant.name}" could not be lowered to ${change.total} from ${warehouse.name} alone; use "Stock: <warehouse>" columns.` });
          else await setStock({ variant: variant._id, warehouse: warehouse._id, quantity: wanted, by: actor, note: "Set by product import" });
        }
      } catch (failure) {
        if (!(failure instanceof StockError)) throw failure;
        problems.push({ level: "warning", message: `Stock of "${variant.name}": ${failure.message}` });
      }
    }
  }
  return { outcome: saved.created ? "created" : "updated", problems };
}

/**
 * Works through the next chunk of an import. Returns true when more chunks are left.
 * Progress is saved after each product, so a job that is tried again carries on where it stopped.
 */
export async function processImportChunk(importId: string): Promise<{ more: boolean; message: string }> {
  await connectDb();
  const job = await ProductImport.findById(importId).lean();
  if (!job || job.status === "done" || job.status === "failed") return { more: false, message: "Nothing left to import" };
  const chunk = await ProductImportChunk.findOne({ import_id: job._id, done: false }).sort({ index: 1 }).lean();
  if (!chunk) {
    await finishImport(importId);
    return { more: false, message: "Import finished" };
  }
  if (job.status === "queued") await ProductImport.updateOne({ _id: job._id }, { $set: { status: "running" } });
  const timeZone = await siteTimeZone();
  const groups = (chunk.groups as ImportGroup[]).slice(chunk.position);
  const shopify = job.format === "shopify";
  const options: ImportOptions = {
    mode: job.mode as ImportMode,
    matchBy: job.match_by as MatchBy,
    columns: job.columns as ColumnKey[],
    warehouses: (job.warehouses ?? []) as WarehouseColumn[],
    createMissing: shopify && job.create_missing !== false,
    downloadImages: shopify && job.download_images !== false,
  };
  let position = chunk.position;
  const lookups = await loadLookups();
  for (const group of groups) {
    // Planned one at a time, so a product changed by an earlier row is seen as it is now.
    let plan = planGroup(group, options, await loadContext([group], timeZone, lookups));
    if (group.shopify && plan.action !== "skip") {
      // Only for a product that is saved: new categories and brands, then the images.
      const prepared = await prepareShopifyGroup(group, lookups, { downloadImages: options.downloadImages!, createMissing: options.createMissing!, uploadedBy: job.actor ? String(job.actor) : null });
      plan = planGroup(group, options, await loadContext([group], timeZone, lookups));
      plan.problems.push(...prepared.problems);
      if (plan.input) applyShopifyExtra(plan.input, group.shopify, prepared.images);
    }
    let outcome: Outcome;
    let problems: Problem[];
    try {
      ({ outcome, problems } = await runPlan(plan, job.actor_name || "Admin", timeZone));
    } catch (failure) {
      outcome = "failed";
      problems = [...plan.problems, { level: "error", message: (failure as Error).message?.slice(0, 300) || "Could not be saved." }];
    }
    position++;
    const action = outcome === "created" ? "create" : outcome === "updated" ? "update" : "skip";
    const lines = problems.map((problem) => ({ line: plan.line, name: plan.name.slice(0, 200), action, level: problem.level, message: problem.message.slice(0, 500) }));
    await ProductImportChunk.updateOne({ _id: chunk._id }, { $set: { position } });
    await ProductImport.updateOne(
      { _id: job._id },
      { $inc: { processed: 1, [outcome]: 1 }, ...(lines.length ? { $push: { problems: { $each: lines, $slice: MAX_PROBLEMS } } } : {}) },
    );
  }
  await ProductImportChunk.updateOne({ _id: chunk._id }, { $set: { done: true } });
  const left = await ProductImportChunk.countDocuments({ import_id: job._id, done: false });
  if (!left) {
    await finishImport(importId);
    return { more: false, message: "Import finished" };
  }
  return { more: true, message: `Chunk ${chunk.index + 1} of ${job.chunks} done` };
}

/** Marks an import finished: the Import-Export log, the activity log, and the rows are removed. */
export async function finishImport(importId: string, fatal?: string): Promise<void> {
  const job = await ProductImport.findOneAndUpdate(
    { _id: importId, status: { $in: ["queued", "running"] } },
    { $set: { status: fatal ? "failed" : "done", finished_at: new Date(), ...(fatal ? { error: fatal.slice(0, 500) } : {}) } },
    { returnDocument: "after" },
  ).lean();
  if (!job) return;
  await ProductImportChunk.deleteMany({ import_id: job._id });
  const errors = (job.problems ?? []).filter((problem) => problem.level === "error").map((problem) => `Row ${problem.line} (${problem.name}): ${problem.message}`);
  await finishSyncLog(job.log_id || null, { total: job.total, ok: job.created + job.updated, failed: job.failed + (job.total - job.processed), skipped: job.skipped, errors }, fatal);
  const { notify } = await import("@/lib/notifications");
  await notify("bulk_product_update", {
    subject: fatal ? `Product import stopped: ${job.file_name}` : `Product import finished: ${job.file_name}`,
    text: `${job.created} created, ${job.updated} updated, ${job.skipped} skipped, ${job.failed} failed.${fatal ? `\n${fatal}` : ""}`,
    link: `${await getSiteUrl()}/admin/products/import?id=${String(job._id)}`,
  }, { inbox: { module: "Product", icon: "upload" } });
  await logActivity({
    module: "Product",
    action: "imported",
    actorId: job.actor ? String(job.actor) : null,
    actorName: job.actor_name || "Admin",
    targetId: String(job._id),
    summary: `Imported products from "${job.file_name}": ${job.created} created, ${job.updated} updated, ${job.skipped} skipped, ${job.failed} failed`,
  });
}
