import "server-only";
import type { Model } from "mongoose";
import { connectDb } from "@/lib/db";
import { Revision } from "@/models/Revision";

export type RevisionModel = "Page" | "Blog" | `Module:${string}`;

export interface Change {
  old: unknown;
  new: unknown;
}

/** Values are compared and stored as plain JSON, so ids and dates behave like text. */
const plain = (value: unknown): unknown =>
  value === undefined ? null : JSON.parse(JSON.stringify(value));

/**
 * Saves a revision holding every tracked field that differs between `before` and `after`.
 * Nothing is saved when nothing changed.
 */
export async function recordRevision(options: {
  modelName: RevisionModel;
  documentId: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  fields: readonly string[];
  /** No id for changes made outside the admin panel (the API). */
  actor: { id: string | null; name: string };
}): Promise<boolean> {
  const changes: Record<string, Change> = {};
  for (const field of options.fields) {
    const oldValue = plain(options.before[field]);
    const newValue = plain(options.after[field]);
    if (JSON.stringify(oldValue) !== JSON.stringify(newValue))
      changes[field] = { old: oldValue, new: newValue };
  }
  if (Object.keys(changes).length === 0) return false;

  await new Revision({
    model_name: options.modelName,
    document: options.documentId,
    actor: options.actor.id || null,
    actor_name: options.actor.name,
    changes,
  }).save();
  return true;
}

export async function countRevisions(
  modelName: RevisionModel,
  documentId: string,
): Promise<number> {
  await connectDb();
  return Revision.countDocuments({ model_name: modelName, document: documentId });
}

export interface RevisionView {
  id: string;
  author: string;
  at: string;
  changes: Record<string, Change>;
}

/** The newest 100 revisions of a document, oldest first. */
export async function listRevisions(
  modelName: RevisionModel,
  documentId: string,
): Promise<RevisionView[]> {
  await connectDb();
  const rows = await Revision.find({ model_name: modelName, document: documentId })
    .sort({ created_at: -1 })
    .limit(100)
    .lean();
  return rows.reverse().map((row) => ({
    id: String(row._id),
    author: row.actor_name,
    at: new Date(row.created_at).toISOString(),
    changes: plain(row.changes) as Record<string, Change>,
  }));
}

/**
 * Puts the fields changed by one revision back to their old values.
 * Only that change-set is undone, and the undo is itself saved as a new revision.
 */
export async function restoreRevision(options: {
  modelName: RevisionModel;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Page or Blog
  model: Model<any>;
  documentId: string;
  revisionId: string;
  fields: readonly string[];
  actor: { id: string; name: string };
}): Promise<boolean> {
  await connectDb();
  const revision = await Revision.findOne({
    _id: options.revisionId,
    model_name: options.modelName,
    document: options.documentId,
  }).lean();
  const before = await options.model.findOne({ _id: options.documentId, deleted_at: null }).lean();
  if (!revision || !before) return false;

  const update: Record<string, unknown> = {};
  for (const [field, change] of Object.entries(revision.changes as Record<string, Change>)) {
    // The slug is left alone: an old slug may now belong to another record.
    if (options.fields.includes(field) && field !== "slug") update[field] = change.old;
  }
  if (Object.keys(update).length === 0) return false;

  await options.model.updateOne(
    { _id: options.documentId },
    { $set: update },
    { runValidators: true },
  );
  const after = await options.model.findById(options.documentId).lean();
  await recordRevision({
    modelName: options.modelName,
    documentId: options.documentId,
    before,
    after,
    fields: options.fields,
    actor: options.actor,
  });
  return true;
}
