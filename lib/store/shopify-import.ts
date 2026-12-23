import "server-only";
import { connectDb } from "@/lib/db";
import { currencySymbolMap, getDefaultCurrency, listCurrencies } from "@/lib/currency";
import { maxFileBytes, saveUpload, todayFolder, ALLOWED_MIME_TYPES } from "@/lib/files";
import { fetchPublic } from "@/lib/http/public-fetch";
import { plainText, richText } from "@/lib/security/sanitize";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Customer } from "@/models/Customer";
import { File as FileModel } from "@/models/File";
import { Order, type OrderStatus, type PaymentStatus } from "@/models/Order";
import { ImportFileError, parseCsv } from "./import-file";
import { MAX_IMPORT_ROWS, type ColumnKey } from "./product-import-columns";
import type { ImportFile, ImportGroup, ImportRow, Problem } from "./product-import";
import type { ProductInput } from "./products";

/**
 * Shopify → Standalone. Reads the CSV that Shopify makes under Products → Export and turns it
 * into the rows of Products → Import Products, so the same checks, chunks and report are used.
 * What the import format has no column for (description, gallery, SEO, shipping, tax) travels
 * with each product as `shopify`, and is applied when the product is saved.
 */
export interface ShopifyExtra {
  /** The product description (Body HTML), cleaned. */
  description: string;
  /** Product images in Shopify's order: the first becomes the featured image. */
  images: Array<{ url: string; alt: string }>;
  seoTitle: string;
  seoDescription: string;
  requiresShipping: boolean | null;
  taxable: boolean | null;
}

/** The columns of a Shopify product export, by name without spaces or brackets. */
const normalize = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, "");
const COLUMNS = [
  "handle", "title", "bodyhtml", "vendor", "productcategory", "type", "tags", "published", "status", "giftcard",
  "option1name", "option1value", "option2name", "option2value", "option3name", "option3value",
  "variantsku", "variantgrams", "variantinventorytracker", "variantinventoryqty", "variantprice", "variantcompareatprice",
  "variantrequiresshipping", "varianttaxable", "variantbarcode", "imagesrc", "imageposition", "imagealttext",
  "variantimage", "seotitle", "seodescription",
] as const;
type ShopifyColumn = (typeof COLUMNS)[number];

/** Shopify columns with nothing to fill here; they are left out without a notice. */
const QUIET = /^(variantfulfillmentservice|variantinventorypolicy|variantweightunit|variantweight|variantcountryoforigin|varianthscode|variantcost|costperitem|googleshopping|includedin|priceinternational|compareatpriceinternational|unitprice|variantunit|varianttaxcode)/;

/** The columns of the import format this file fills. */
const FILLED: ColumnKey[] = ["name", "slug", "short", "status", "type", "categories", "brand", "tags", "options", "price", "sale", "quantity", "sku", "barcode", "weight", "image"];

