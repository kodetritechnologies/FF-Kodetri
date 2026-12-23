"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { confirmDialog, toast } from "@/lib/confirm";
import type { ReadinessCheck } from "@/lib/mobile-app/builder";
import { buildPreviewAction, buildStatusAction, cancelBuildAction, createBuildAction, deleteBuildsAction, readinessAction } from "./actions";

interface Build {
  id: string;
  type: string;
  format: string;
  appName: string;
  packageName: string;
  version: string;
  status: string;
  error: string;
  size: number;
  hasFile: boolean;
  by: string;
  created: string;
}

const KINDS = [
  { kind: "debug", label: "Debug Build (APK)", icon: "bug", hint: "For testing: install it straight on a phone." },
  { kind: "release-apk", label: "Release Build (APK)", icon: "phone", hint: "Signed release, to share or install directly." },
  { kind: "release", label: "Release Build (AAB)", icon: "rocket-takeoff", hint: "Signed bundle for Google Play." },
];

function StatusBadge({ status, error }: { status: string; error: string }) {
  if (status === "pending")
    return (
      <span className="badge text-bg-warning">
        <i className="bi bi-clock me-1" aria-hidden="true" />
        Pending
      </span>
    );
  if (status === "processing")
    return (
      <span className="badge text-bg-primary">
        <span className="spinner-border spinner-border-sm me-1" style={{ width: 10, height: 10 }} aria-hidden="true" />
        Processing
      </span>
    );
  if (status === "completed")
    return (
      <span className="badge text-bg-success">
        <i className="bi bi-check-circle-fill me-1" aria-hidden="true" />
        Success
      </span>
    );
  if (status === "cancelled") return <span className="badge text-bg-secondary">Cancelled</span>;
  return (
    <span className="badge text-bg-danger" title={error}>
      <i className="bi bi-exclamation-triangle-fill me-1" aria-hidden="true" />
      Failed
    </span>
  );
}

