/**
 * Columns of Products → Import Products. They are the columns of Products → Export, so an
 * exported file can be edited and imported again; "ID" and "Stock: <warehouse>" are extra,
 * optional columns. A column that is left out leaves that field unchanged on update.
 */
export const IMPORT_COLUMNS = [
  { key: "no", header: "No.", aliases: ["number", "rowno", "srno"] },
  { key: "id", header: "ID", aliases: ["productid"] },
  { key: "name", header: "Title", aliases: ["name", "productname", "producttitle"] },
  { key: "slug", header: "Slug", aliases: [] },
  { key: "short", header: "Short Description", aliases: ["shortdesc", "summary"] },
  { key: "status", header: "Status", aliases: [] },
  { key: "type", header: "Type", aliases: ["producttype"] },
  { key: "categories", header: "Category", aliases: ["categories"] },
  { key: "brand", header: "Brand", aliases: [] },
  { key: "tags", header: "Tags", aliases: ["tag"] },
  { key: "variant", header: "Variant", aliases: ["variantname"] },
  { key: "options", header: "Options", aliases: ["variantoptions"] },
  { key: "price", header: "Price", aliases: ["mrp", "regularprice"] },
  { key: "sale", header: "Sale Price", aliases: ["saleprice", "offerprice"] },
  { key: "quantity", header: "Quantity", aliases: ["qty", "stock"] },
  { key: "sku", header: "SKU", aliases: [] },
  { key: "barcode", header: "Barcode", aliases: ["ean", "upc"] },
  { key: "weight", header: "Weight (kg)", aliases: ["weight"] },
  { key: "image", header: "Image", aliases: ["imageurl"] },
] as const;

export type ColumnKey = (typeof IMPORT_COLUMNS)[number]["key"];

export const IMPORT_MODES = [
  { value: "create_update", label: "Create and update" },
  { value: "update_only", label: "Update only" },
  { value: "create_only", label: "Create only" },
] as const;
export type ImportMode = (typeof IMPORT_MODES)[number]["value"];

export const MATCH_OPTIONS = [
  { value: "auto", label: "Auto (ID, then SKU, then Slug)" },
  { value: "id", label: "ID" },
  { value: "sku", label: "SKU" },
  { value: "slug", label: "Slug" },
] as const;
export type MatchBy = (typeof MATCH_OPTIONS)[number]["value"];

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 20_000;

/** "Stock: Main Warehouse" sets that warehouse's stock. */
export const STOCK_COLUMN = /^\s*stock\s*[:\-–]\s*(.+?)\s*$/i;

/** The headers of the export, in its order (the sample file has the same). */
export const EXPORT_HEADERS = ["No.", "Title", "Slug", "Short Description", "Status", "Type", "Category", "Brand", "Tags", "Variant", "Options", "Price", "Sale Price", "Quantity", "SKU", "Barcode", "Weight (kg)", "Image"];

const SAMPLE_ROWS = [
  ["1", "Cotton T-Shirt", "cotton-t-shirt", "Soft everyday cotton tee.", "Published", "Variable", "Clothing", "", "summer; cotton", "Red / M", "Color: Red; Size: M", "499", "449", "20", "TS-RED-M", "", "0.2", ""],
  ["1", "Cotton T-Shirt", "cotton-t-shirt", "Soft everyday cotton tee.", "Published", "Variable", "Clothing", "", "summer; cotton", "Blue / L", "Color: Blue; Size: L", "499", "", "15", "TS-BLUE-L", "", "0.2", ""],
  ["2", "Steel Water Bottle", "steel-water-bottle", "Keeps drinks cold for 24 hours.", "Draft", "Simple", "", "", "", "", "", "899", "", "Unlimited", "BOTTLE-1L", "8901234567890", "0.4", ""],
];

const cell = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/** The "Sample CSV" file: the export's columns and three example rows. */
export function sampleCsv(): string {
  return `﻿${[EXPORT_HEADERS, ...SAMPLE_ROWS].map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}