const yes = (value: string) => /^(true|yes|1)$/i.test(value.trim());
const decimal = (value: string) => {
  const number = Number(value.replace(/[^\d.-]/g, ""));
  return value.trim() !== "" && Number.isFinite(number) ? number : null;
};
/** "Home & Garden > Kitchen & Dining > Mugs" → "Mugs". */
const lastPart = (value: string) => value.split(">").map((part) => part.trim()).filter(Boolean).pop() ?? "";
/** The first sentences of the description, as the short description the store asks for. */
function summary(html: string, fallback: string): string {
  // Block ends and line breaks become spaces; inline tags (<strong>) go without leaving a gap.
  const text = plainText(html.replace(/<\/(p|div|li|h\d|td|tr)>|<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
  if (!text) return fallback;
  if (text.length <= 250) return text;
  const cut = text.slice(0, 250);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return stop > 80 ? cut.slice(0, stop + 1) : `${cut.slice(0, cut.lastIndexOf(" ")).trim()}...`;
}
/** Shopify writes images as "//cdn.shopify.com/..." at times. */
const imageUrl = (value: string) => {
  const url = value.trim().startsWith("//") ? `https:${value.trim()}` : value.trim();
  return /^https?:\/\/\S+$/i.test(url) ? url : "";
};

/** True when the header row is a Shopify product export. */
export function isShopifyHeader(header: string[]): boolean {
  const names = new Set(header.map(normalize));
  return names.has("handle") && names.has("title") && (names.has("variantprice") || names.has("bodyhtml"));
}

/** Reads a Shopify product export (.csv) into the groups of Products → Import Products. */
export function readShopifyFile(fileName: string, bytes: Uint8Array): ImportFile {
  if (!/\.csv$/i.test(fileName)) throw new ImportFileError("Choose the .csv file Shopify made (Products → Export).");
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  const sheet = parseCsv(text);
  const headerIndex = sheet.findIndex((cells) => cells.some((cell) => cell.trim() !== ""));
  if (headerIndex === -1) throw new ImportFileError("The file is empty.");
  const header = sheet[headerIndex].map((cell) => cell.replace(/^﻿/, "").trim());
  if (!isShopifyHeader(header)) throw new ImportFileError("This is not a Shopify product export: it needs the columns Handle, Title and Variant Price. In Shopify: Products → Export → CSV for Excel or plain CSV.");

  const index = new Map<ShopifyColumn, number>();
  const notices: string[] = [];
  header.forEach((title, at) => {
    const name = normalize(title) as ShopifyColumn;
    if ((COLUMNS as readonly string[]).includes(name)) {
      if (!index.has(name)) index.set(name, at);
    } else if (title && !QUIET.test(normalize(title)) && !/metafield/i.test(title)) notices.push(`Column "${title}" is not used.`);
  });
  const cell = (cells: string[], name: ShopifyColumn) => (index.has(name) ? String(cells[index.get(name)!] ?? "").trim() : "");

  // Rows of one product share its Handle. The first row holds the product's own fields.
  const products = new Map<string, Array<{ line: number; cells: string[] }>>();
  let count = 0;
  for (let i = headerIndex + 1; i < sheet.length; i++) {
    const cells = sheet[i];
    if (!cells.some((value) => value.trim() !== "")) continue;
    count++;
    const handle = cell(cells, "handle").toLowerCase();
    if (!handle) {
      notices.push(`Row ${i + 1} has no Handle and is left out.`);
      continue;
    }
    products.set(handle, [...(products.get(handle) ?? []), { line: i + 1, cells }]);
  }
  if (!count) throw new ImportFileError("The file has column names but no rows.");
  if (count > MAX_IMPORT_ROWS) throw new ImportFileError(`The file has ${count.toLocaleString("en-US")} rows; at most ${MAX_IMPORT_ROWS.toLocaleString("en-US")} can be imported at once. Split it into smaller files.`);

  const groups: ImportGroup[] = [];
  for (const [handle, lines] of products) {
    const head = lines[0].cells;
    const get = (name: ShopifyColumn) => cell(head, name);
    const title = get("title");
    const body = richText(get("bodyhtml"));
    const optionNames = (["option1name", "option2name", "option3name"] as const).map((name) => get(name));
    const status = get("status").toLowerCase();
    const published = index.has("published") ? yes(get("published")) : true;
    const statusName = status === "archived" ? "Archived" : status === "draft" ? "Draft" : status === "active" || !status ? (published ? "Published" : "Draft") : "Draft";
    const category = get("type") || lastPart(get("productcategory"));
    const tags = get("tags").split(",").map((tag) => tag.trim()).filter(Boolean).join("; ");

    // Image rows: every row may carry one product image; rows with no variant data carry only that.
    const images: Array<{ url: string; alt: string; position: number; order: number }> = [];
    for (const [order, line] of lines.entries()) {
      const url = imageUrl(cell(line.cells, "imagesrc"));
      if (url && !images.some((image) => image.url === url)) images.push({ url, alt: plainText(cell(line.cells, "imagealttext")).slice(0, 200), position: Number(cell(line.cells, "imageposition")) || 1000 + order, order });
    }
    images.sort((a, b) => a.position - b.position || a.order - b.order);

    const variantLines = lines.filter((line) => ["variantprice", "variantsku", "option1value"].some((name) => cell(line.cells, name as ShopifyColumn) !== ""));
    const isDefault = (cells: string[]) => cell(cells, "option1value").toLowerCase() === "default title" || (!cell(cells, "option1value") && !cell(cells, "option2value"));
    const variable = variantLines.length > 1 || (variantLines.length === 1 && !isDefault(variantLines[0].cells));
    const rows: ImportRow[] = [];
    for (const [position, line] of variantLines.entries()) {
      const c = line.cells;
      const price = decimal(cell(c, "variantprice"));
      const compare = decimal(cell(c, "variantcompareatprice"));
      // Shopify: Price is what the buyer pays and Compare-at the old price. Here: Price is the MRP.
      const [mrp, sale] = price !== null && compare !== null && compare > price ? [compare, price] : [price, null];
      const tracked = !index.has("variantinventorytracker") || cell(c, "variantinventorytracker") !== "";
      const quantity = decimal(cell(c, "variantinventoryqty"));
      const grams = decimal(cell(c, "variantgrams"));
      const options = variable
        ? [1, 2, 3]
            .map((n) => [optionNames[n - 1] || `Option ${n}`, cell(c, `option${n}value` as ShopifyColumn)] as const)
            .filter(([, value]) => value)
            .map(([name, value]) => `${name.replace(/[:;]/g, " ").trim()}: ${value.replace(/;/g, ",")}`)
            .join("; ")
        : "";
      const cells: ImportRow["cells"] = {
        ...(position === 0
          ? { name: title, slug: handle, short: summary(body, title), status: statusName, type: variable ? "Variable" : "Simple", categories: category, brand: get("vendor"), tags }
          : {}),
        ...(options ? { options } : {}),
        ...(mrp !== null ? { price: String(mrp) } : {}),
        ...(sale !== null ? { sale: String(sale) } : {}),
        quantity: tracked ? String(Math.max(0, Math.floor(quantity ?? 0))) : "Unlimited",
        ...(cell(c, "variantsku") ? { sku: cell(c, "variantsku") } : {}),
        ...(cell(c, "variantbarcode") ? { barcode: cell(c, "variantbarcode") } : {}),
        ...(grams !== null ? { weight: String(Math.round(grams) / 1000) } : {}),
        ...(variable && imageUrl(cell(c, "variantimage")) ? { image: imageUrl(cell(c, "variantimage")) } : {}),
      };
      rows.push({ line: line.line, cells });
    }
    if (!rows.length) {
      notices.push(`"${title || handle}" (row ${lines[0].line}) has no price or variant rows and is left out.`);
      continue;
    }
    const first = variantLines[0].cells;
    groups.push({
      line: lines[0].line,
      rows,
      shopify: {
        description: body,
        images: images.map(({ url, alt }) => ({ url, alt })),
        seoTitle: plainText(get("seotitle")).slice(0, 200),
        seoDescription: plainText(get("seodescription")).slice(0, 300),
        requiresShipping: index.has("variantrequiresshipping") ? yes(cell(first, "variantrequiresshipping")) : null,
        taxable: index.has("varianttaxable") ? yes(cell(first, "varianttaxable")) : null,
      },
    });
  }

  return { source: "Shopify CSV", columns: FILLED, warehouses: [], groups, rowCount: count, notices: [...new Set(notices)].slice(0, 50) };
}

/* ── While importing: images, and categories and brands that do not exist yet ── */

export interface ShopifyRunOptions {
  downloadImages: boolean;
  createMissing: boolean;
  uploadedBy: string | null;
}

async function download(url: string): Promise<File> {
  const response = await fetchPublic(url, maxFileBytes());
  if (response.status < 200 || response.status >= 300) throw new Error(`the image address answered ${response.status}`);
  if (!ALLOWED_MIME_TYPES.includes(response.contentType) || !response.contentType.startsWith("image/")) throw new Error(`file type ${response.contentType || "unknown"} is not an allowed image`);
  const name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "image").replace(/\?.*$/, "");
  return new File([response.bytes], name, { type: response.contentType });
}

/**
 * Downloads one image into the media library, once: an image fetched before (same address)
 * is used again. Returns the media address, or throws with a reason to show.
 */
async function storeImage(url: string, alt: string, options: ShopifyRunOptions): Promise<{ id: string; url: string }> {
  await connectDb();
  const known = await FileModel.findOne({ source_url: url }).select("path").lean();
  if (known) return { id: String(known._id), url: `/media/${known.path}` };
  const saved = await saveUpload(await download(url), todayFolder(), options.uploadedBy);
  await FileModel.updateOne({ _id: saved.id }, { $set: { source_url: url, ...(alt ? { alt_text: alt } : {}) } });
  return { id: saved.id, url: saved.url };
}

/** Category and brand names (lower case) → id, kept up to date as new ones are made. */
export interface NameMaps {
  categories: Map<string, string>;
  brands: Map<string, string>;
}

/**
 * Gets one product of the file ready to plan: creates its missing category and brand (when
 * asked), downloads its images and points the rows at the downloaded copies.
 */
export async function prepareShopifyGroup(group: ImportGroup, maps: NameMaps, options: ShopifyRunOptions): Promise<{ problems: Problem[]; images: Array<{ id: string; url: string }> }> {
  const problems: Problem[] = [];
  const head = group.rows[0]?.cells ?? {};
  if (options.createMissing) {
    for (const name of (head.categories ?? "").split(";").map((item) => item.trim()).filter(Boolean)) {
      if (maps.categories.has(name.toLowerCase())) continue;
      const slug = await uniqueSlug(Category, toSlug(name) || "category");
      const doc = await new Category({ name: name.slice(0, 150), slug, type: "product" }).save();
      maps.categories.set(name.toLowerCase(), String(doc._id));
      problems.push({ level: "note", message: `Category "${name}" was created.` });
    }
    const brand = (head.brand ?? "").trim();
    if (brand && !maps.brands.has(brand.toLowerCase())) {
      const slug = await uniqueSlug(Brand, toSlug(brand) || "brand");
      const doc = await new Brand({ name: brand.slice(0, 100), slug }).save();
      maps.brands.set(brand.toLowerCase(), String(doc._id));
      problems.push({ level: "note", message: `Brand "${brand}" was created.` });
    }
  }
  const images: Array<{ id: string; url: string }> = [];
  if (!options.downloadImages) {
    for (const row of group.rows) delete row.cells.image;
    return { problems, images };
  }
  const done = new Map<string, { id: string; url: string } | null>();
  const fetchOne = async (url: string, alt: string) => {
    if (done.has(url)) return done.get(url)!;
    try {
      const saved = await storeImage(url, alt, options);
      done.set(url, saved);
      return saved;
    } catch (error) {
      done.set(url, null);
      problems.push({ level: "warning", message: `Image ${url.slice(0, 150)} was not downloaded: ${(error as Error).message}.` });
      return null;
    }
  };
  for (const image of (group.shopify?.images ?? []).slice(0, 20)) {
    const saved = await fetchOne(image.url, image.alt);
    if (saved) images.push(saved);
  }
  for (const row of group.rows) {
    if (!row.cells.image) continue;
    const saved = await fetchOne(row.cells.image, "");
    if (saved) row.cells.image = saved.url;
    else delete row.cells.image;
  }
  return { problems, images };
}

/** Puts what the import columns cannot carry into the product about to be saved. */
export function applyShopifyExtra(input: ProductInput, extra: ShopifyExtra, images: Array<{ id: string }>): void {
  if (extra.description) input.description = extra.description;
  if (images.length) {
    input.featured_image = images[0].id;
    const variantImages = new Set(input.variants.map((variant) => String(variant.image ?? "")).filter(Boolean));
    input.gallery = [...new Set(images.slice(1).map((image) => image.id))].filter((id) => !variantImages.has(id)).slice(0, 20);
    // A variant showing the featured image needs no image of its own.
    for (const variant of input.variants) if (variant.image === images[0].id) variant.image = "";
  }
  if (extra.seoTitle) input.meta_title = extra.seoTitle;
  if (extra.seoDescription) input.meta_description = extra.seoDescription;
  if (extra.requiresShipping !== null) input.requires_shipping = extra.requiresShipping;
  if (extra.taxable !== null) input.taxable = extra.taxable;
}

/**
 * Imports customers from a Shopify Customer export CSV.
 */
export async function importShopifyCustomers(
  csvText: string,
): Promise<{ created: number; updated: number; failed: number }> {
  await connectDb();
  const rows = parseCsv(csvText);
  if (!rows.length) return { created: 0, updated: 0, failed: 0 };
  const header = rows[0].map((h) => normalize(h));
  const get = (row: string[], col: string) => {
    const idx = header.indexOf(col);
    return idx >= 0 ? (row[idx] ?? "").trim() : "";
  };

  let created = 0;
  let updated = 0;
  let failed = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const email = get(row, "email").toLowerCase();
    const phone = get(row, "phone");
    const firstName = get(row, "firstname");
    const lastName = get(row, "lastname");
    const name = `${firstName} ${lastName}`.trim() || email || phone;
    if (!email && !phone) {
      failed++;
      continue;
    }

    try {
      const company = get(row, "company");
      const address1 = get(row, "address1");
      const address2 = get(row, "address2");
      const city = get(row, "city");
      const state = get(row, "province");
      const country = get(row, "country");
      const zip = get(row, "zip");
      const marketing = yes(get(row, "acceptsmarketing"));

      const existing = await Customer.findOne({
        $or: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])],
      });

      const addresses =
        address1 && city && country
          ? [
              {
                name: name || "Customer",
                phone,
                line1: address2 ? `${address1}, ${address2}` : address1,
                landmark: "",
                city,
                state,
                country,
                pincode: zip,
                country_id: "",
                state_id: "",
                type: "both" as const,
                is_default: true,
              },
            ]
          : [];

      if (existing) {
        if (!existing.company && company) existing.company = company;
        if (addresses.length && existing.addresses.length === 0) existing.set("addresses", addresses);
        existing.marketing_opt_in = marketing || existing.marketing_opt_in;
        await existing.save();
        updated++;
      } else {
        await Customer.create({
          name: name || "Customer",
          email: email || null,
          phone,
          company,
          status: "active",
          addresses,
          marketing_opt_in: marketing,
        });
        created++;
      }
    } catch {
      failed++;
    }
  }

  return { created, updated, failed };
}

