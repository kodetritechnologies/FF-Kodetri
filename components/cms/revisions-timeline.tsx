"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { confirmDialog } from "@/lib/confirm";

interface Change {
  old: unknown;
  new: unknown;
}

export interface RevisionView {
  id: string;
  author: string;
  /** Already formatted for display. */
  at: string;
  changes: Record<string, Change>;
}

const titleCase = (field: string) => field.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

/** Turns a stored value into lines of text that can be compared. */
function toLines(value: unknown, names: Record<string, string>): string[] {
  if (value === null || value === undefined || value === "") return [];
  if (Array.isArray(value)) return value.map((item) => names[String(item)] ?? String(item));
  if (typeof value === "boolean") return [value ? "Yes" : "No"];
  if (typeof value === "object") return JSON.stringify(value, null, 2).split("\n");
  const text = String(value);
  if (names[text]) return [names[text]];
  // Break HTML into one block per line so a small edit does not mark the whole text.
  return text
    .replace(/<\/(p|h[1-6]|li|blockquote|div|pre)>/gi, "</$1>\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Line diff by longest common subsequence: which lines were removed, added or kept. */
function diffLines(before: string[], after: string[]): Array<{ kind: "same" | "removed" | "added"; text: string }> {
  const rows = before.length;
  const cols = after.length;
  const table: number[][] = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(0));
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = cols - 1; j >= 0; j--) {
      table[i][j] = before[i] === after[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out: Array<{ kind: "same" | "removed" | "added"; text: string }> = [];
  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (before[i] === after[j]) {
      out.push({ kind: "same", text: before[i] });
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      out.push({ kind: "removed", text: before[i++] });
    } else {
      out.push({ kind: "added", text: after[j++] });
    }
  }
  while (i < rows) out.push({ kind: "removed", text: before[i++] });
  while (j < cols) out.push({ kind: "added", text: after[j++] });
  return out;
}

export function RevisionsTimeline({
  title,
  slug,
  backHref,
  revisions,
  names,
  imageUrls,
  canRestore,
  restore,
}: {
  title: string;
  slug: string;
  backHref: string;
  revisions: RevisionView[];
  /** Readable names for ids that appear in changes (statuses, categories, tags). */
  names: Record<string, string>;
  /** File id → image URL, for featured image changes. */
  imageUrls: Record<string, string>;
  canRestore: boolean;
  restore: (revisionId: string) => Promise<{ ok: boolean; message: string }>;
}) {
  const [index, setIndex] = useState(Math.max(0, revisions.length - 1));
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const current = revisions[index];

  async function onRestore() {
    if (!current) return;
    const yes = await confirmDialog({
      title: "Are you sure?",
      text: "This will restore the content to the selected version.",
      confirmText: "Yes, restore it!",
    });
    if (!yes) return;
    setError("");
    startTransition(async () => {
      // On success the action redirects back to the edit screen.
      const result = await restore(current.id).catch(() => null);
      if (result && !result.ok) setError(result.message);
    });
  }

  return (
    <>
      <div className="page-bar">
        <div className="d-flex align-items-center gap-3">
          <Link href={backHref} className="btn btn-light border" aria-label="Back to edit" title="Back">
            <i className="bi bi-arrow-left-square" aria-hidden="true" />
          </Link>
          <div>
            <h1 className="page-title">{title}</h1>
            <div className="text-body-secondary small">/{slug}</div>
          </div>
        </div>
      </div>

      {error ? (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      ) : null}

      {!current ? (
        <div className="card">
          <div className="card-body text-center text-body-secondary py-5">No revisions yet. A revision is saved each time this record is changed.</div>
        </div>
      ) : (
        <>
          <div className="card mb-3">
            <div className="card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                Last Updated By <strong>{current.author}</strong> ({current.at})
              </div>
              {canRestore ? (
                <button type="button" className="btn btn-primary" disabled={pending} onClick={onRestore}>
                  {pending ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : null}
                  Restore This Version
                </button>
              ) : null}
            </div>
            <div className="card-footer bg-white d-flex align-items-center gap-3">
              <button type="button" className="btn btn-sm btn-outline-primary" disabled={index === 0} onClick={() => setIndex(index - 1)}>
                Previous
              </button>
              <input
                type="range"
                className="form-range flex-grow-1"
                min={0}
                max={revisions.length - 1}
                step={1}
                value={index}
                aria-label="Revision"
                aria-valuetext={`Revision ${index + 1} of ${revisions.length}, updated by ${current.author} on ${current.at}`}
                onChange={(event) => setIndex(Number(event.target.value))}
              />
              <button type="button" className="btn btn-sm btn-outline-primary" disabled={index === revisions.length - 1} onClick={() => setIndex(index + 1)}>
                Next
              </button>
              <span className="text-body-secondary small text-nowrap">
                {index + 1} of {revisions.length}
              </span>
            </div>
          </div>

          <div className="card">
            <div className="table-responsive">
              <table className="table mb-0" style={{ tableLayout: "fixed" }}>
                <thead>
                  <tr>
                    <th style={{ width: "50%" }}>Previous</th>
                    <th style={{ width: "50%" }}>Current</th>
                  </tr>
                </thead>
                {Object.entries(current.changes).map(([field, change]) => (
                  <tbody key={field}>
                    <tr>
                      <td colSpan={2} className="bg-body-tertiary fw-semibold">
                        {titleCase(field)}
                      </td>
                    </tr>
                    {field === "featured_image" ? (
                      <tr>
                        {[change.old, change.new].map((value, side) => {
                          const url = value ? imageUrls[String(value)] : undefined;
                          return (
                            <td key={side}>
                              {url ? (
                                // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
                                <img src={url} alt="" width={90} height={90} className="rounded border" style={{ objectFit: "cover" }} />
                              ) : (
                                <span className="text-body-secondary">{value ? "Image no longer available" : side === 0 ? "No image" : "Image Removed"}</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ) : (
                      diffLines(toLines(change.old, names), toLines(change.new, names)).map((line, row) => (
                        <tr key={row}>
                          <td className={`text-break ${line.kind === "removed" ? "table-danger" : ""}`}>
                            {line.kind === "added" ? "" : `${line.kind === "removed" ? "- " : ""}${line.text}`}
                          </td>
                          <td className={`text-break ${line.kind === "added" ? "table-success" : ""}`}>
                            {line.kind === "removed" ? "" : `${line.kind === "added" ? "+ " : ""}${line.text}`}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                ))}
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}
