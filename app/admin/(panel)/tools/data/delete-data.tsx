"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmDialog, toast } from "@/lib/confirm";
import { deleteDataAction, forgetDeletedAction, restoreDeletedAction } from "./actions";

interface Backup {
  id: string;
  sections: string[];
  counts: Record<string, number>;
  by: string;
  at: string;
  bytes: number;
  restored_at: string | null;
  restored_by: string;
  /** "at" written out on the server in the website's time zone (the same text on server and browser). */
  when: string;
}

/** Data Management → Delete Data, and the backups kept from earlier deletes (restore, download, remove). */
export function DeleteData({ sections, backups, canDelete, canRestore }: { sections: Array<{ key: string; label: string }>; backups: Backup[]; canDelete: boolean; canRestore: boolean }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<string[]>([]);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState("");
  const label = (key: string) => sections.find((section) => section.key === key)?.label ?? key;

  async function run(key: string, work: () => Promise<{ ok: boolean; message: string }>) {
    setBusy(key);
    const result = await work().catch(() => ({ ok: false, message: "Something went wrong." }));
    setBusy("");
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) router.refresh();
    return result.ok;
  }

  return (
    <div className="row g-3 mt-1">
      {canDelete ? (
        <div className="col-lg-7">
          <div className="card border-danger-subtle h-100" data-testid="delete-data">
            <div className="card-header bg-white">
              <div className="fw-semibold text-danger">
                <i className="bi bi-trash3 me-2" aria-hidden="true" />
                Delete Data
              </div>
              <div className="small text-body-secondary">Removes everything in the chosen sections, trash included. A backup is kept first, so it can be restored below.</div>
            </div>
            <div className="card-body">
              <div className="d-flex flex-wrap gap-3 mb-3">
                {sections.map((section) => (
                  <div className="form-check" key={section.key}>
                    <input
                      id={`del-${section.key}`}
                      type="checkbox"
                      className="form-check-input"
                      checked={chosen.includes(section.key)}
                      onChange={(event) => setChosen((list) => (event.target.checked ? [...list, section.key] : list.filter((item) => item !== section.key)))}
                    />
                    <label htmlFor={`del-${section.key}`} className="form-check-label">
                      {section.label}
                    </label>
                  </div>
                ))}
              </div>
              <label htmlFor="del-confirm" className="form-label small">
                Type <strong>DELETE</strong> to confirm
              </label>
              <input id="del-confirm" className="form-control" style={{ maxWidth: 240 }} value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="off" />
            </div>
            <div className="card-footer bg-white">
              <button
                type="button"
                className="btn btn-danger text-white"
                disabled={!chosen.length || confirm.trim() !== "DELETE" || busy !== ""}
                onClick={async () => {
                  const sure = await confirmDialog({ title: "Delete this data?", text: `${chosen.map(label).join(", ")} will be removed from the website. A backup is kept.`, confirmText: "Yes, delete", danger: true });
                  if (!sure) return;
                  if (await run("delete", () => deleteDataAction(chosen, confirm))) {
                    setChosen([]);
                    setConfirm("");
                  }
                }}
              >
                {busy === "delete" ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : null}
                Delete Data
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div className={canDelete ? "col-lg-5" : "col-12"}>
        <div className="card h-100">
          <div className="card-header bg-white fw-semibold">
            <i className="bi bi-arrow-counterclockwise me-2 text-primary" aria-hidden="true" />
            Deleted Data Backups
          </div>
          <ul className="list-group list-group-flush" data-testid="deleted-backups">
            {backups.map((row) => (
              <li key={row.id} className="list-group-item small">
                <div className="d-flex justify-content-between gap-2">
                  <span className="fw-semibold">{row.sections.map(label).join(", ")}</span>
                  <span className="text-body-secondary text-nowrap">{row.when}</span>
                </div>
                <div className="text-body-secondary">
                  {Object.entries(row.counts)
                    .filter(([, value]) => value)
                    .map(([key, value]) => `${value} ${key}`)
                    .join(", ") || "Nothing was deleted"}{" "}
                  · by {row.by} · {(row.bytes / 1024).toFixed(0)} KB
                  {row.restored_at ? ` · restored by ${row.restored_by}` : ""}
                </div>
                <div className="d-flex gap-3 mt-1">
                  {canRestore ? (
                    <button type="button" className="btn btn-link btn-sm p-0" disabled={busy !== ""} onClick={async () => (await confirmDialog({ title: "Restore this data?", text: "Items that exist again are skipped.", confirmText: "Yes, restore" })) && run(row.id, () => restoreDeletedAction(row.id))}>
                      {busy === row.id ? "Restoring..." : "Restore"}
                    </button>
                  ) : null}
                  <a href={`/api/admin/tools/deleted?id=${row.id}`} className="small" download>
                    Download
                  </a>
                  {canDelete ? (
                    <button type="button" className="btn btn-link btn-sm p-0 text-danger" disabled={busy !== ""} onClick={async () => (await confirmDialog({ title: "Remove this backup for good?", confirmText: "Yes, remove", danger: true })) && run(`f${row.id}`, () => forgetDeletedAction(row.id))}>
                      Remove
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
            {!backups.length ? <li className="list-group-item small text-body-secondary">No deleted data yet.</li> : null}
          </ul>
        </div>
      </div>
    </div>
  );
}