export function BuildsScreen({ builds: initial, page, pages, can, preview: initialPreview }: { builds: Build[]; page: number; pages: number; can: { create: boolean; delete: boolean; update: boolean }; preview: { status: string; error: string; finished: string } }) {
  const router = useRouter();
  const [builds, setBuilds] = useState(initial);
  const [preview, setPreview] = useState(initialPreview);
  const [tails, setTails] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [check, setCheck] = useState<{ kind: string; label: string; loading: boolean; checks: ReadinessCheck[]; ready: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [menu, setMenu] = useState(false);

  const live = builds.some((build) => build.status === "pending" || build.status === "processing") || preview.status === "building";
  // While something builds, its status and the end of its log refresh every few seconds.
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(async () => {
      const status = await buildStatusAction(builds.map((build) => build.id));
      const finished = status.builds.some((row) => ["completed", "failed", "cancelled"].includes(row.status) && builds.find((build) => build.id === row.id)?.status !== row.status);
      setBuilds((current) => current.map((build) => ({ ...build, ...(status.builds.find((row) => row.id === build.id) ?? {}) })));
      setTails(Object.fromEntries(status.builds.map((row) => [row.id, row.tail])));
      if (status.preview) setPreview((current) => ({ ...current, ...status.preview! }));
      if (finished) router.refresh();
    }, 4000);
    return () => clearInterval(timer);
  }, [live, builds, router]);

  const openCheck = async (kind: string, label: string) => {
    setMenu(false);
    setCheck({ kind, label, loading: true, checks: [], ready: false });
    const result = await readinessAction(kind);
    setCheck({ kind, label, loading: false, checks: result.checks, ready: result.ready });
  };
  const submit = async () => {
    if (!check) return;
    setSubmitting(true);
    const result = await createBuildAction(check.kind);
    setSubmitting(false);
    if (!result.ok) return toast("error", result.message);
    setCheck(null);
    void Swal.fire({ icon: "success", title: "Success", text: result.message, timer: 2500, showConfirmButton: false });
    router.refresh();
  };
  const showLog = async (id: string) => {
    const text = await (await fetch(`/api/admin/mobile-app/builds/${id}?log=1`)).text();
    void Swal.fire({ title: "Build log", width: 900, html: `<pre style="text-align:left;max-height:60vh;overflow:auto;font-size:12px;white-space:pre-wrap">${text.replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char]!)}</pre>` });
  };
  const remove = async (ids: string[]) => {
    if (!(await confirmDialog({ title: `Delete ${ids.length} build(s)?`, text: "The app files are deleted from the server too.", confirmText: "Delete", danger: true }))) return;
    const result = await deleteBuildsAction(ids);
    toast(result.ok ? "success" : "error", result.message);
    setSelected([]);
    router.refresh();
  };
  const cancel = async (id: string) => {
    if (!(await confirmDialog({ title: "Cancel this build?", confirmText: "Cancel build", danger: true }))) return;
    const result = await cancelBuildAction(id);
    toast(result.ok ? "success" : "error", result.message);
    router.refresh();
  };
  const startPreview = async () => {
    const result = await buildPreviewAction();
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) setPreview({ ...preview, status: "building", error: "" });
  };

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div className="d-flex align-items-center gap-2">
          <h4 className="mb-0">Release Builds</h4>
          <Link href="/admin/mobile-app" className="btn btn-sm btn-light border">
            <i className="bi bi-list me-1" aria-hidden="true" />
            All Screens
          </Link>
          <Link href="/admin/mobile-app/settings" className="btn btn-sm btn-light border">
            <i className="bi bi-gear me-1" aria-hidden="true" />
            App Settings
          </Link>
        </div>
        <div className="d-flex gap-2 position-relative">
          {can.delete && selected.length ? (
            <button type="button" className="btn btn-outline-danger" onClick={() => void remove(selected)}>
              <i className="bi bi-trash me-1" aria-hidden="true" />
              Delete ({selected.length})
            </button>
          ) : null}
          {can.create ? (
            <>
              <button type="button" className="btn btn-warning dropdown-toggle" aria-expanded={menu} onClick={() => setMenu((value) => !value)}>
                <i className="bi bi-box me-1" aria-hidden="true" />
                Generate Build
              </button>
              {menu ? (
                <div className="dropdown-menu dropdown-menu-end show" style={{ position: "absolute", right: 0, top: "100%" }}>
                  {KINDS.map((item) => (
                    <button key={item.kind} type="button" className="dropdown-item" onClick={() => void openCheck(item.kind, item.label)}>
                      <i className={`bi bi-${item.icon} me-2`} aria-hidden="true" />
                      {item.label}
                      <div className="small text-body-secondary ms-4">{item.hint}</div>
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      <div className="card mab-card mb-3">
        <div className="card-body d-flex flex-wrap align-items-center gap-3">
          <i className="bi bi-phone fs-3 mab-accent" aria-hidden="true" />
          <div className="flex-grow-1">
            <div className="fw-semibold">Editor preview</div>
            <div className="small text-body-secondary" data-testid="preview-state">
              {preview.status === "building" ? "Building the preview app for the web..." : preview.status === "ready" ? `Ready${preview.finished ? ` (built ${preview.finished})` : ""}. The screen editor shows it in the phone frame.` : preview.status === "failed" ? `The last preview build failed: ${preview.error}` : "Not built yet. Build it once to see screens live while you edit them."}
            </div>
          </div>
          {can.update ? (
            <button type="button" className="btn btn-outline-primary" disabled={preview.status === "building"} onClick={() => void startPreview()}>
              {preview.status === "building" ? (
                <>
                  <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> Building...
                </>
              ) : preview.status === "ready" ? (
                "Rebuild preview"
              ) : (
                "Build preview"
              )}
            </button>
          ) : null}
        </div>
      </div>

      <div className="card mab-card">
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th style={{ width: 36 }}>
                  <input type="checkbox" className="form-check-input" aria-label="Select all" checked={!!builds.length && selected.length === builds.length} onChange={(event) => setSelected(event.target.checked ? builds.map((build) => build.id) : [])} />
                </th>
                <th>Build Name</th>
                <th>Version</th>
                <th>Platform</th>
                <th>Build Type</th>
                <th>Status</th>
                <th>Created At</th>
                <th style={{ width: 150 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {builds.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-body-secondary py-4">
                    No records found
                  </td>
                </tr>
              ) : null}
              {builds.map((build) => (
                <tr key={build.id} data-testid="build-row">
                  <td>
                    <input type="checkbox" className="form-check-input" aria-label="Select build" checked={selected.includes(build.id)} onChange={(event) => setSelected((current) => (event.target.checked ? [...current, build.id] : current.filter((id) => id !== build.id)))} />
                  </td>
                  <td>
                    <div className="fw-semibold">{build.appName}</div>
                    <div className="small text-body-secondary">{build.packageName}</div>
                    {build.status === "processing" && tails[build.id] ? <div className="small text-body-secondary text-truncate font-monospace" style={{ maxWidth: 360 }}>{tails[build.id].trim().split("\n").at(-1)}</div> : null}
                  </td>
                  <td>
                    <span className="badge text-bg-light border">{build.version}</span>
                  </td>
                  <td>
                    <i className="bi bi-android2 text-success" title="Android" aria-label="Android" />
                  </td>
                  <td>
                    <span className={`badge ${build.type === "debug" ? "border border-info text-info" : "border border-primary text-primary"}`}>
                      {build.type.toUpperCase()} · {build.format.toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <StatusBadge status={build.status} error={build.error} />
                    {build.status === "failed" && build.error ? <div className="small text-danger mt-1" style={{ maxWidth: 260 }}>{build.error}</div> : null}
                  </td>
                  <td className="small">
                    {build.created}
                    <div className="text-body-secondary">{build.by}</div>
                  </td>
                  <td>
                    <div className="d-flex gap-1">
                      {build.status === "completed" && build.hasFile ? (
                        <a className="btn btn-sm btn-success" href={`/api/admin/mobile-app/builds/${build.id}`} title={`Download (${(build.size / 1048576).toFixed(1)} MB)`} aria-label="Download">
                          <i className="bi bi-download" aria-hidden="true" />
                        </a>
                      ) : null}
                      <button type="button" className="btn btn-sm btn-outline-secondary" title="Build log" aria-label="Build log" onClick={() => void showLog(build.id)}>
                        <i className="bi bi-terminal" aria-hidden="true" />
                      </button>
                      {can.create && (build.status === "pending" || build.status === "processing") ? (
                        <button type="button" className="btn btn-sm btn-outline-warning" title="Cancel build" aria-label="Cancel build" onClick={() => void cancel(build.id)}>
                          <i className="bi bi-x-circle" aria-hidden="true" />
                        </button>
                      ) : null}
                      {can.delete && build.status !== "pending" && build.status !== "processing" ? (
                        <button type="button" className="btn btn-sm btn-outline-danger" title="Delete Build" aria-label="Delete Build" onClick={() => void remove([build.id])}>
                          <i className="bi bi-trash" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 ? (
          <div className="card-footer bg-transparent d-flex justify-content-end gap-2">
            {page > 1 ? <Link className="btn btn-sm btn-light border" href={`?page=${page - 1}`}>Previous</Link> : null}
            <span className="small align-self-center">
              Page {page} of {pages}
            </span>
            {page < pages ? <Link className="btn btn-sm btn-light border" href={`?page=${page + 1}`}>Next</Link> : null}
          </div>
        ) : null}
      </div>

      {check ? (
        <div className="modal-backdrop-lite" role="dialog" aria-modal="true" aria-label="Build Readiness Check" onKeyDown={(event) => event.key === "Escape" && setCheck(null)}>
          <div className="modal-dialog w-100" style={{ maxWidth: 560, margin: 0 }}>
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  <i className="bi bi-shield-check me-2 mab-accent" aria-hidden="true" />
                  Build Readiness Check
                </h5>
                <button type="button" className="btn-close" aria-label="Close" onClick={() => setCheck(null)} />
              </div>
              <div className="modal-body">
                <div className="small text-body-secondary mb-3">{check.label}</div>
                {check.loading ? (
                  <div className="text-center py-4">
                    <span className="spinner-border" aria-hidden="true" />
                    <div className="small mt-2">Checking your app settings...</div>
                  </div>
                ) : (
                  <ul className="list-unstyled mb-0" data-testid="readiness">
                    {check.checks.map((item) => (
                      <li key={item.key} className="d-flex gap-2 mb-2" data-check={item.key} data-ok={item.ok ? "1" : "0"}>
                        <i className={`bi ${item.ok ? "bi-check-circle-fill text-success" : item.optional ? "bi-exclamation-circle-fill text-warning" : "bi-x-circle-fill text-danger"}`} aria-hidden="true" />
                        <div>
                          <div className="fw-semibold">
                            {item.label}
                            {item.optional ? <span className="badge text-bg-light border ms-1 fw-normal">optional</span> : null}
                          </div>
                          <div className="small text-body-secondary text-break">{item.message}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="modal-footer">
                <Link href="/admin/mobile-app/settings" className="btn btn-outline-secondary">
                  Fix in Settings
                </Link>
                <button type="button" className="btn btn-primary" disabled={check.loading || !check.ready || submitting} onClick={() => void submit()}>
                  {submitting ? "Processing..." : "Submit Build"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
