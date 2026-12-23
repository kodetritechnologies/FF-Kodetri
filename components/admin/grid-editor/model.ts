/**
 * Grid editor data: rows of Bootstrap columns, each column holding rich text and, optionally,
 * rows of its own. Read from and written back to plain HTML such as
 * <div class="row"><div class="col-lg-6 col-sm-6 col-6">…</div></div>.
 */
export type GridMode = "lg" | "sm" | "xs";

export interface GridColumn {
  id: string;
  size: Record<GridMode, number>;
  classes: string[];
  elementId: string;
  html: string;
  rows: GridRow[];
}

export interface GridRow {
  id: string;
  classes: string[];
  elementId: string;
  columns: GridColumn[];
}

/** New row layouts offered in the toolbar, as on the reference screen. */
export const ROW_LAYOUTS = [[12], [6, 6], [4, 4, 4], [3, 3, 3, 3], [8, 4], [4, 8], [9, 3], [3, 9]];

export const ROW_CLASSES = [
  "container",
  "m-auto",
  "mt-1",
  "mt-2",
  "mt-3",
  "mt-4",
  "mt-5",
  "ms-5",
  "me-0",
  "me-1",
  "me-2",
  "me-3",
  "me-4",
  "ps-5",
  "py-5",
];
export const COLUMN_CLASSES = ["mt-1", "mt-2", "ms-5"];

export const NEW_CELL_HTML = "<p>Lorem initius... </p>";

let counter = 0;
export const gridId = () => `g${Date.now().toString(36)}${(counter++).toString(36)}`;

export function newColumn(size: number, html = NEW_CELL_HTML): GridColumn {
  return {
    id: gridId(),
    size: { lg: size, sm: size, xs: size },
    classes: [],
    elementId: "",
    html,
    rows: [],
  };
}

export function newRow(sizes: number[]): GridRow {
  return {
    id: gridId(),
    classes: [],
    elementId: "",
    columns: sizes.map((size) => newColumn(size)),
  };
}

const SIZE_CLASS = /^col(?:-(lg|md|sm|xl|xxl))?-(\d{1,2})$/;
const clampSize = (value: number) => Math.min(12, Math.max(1, value));

function readColumn(element: Element): GridColumn {
  const size: Record<GridMode, number> = { lg: 0, sm: 0, xs: 0 };
  const classes: string[] = [];
  for (const name of Array.from(element.classList)) {
    const match = SIZE_CLASS.exec(name);
    if (match) {
      const value = clampSize(Number(match[2]));
      const prefix = match[1];
      if (!prefix) size.xs = value;
      else if (prefix === "sm") size.sm = value;
      else if (prefix === "lg" || prefix === "xl" || prefix === "xxl") size.lg = value;
      else if (prefix === "md") {
        size.lg ||= value;
        size.sm ||= value;
      }
    } else if (name !== "column" && name !== "col") classes.push(name);
  }
  const fallback = size.lg || size.sm || size.xs || 12;
  const rows: GridRow[] = [];
  const html: string[] = [];
  for (const child of Array.from(element.childNodes)) {
    if (child.nodeType === 1 && (child as Element).classList.contains("row"))
      rows.push(readRow(child as Element));
    else if (child.nodeType === 1) html.push((child as Element).outerHTML);
    else if (child.nodeType === 3 && child.textContent?.trim())
      html.push(`<p>${child.textContent.trim()}</p>`);
  }
  return {
    id: gridId(),
    size: {
      lg: size.lg || fallback,
      sm: size.sm || fallback,
      xs: size.xs || (size.sm || size.lg ? 12 : fallback),
    },
    classes,
    elementId: element.id,
    html: html.join(""),
    rows,
  };
}

function readRow(element: Element): GridRow {
  const columns: GridColumn[] = [];
  const loose: string[] = [];
  for (const child of Array.from(element.children)) {
    if (Array.from(child.classList).some((name) => name === "col" || SIZE_CLASS.test(name)))
      columns.push(readColumn(child));
    else loose.push(child.outerHTML);
  }
  if (loose.length > 0) columns.push(newColumn(12, loose.join("")));
  return {
    id: gridId(),
    classes: Array.from(element.classList).filter((name) => name !== "row"),
    elementId: element.id,
    columns: columns.length > 0 ? columns : [newColumn(12, "")],
  };
}

