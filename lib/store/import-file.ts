import { strFromU8, unzipSync } from "fflate";

/** A spreadsheet read into rows of text cells (the first row is the header; empty rows are kept, so index + 1 is the row number). */
export type SheetRows = string[][];

export class ImportFileError extends Error {}

/**
 * Reads CSV text: quoted fields, "" inside quotes, commas and line breaks inside quotes,
 * CRLF / LF / CR line ends and a leading byte order mark. A header with more semicolons than
 * commas (Excel in some languages) is read with ";" as the separator.
 */
export function parseCsv(input: string): SheetRows {
  const text = input.replace(/^﻿/, "");
  const firstLine = text.slice(0, text.search(/\r|\n/) === -1 ? text.length : text.search(/\r|\n/));
  const count = (char: string) => firstLine.split(char).length - 1;
  const separator = count(";") > count(",") ? ";" : ",";
  const rows: SheetRows = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      field += char;
      i++;
      continue;
    }
    if (char === '"' && field === "") {
      quoted = true;
      i++;
    } else if (char === separator) {
      row.push(field);
      field = "";
      i++;
    } else if (char === "\r" || char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += char === "\r" && text[i + 1] === "\n" ? 2 : 1;
    } else {
      field += char;
      i++;
    }
  }
  if (quoted) throw new ImportFileError("The file has a quoted value that is never closed.");
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const decodeXml = (value: string) =>
  value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

/** All the text of an element: the <t> runs, without phonetic hints. */
const runs = (xml: string) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((match) => decodeXml(match[1])).join("");

const columnIndex = (ref: string) => {
  const letters = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? "";
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
  return index - 1;
};

const MAX_UNZIPPED = 120 * 1024 * 1024;

/** Reads the first sheet of an Excel workbook (.xlsx). Formulas give their saved result. */
export function parseXlsx(bytes: Uint8Array): SheetRows {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter: (file) => {
        if (file.originalSize > MAX_UNZIPPED) throw new ImportFileError("The workbook is too large once unpacked.");
        return /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(file.name);
      },
    });
  } catch (error) {
    if (error instanceof ImportFileError) throw error;
    throw new ImportFileError("This is not a valid Excel (.xlsx) file.");
  }
  const read = (name: string) => (entries[name] ? strFromU8(entries[name]) : "");

  // The first sheet in the workbook's order (not always sheet1.xml).
  let sheetPath = "xl/worksheets/sheet1.xml";
  const firstSheet = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(read("xl/workbook.xml"))?.[1];
  if (firstSheet) {
    const rel = [...read("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b([^>]*)\/?>/g)].map((match) => match[1]).find((attrs) => attrs.includes(`Id="${firstSheet}"`));
    const target = rel ? /Target="([^"]+)"/.exec(rel)?.[1] : undefined;
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  }
  const sheet = read(sheetPath) || read(Object.keys(entries).find((name) => name.startsWith("xl/worksheets/")) ?? "");
  if (!sheet) throw new ImportFileError("The workbook has no sheet to read.");
  const shared = [...read("xl/sharedStrings.xml").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((match) => runs(match[1]));

  const rows: SheetRows = [];
  for (const rowMatch of sheet.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const cells: string[] = [];
    let next = 0;
    for (const cell of (rowMatch[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cell[1];
      const body = cell[2] ?? "";
      const ref = /\br="([A-Z]+\d+)"/i.exec(attrs)?.[1];
      const index = ref ? columnIndex(ref) : next;
      next = index + 1;
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1] ?? "n";
      const raw = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value = "";
      if (type === "s") value = shared[Number(raw)] ?? "";
      else if (type === "inlineStr") value = runs(body);
      else if (type === "b") value = raw === "1" ? "TRUE" : raw === undefined ? "" : "FALSE";
      else if (raw !== undefined) {
        value = decodeXml(raw);
        // 19.99 is often saved as 19.989999999999998.
        if (type === "n" && value !== "" && Number.isFinite(Number(value))) value = String(Number(Number(value).toPrecision(15)));
      }
      while (cells.length < index) cells.push("");
      cells[index] = value;
    }
    // Keep the sheet's row numbers: empty rows are left out of the file.
    const number = Number(/\br="(\d+)"/.exec(rowMatch[1])?.[1] ?? rows.length + 1);
    while (rows.length < number - 1 && rows.length < 1_000_000) rows.push([]);
    rows.push(cells);
  }
  return rows;
}
