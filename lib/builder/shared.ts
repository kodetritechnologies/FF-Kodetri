import "server-only";
import { connectDb } from "@/lib/db";
import { Page } from "@/models/Page";
import { SharedSection } from "@/models/SharedSection";
import type { Section } from "./types";
import { cleanOneSection } from "./validate";

/** Puts the current content of every shared section into a layout (the website and the editor show this). */
export async function expandShared(sections: Section[]): Promise<Section[]> {
  const ids = [...new Set(sections.flatMap((section) => (section.shared ? [section.shared.id] : [])))];
  if (ids.length === 0) return sections;
  await connectDb();
  const docs = await SharedSection.find({ _id: { $in: ids } }).lean();
  const byId = new Map(docs.map((doc) => [String(doc._id), doc]));
  return sections.map((section) => {
    if (!section.shared) return section;
    const doc = byId.get(section.shared.id);
    // A deleted shared section: the page's own copy stays, as an ordinary section.
    if (!doc) return { ...section, shared: undefined };
    return { ...(doc.section as Section), id: section.id, shared: { id: String(doc._id), name: doc.name } };
  });
}

/** On Publish: the shared sections of a layout save their content, so every page using them changes. */
export async function storeShared(sections: Section[], actorName: string): Promise<number> {
  await connectDb();
  let changed = 0;
  for (const section of sections) {
    if (!section.shared) continue;
    const { id: _id, shared: _shared, ...content } = section;
    void _id;
    void _shared;
    const result = await SharedSection.updateOne({ _id: section.shared.id }, { $set: { section: { ...content, id: "shared" }, updated_by: actorName } });
    changed += result.modifiedCount;
  }
  return changed;
}

/** Creates a shared section from one section of a page. */
export async function createShared(name: string, input: unknown, actorName: string): Promise<{ id: string; name: string } | null> {
  const section = cleanOneSection(input);
  if (!section) return null;
  const { shared: _shared, ...content } = section;
  void _shared;
  await connectDb();
  const doc = await new SharedSection({ name, section: { ...content, id: "shared" }, updated_by: actorName }).save();
  return { id: String(doc._id), name: doc.name };
}

/** How many pages use each shared section (published layout or draft). */
export async function sharedUsage(): Promise<Map<string, number>> {
  await connectDb();
  const rows = await Page.aggregate<{ _id: string; count: number }>([
    { $match: { deleted_at: null } },
    { $project: { ids: { $setUnion: [{ $ifNull: ["$layout.shared.id", []] }, { $ifNull: ["$draft_layout.shared.id", []] }] } } },
    { $unwind: "$ids" },
    { $group: { _id: "$ids", count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}