/**
 * Imports orders from a Shopify Order export CSV.
 */
export async function importShopifyOrders(
  csvText: string,
): Promise<{ created: number; skipped: number; failed: number }> {
  await connectDb();
  const rows = parseCsv(csvText);
  if (!rows.length) return { created: 0, skipped: 0, failed: 0 };
  const header = rows[0].map((h) => normalize(h));
  const get = (row: string[], col: string) => {
    const idx = header.indexOf(col);
    return idx >= 0 ? (row[idx] ?? "").trim() : "";
  };

  const ordersMap = new Map<string, string[][]>();
  for (let i = 1; i < rows.length; i++) {
    const name = get(rows[i], "name");
    if (!name) continue;
    if (!ordersMap.has(name)) ordersMap.set(name, []);
    ordersMap.get(name)!.push(rows[i]);
  }

  let created = 0;
  let skipped = 0;
  let failed = 0;
  const [defCurrency, symbols] = await Promise.all([
    getDefaultCurrency(),
    listCurrencies().then(currencySymbolMap),
  ]);

  for (const [orderNumber, orderRows] of ordersMap) {
    try {
      const cleanNum = orderNumber.replace(/^#/, "");
      const existing = await Order.findOne({ number: cleanNum });
      if (existing) {
        skipped++;
        continue;
      }

      const firstRow = orderRows[0];
      const email = get(firstRow, "email").toLowerCase();
      const currency = (get(firstRow, "currency") || defCurrency.code).toUpperCase();
      const financialStatus = get(firstRow, "financialstatus").toLowerCase();
      const fulfillmentStatus = get(firstRow, "fulfillmentstatus").toLowerCase();

      let payment_status: PaymentStatus = "unpaid";
      if (financialStatus === "paid") payment_status = "paid";
      else if (financialStatus === "pending") payment_status = "pending";
      else if (financialStatus === "refunded") payment_status = "refunded";
      else if (financialStatus === "partially_paid") payment_status = "partially_paid";
      else if (financialStatus === "partially_refunded") payment_status = "partially_refunded";

      let status: OrderStatus = "processing";
      if (fulfillmentStatus === "fulfilled") status = "delivered";
      else if (fulfillmentStatus === "unfulfilled" && payment_status === "paid") status = "confirmed";
      else if (financialStatus === "refunded") status = "refunded";

      const subtotal = decimal(get(firstRow, "subtotal")) || 0;
      const shipping = decimal(get(firstRow, "shipping")) || 0;
      const tax = decimal(get(firstRow, "taxes")) || 0;
      const total = decimal(get(firstRow, "total")) || subtotal + shipping + tax;
      const discount = decimal(get(firstRow, "discountamount")) || 0;
      const coupon = get(firstRow, "discountcode");

      const items = orderRows.map((r) => {
        const qty = parseInt(get(r, "lineitemquantity"), 10) || 1;
        const price = decimal(get(r, "lineitemprice")) || 0;
        return {
          product: null,
          variant: null,
          name: get(r, "lineitemname") || "Product",
          variant_name: "",
          sku: get(r, "lineitemsku") || "",
          image: "",
          quantity: qty,
          mrp: decimal(get(r, "lineitemcompareatprice")) || price,
          unit_price: price,
          tax_rate: 0,
          tax: 0,
          total: qty * price,
          digital: false,
          requires_shipping: yes(get(r, "lineitemrequiresshipping")),
          allocations: [],
        };
      });

      const customer = email ? await Customer.findOne({ email }).select("_id").lean() : null;

      const shippingAddress = {
        name: get(firstRow, "shippingname") || get(firstRow, "billingname") || "Customer",
        company: get(firstRow, "shippingcompany") || get(firstRow, "billingcompany") || "",
        email,
        phone: get(firstRow, "shippingphone") || get(firstRow, "billingphone") || "",
        line1: get(firstRow, "shippingaddress1") || get(firstRow, "billingaddress1") || "",
        landmark: "",
        city: get(firstRow, "shippingcity") || get(firstRow, "billingcity") || "",
        state: get(firstRow, "shippingprovince") || get(firstRow, "billingprovince") || "",
        country: get(firstRow, "shippingcountry") || get(firstRow, "billingcountry") || "",
        pincode: get(firstRow, "shippingzip") || get(firstRow, "billingzip") || "",
        country_id: "",
        state_id: "",
      };

      await Order.create({
        number: cleanNum,
        customer: customer?._id ?? null,
        email,
        phone: shippingAddress.phone,
        items,
        subtotal,
        discount,
        coupon,
        coupon_lines: coupon ? [{ code: coupon, discount }] : [],
        shipping,
        tax,
        total,
        due: payment_status === "paid" ? 0 : total,
        currency: { code: currency, symbol: symbols[currency] ?? defCurrency.symbol },
        status,
        payment_status,
        shipping_address: shippingAddress,
        billing: shippingAddress,
        source: "api",
      });
      created++;
    } catch {
      failed++;
    }
  }

  return { created, skipped, failed };
}
