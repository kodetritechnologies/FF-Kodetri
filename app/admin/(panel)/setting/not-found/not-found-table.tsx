"use client";

import { useRouter } from "next/navigation";
import Swal from "sweetalert2";
import { confirmDialog, toast } from "@/lib/confirm";
import { clearNotFoundAction, redirectNotFoundAction } from "./actions";

type Row = { path: string; hits: number; botHits: number; referrer: string; lastSeen: string; firstSeen: string };

export function NotFoundTable({ rows, canManage }: { rows: Row[]; canManage: boolean }) {
  const router = useRouter();

  async function redirect(path: string) {
    const answer = await Swal.fire({
      title: "Create Redirect",
      html: `<div class="text-start small mb-2">Send visitors of <code>${path.replace(/</g, "&lt;")}</code> to:</div><input id="sw-target" class="swal2-input m-0 w-100" placeholder="/new-page or https://…"><select id="sw-type" class="swal2-select m-0 mt-2 w-100"><option value="301">301 (Permanent)</option><option value="302">302 (Temporary)</option></select>`,
      showCancelButton: true,
      confirmButtonText: "Save Redirect",
      confirmButtonColor: "#1c4179",
      focusConfirm: false,
      preConfirm: () => {
        const target = (document.getElementById("sw-target") as HTMLInputElement).value.trim();
        if (!target) {
          Swal.showValidationMessage("Enter where to send visitors");
          return false;
        }
        return { target, type: (document.getElementById("sw-type") as HTMLSelectElement).value as "301" | "302" };
      },
    });
    if (!answer.isConfirmed || !answer.value) return;
    const result = await redirectNotFoundAction(path, answer.value.target, answer.value.type);
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) router.refresh();
  }

  async function remove(paths: string[] | "all") {
    if (paths === "all" && !(await confirmDialog({ title: "Clear the list?", text: "All recorded addresses are removed. New ones are recorded again as visitors meet them.", confirmText: "Yes, clear", danger: true }))) return;
    const result = await clearNotFoundAction(paths);
    toast(result.ok ? "success" : "error", result.message);
    router.refresh();
  }

  return (
    <div className="card">
      <div className="card-header bg-white d-flex align-items-center">
        <span className="fw-semibold">Missing addresses ({rows.length})</span>
        {canManage && rows.length ? (
          <button type="button" className="btn btn-sm btn-outline-danger ms-auto" onClick={() => void remove("all")}>
            Clear list
          </button>
        ) : null}
      </div>
      <div className="table-responsive">
        <table className="table align-middle mb-0">
          <thead>
            <tr>
              <th>Address</th>
              <th>Visitors</th>
              <th>Search engines</th>
              <th>Came from</th>
              <th>Last seen</th>
              {canManage ? <th /> : null}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-body-secondary py-4">
                  No missing pages recorded. Good!
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.path}>
                  <td className="font-monospace small text-break">{row.path}</td>
                  <td>{row.hits}</td>
                  <td>{row.botHits}</td>
                  <td className="small text-break">{row.referrer || <span className="text-body-secondary">Typed or unknown</span>}</td>
                  <td className="small text-nowrap" title={`First seen ${row.firstSeen}`}>
                    {row.lastSeen}
                  </td>
                  {canManage ? (
                    <td className="text-end text-nowrap">
                      <button type="button" className="btn btn-sm btn-primary me-1" onClick={() => void redirect(row.path)}>
                        <i className="bi bi-signpost-2 me-1" aria-hidden="true" /> Create Redirect
                      </button>
                      <button type="button" className="btn btn-sm btn-ghost-secondary" title="Ignore" aria-label={`Ignore ${row.path}`} onClick={() => void remove([row.path])}>
                        <i className="bi bi-x-lg" aria-hidden="true" />
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
