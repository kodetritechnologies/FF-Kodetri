import { createBlock, createSection } from "./blocks";
import { newId, type Block, type Column, type Section } from "./types";

/** Pure helpers that return a changed copy of the layout. The editor never mutates in place. */

export type Selection = { kind: "section" | "column" | "block"; id: string } | null;

const clone = <T>(value: T): T => structuredClone(value);

/** A copy with fresh ids everywhere, for duplicate and paste. */
export function withNewIds<T extends Section | Column | Block>(item: T): T {
  const copy = clone(item) as T & { columns?: Column[]; blocks?: Block[] };
  copy.id = newId();
  if (copy.columns) copy.columns = copy.columns.map((column) => withNewIds(column));
  if (copy.blocks) copy.blocks = copy.blocks.map((block) => withNewIds(block));
  return copy;
}

export function findBlock(sections: Section[], id: string) {
  for (const section of sections) {
    for (const column of section.columns) {
      const index = column.blocks.findIndex((block) => block.id === id);
      if (index >= 0) return { section, column, block: column.blocks[index], index };
    }
  }
  return null;
}

export function findColumn(sections: Section[], id: string) {
  for (const section of sections) {
    const index = section.columns.findIndex((column) => column.id === id);
    if (index >= 0) return { section, column: section.columns[index], index };
  }
  return null;
}

export const findSection = (sections: Section[], id: string) =>
  sections.find((section) => section.id === id) ?? null;

function mapColumns(sections: Section[], fn: (column: Column) => Column): Section[] {
  return sections.map((section) => ({ ...section, columns: section.columns.map(fn) }));
}

export function updateBlock(
  sections: Section[],
  id: string,
  change: (block: Block) => Block,
): Section[] {
  return mapColumns(sections, (column) =>
    column.blocks.some((block) => block.id === id)
      ? {
          ...column,
          blocks: column.blocks.map((block) => (block.id === id ? change(block) : block)),
        }
      : column,
  );
}

export function updateColumn(
  sections: Section[],
  id: string,
  change: (column: Column) => Column,
): Section[] {
  return mapColumns(sections, (column) => (column.id === id ? change(column) : column));
}

export function updateSection(
  sections: Section[],
  id: string,
  change: (section: Section) => Section,
): Section[] {
  return sections.map((section) => (section.id === id ? change(section) : section));
}

export function insertBlock(
  sections: Section[],
  columnId: string,
  index: number,
  block: Block,
): Section[] {
  return updateColumn(sections, columnId, (column) => {
    const blocks = [...column.blocks];
    blocks.splice(Math.max(0, Math.min(index, blocks.length)), 0, block);
    return { ...column, blocks };
  });
}

export function removeBlock(sections: Section[], id: string): Section[] {
  return mapColumns(sections, (column) => ({
    ...column,
    blocks: column.blocks.filter((block) => block.id !== id),
  }));
}

/** Moves a block to a column and position (the position is counted before the block is taken out). */
export function moveBlock(
  sections: Section[],
  id: string,
  columnId: string,
  index: number,
): Section[] {
  const found = findBlock(sections, id);
  if (!found) return sections;
  let target = index;
  if (found.column.id === columnId && found.index < index) target -= 1;
  return insertBlock(removeBlock(sections, id), columnId, target, found.block);
}

export function moveBlockBy(sections: Section[], id: string, step: -1 | 1): Section[] {
  const found = findBlock(sections, id);
  if (!found) return sections;
  const next = found.index + step;
  if (next < 0 || next >= found.column.blocks.length) return sections;
  return updateColumn(sections, found.column.id, (column) => {
    const blocks = [...column.blocks];
    [blocks[found.index], blocks[next]] = [blocks[next], blocks[found.index]];
    return { ...column, blocks };
  });
}

export function duplicateBlock(
  sections: Section[],
  id: string,
): { sections: Section[]; newId: string | null } {
  const found = findBlock(sections, id);
  if (!found) return { sections, newId: null };
  const copy = withNewIds(found.block);
  return {
    sections: insertBlock(sections, found.column.id, found.index + 1, copy),
    newId: copy.id,
  };
}

export function insertSection(sections: Section[], index: number, section: Section): Section[] {
  const next = [...sections];
  next.splice(Math.max(0, Math.min(index, next.length)), 0, section);
  return next;
}

export function moveSection(sections: Section[], id: string, index: number): Section[] {
  const from = sections.findIndex((section) => section.id === id);
  if (from < 0) return sections;
  const next = [...sections];
  const [section] = next.splice(from, 1);
  next.splice(from < index ? index - 1 : index, 0, section);
  return next;
}

export function moveSectionBy(sections: Section[], id: string, step: -1 | 1): Section[] {
  const from = sections.findIndex((section) => section.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= sections.length) return sections;
  const next = [...sections];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export function duplicateSection(
  sections: Section[],
  id: string,
): { sections: Section[]; newId: string | null } {
  const index = sections.findIndex((section) => section.id === id);
  if (index < 0) return { sections, newId: null };
  const copy = withNewIds(sections[index]);
  return { sections: insertSection(sections, index + 1, copy), newId: copy.id };
}

export const removeSection = (sections: Section[], id: string) =>
  sections.filter((section) => section.id !== id);

/** Adds an empty column; widths are re-split evenly on desktop. */
export function addColumn(sections: Section[], sectionId: string): Section[] {
  return updateSection(sections, sectionId, (section) => {
    if (section.columns.length >= 6) return section;
    const count = section.columns.length + 1;
    const desktop = Math.max(2, Math.floor(12 / count));
    const fresh = createSection(1).columns[0];
    return {
      ...section,
      columns: [...section.columns, fresh].map((column) => ({
        ...column,
        width: { ...column.width, desktop },
      })),
    };
  });
}

/** Removes a column; its blocks move to the column before it so nothing is lost. */
export function removeColumn(sections: Section[], columnId: string): Section[] {
  const found = findColumn(sections, columnId);
  if (!found || found.section.columns.length <= 1) return sections;
  return updateSection(sections, found.section.id, (section) => {
    const columns = section.columns.filter((column) => column.id !== columnId);
    const receiver = Math.max(0, found.index - 1);
    columns[receiver] = {
      ...columns[receiver],
      blocks: [...columns[receiver].blocks, ...found.column.blocks],
    };
    return { ...section, columns };
  });
}

/** Turns old rich-text content into a one-section layout so it can be edited visually. */
export function layoutFromHtml(html: string): Section[] {
  // An empty page starts empty, so the editor offers layouts and ready-made sections.
  if (!html.replace(/<[^>]*>/g, "").trim() && !/<img/i.test(html)) return [];
  const section = createSection(1);
  section.columns[0].blocks.push(createBlock("text", { html }));
  return [section];
}