/** Reads saved page HTML. Anything outside a row is put into a full-width row, like the reference editor does. */
export function parseGridHtml(html: string): GridRow[] {
  if (!html.trim()) return [];
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, "text/html");
  const root = doc.getElementById("root")!;
  const rows: GridRow[] = [];
  let loose: string[] = [];
  const flush = () => {
    if (loose.length > 0)
      rows.push({
        id: gridId(),
        classes: [],
        elementId: "",
        columns: [newColumn(12, loose.join(""))],
      });
    loose = [];
  };
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === 1 && (child as Element).classList.contains("row")) {
      flush();
      rows.push(readRow(child as Element));
    } else if (child.nodeType === 1) loose.push((child as Element).outerHTML);
    else if (child.nodeType === 3 && child.textContent?.trim())
      loose.push(`<p>${child.textContent.trim()}</p>`);
  }
  flush();
  return rows;
}

const attr = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const isPlaceholder = (html: string) => html.trim() === NEW_CELL_HTML.trim();

/** HTML for the page, without any of the editor's own markup. */
export function gridToHtml(rows: GridRow[], live: Map<string, string> = new Map()): string {
  return rows
    .map((row) => {
      const id = row.elementId ? ` id="${attr(row.elementId)}"` : "";
      const columns = row.columns
        .map((column) => {
          const classes = [
            `col-lg-${column.size.lg}`,
            `col-sm-${column.size.sm}`,
            `col-${column.size.xs}`,
            ...column.classes,
          ].join(" ");
          const html = live.get(column.id) ?? column.html;
          const columnId = column.elementId ? ` id="${attr(column.elementId)}"` : "";
          return `<div class="${attr(classes)}"${columnId}>${isPlaceholder(html) ? "" : html}${gridToHtml(column.rows, live)}</div>`;
        })
        .join("");
      return `<div class="${attr(["row", ...row.classes].join(" "))}"${id}>${columns}</div>`;
    })
    .join("\n");
}

// ── Tree helpers (all return changed copies) ───────────────────────────────

export function mapRows(rows: GridRow[], change: (row: GridRow) => GridRow | null): GridRow[] {
  const result: GridRow[] = [];
  for (const row of rows) {
    const next = change({
      ...row,
      columns: row.columns.map((column) => ({ ...column, rows: mapRows(column.rows, change) })),
    });
    if (next) result.push(next);
  }
  return result;
}

export function mapColumns(
  rows: GridRow[],
  change: (column: GridColumn) => GridColumn | null,
): GridRow[] {
  return rows.map((row) => ({
    ...row,
    columns: row.columns
      .map((column) => change({ ...column, rows: mapColumns(column.rows, change) }))
      .filter((column): column is GridColumn => column !== null),
  }));
}

/** Moves a row before another row of the same list. */
export function moveRow(rows: GridRow[], id: string, beforeId: string): GridRow[] {
  const index = rows.findIndex((row) => row.id === id);
  const target = rows.findIndex((row) => row.id === beforeId);
  if (index >= 0 && target >= 0) {
    const next = [...rows];
    const [moved] = next.splice(index, 1);
    next.splice(
      next.findIndex((row) => row.id === beforeId),
      0,
      moved,
    );
    return next;
  }
  return rows.map((row) => ({
    ...row,
    columns: row.columns.map((column) => ({ ...column, rows: moveRow(column.rows, id, beforeId) })),
  }));
}

function findColumn(rows: GridRow[], id: string): GridColumn | null {
  for (const row of rows) {
    for (const column of row.columns) {
      if (column.id === id) return column;
      const found = findColumn(column.rows, id);
      if (found) return found;
    }
  }
  return null;
}

/** Moves a column into a row (before another column, or to the end). */
export function moveColumn(
  rows: GridRow[],
  id: string,
  rowId: string,
  beforeId: string | null,
): GridRow[] {
  const moving = findColumn(rows, id);
  if (!moving || id === beforeId) return rows;
  const without = mapColumns(rows, (column) => (column.id === id ? null : column));
  return mapRows(without, (row) => {
    if (row.id !== rowId) return row;
    const columns = [...row.columns];
    const at = beforeId ? columns.findIndex((column) => column.id === beforeId) : -1;
    columns.splice(at >= 0 ? at : columns.length, 0, moving);
    return { ...row, columns };
  })
    .map((row) => (row.columns.length === 0 ? null : row))
    .filter((row): row is GridRow => row !== null);
}
