"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "@/lib/confirm";
import type { JobsOverview } from "@/lib/jobs/overview";
import { jobsOverviewAction, retryJobAction, runTaskNowAction } from "./actions";

const BADGE: Record<string, string> = { queued: "bg-info text-dark", running: "bg-primary", done: "bg-success", failed: "bg-danger" };
const LABEL: Record<string, string> = { queued: "Waiting", running: "Running", done: "Completed", failed: "Failed" };

/** Background Jobs: queue counts, scheduled tasks and the newest jobs, refreshed every 5 seconds. */
export function JobsScreen({ initial, canManage, timezone }: { initial: JobsOverview; canManage: boolean; timezone: string }) {
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState("");
  const time = (iso: string) =>
    iso ? new Intl.DateTimeFormat("en-GB", { timeZone: timezone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(iso)) : "—";

  const load = useCallback(async (filter: string) => {
    const next = await jobsOverviewAction(filter).catch(() => null);
    if (next) setData(next);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && void load(status), 5000);
    return () => clearInterval(timer);
  }, [load, status]);

  async function runNow(key: string) {
    setBusy(key);
    const result = await runTaskNowAction(key);
    setBusy("");
    toast(result.ok ? "success" : "error", result.message || (result.ok ? "Done" : "Failed"));
    void load(status);
  }

  async function retry(id: string) {
    const result = await retryJobAction(id);
    toast(result.ok ? "success" : "error", result.message);
    void load(status);
  }

  const cards = [
    { key: "running", label: "Active Jobs", icon: "play-circle", color: "#321fdb" },
    { key: "queued", label: "Waiting", icon: "hourglass-split", color: "#0ea5e9" },
    { key: "failed", label: "Failed", icon: "x-octagon", color: "#ef4444" },
    { key: "done", label: "Completed (24 h)", icon: "check2-circle", color: "#2eb85c" },
  ] as const;

  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">Background Jobs</h1>
          <div className="small text-body-secondary">Work done outside the page you are on: notifications, campaigns and scheduled tasks. Updates every 5 seconds.</div>
        </div>
      </div>
      <div className="row g-3 mb-3">
        {cards.map((card) => (
          <div key={card.key} className="col-sm-6 col-xl-3">
            <button type="button" className={`card h-100 w-100 text-start ${status === card.key ? "border-primary" : ""}`} onClick={() => { const next = status === card.key ? "" : card.key; setStatus(next); void load(next); }}>
              <div className="card-body d-flex align-items-center gap-3">
                <div className="an-stat-icon" style={{ background: `${card.color}1a`, color: card.color }}>
                  <i className={`bi bi-${card.icon}`} aria-hidden="true" />
                </div>
                <div>
                  <div className="small text-body-secondary fw-semibold">{card.label}</div>
                  <div className="fs-3 fw-bold lh-1" data-testid={`count-${card.key}`}>
                    {data.counts[card.key]}
                  </div>
                </div>
              </div>
            </button>
          </div>
        ))}
      </div>

      <div className="card mb-3">
        <div className="card-header bg-white fw-semibold">Scheduled Tasks</div>
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th>Task</th>
                <th>Schedule</th>
                <th>Last run</th>
                <th>Result</th>
                <th>Next run</th>
                {canManage ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {data.tasks.map((task) => (
                <tr key={task.key}>
                  <td className="fw-semibold">{task.name}</td>
                  <td className="small">{task.schedule}</td>
                  <td className="small">
                    {time(task.lastRun)}
                    {task.lastRun ? <div className="text-body-secondary">{task.duration} ms · {task.runs} run(s)</div> : null}
                  </td>
                  <td className="small">
                    {task.running ? <span className="badge bg-primary">Running</span> : task.lastStatus ? <span className={`badge ${task.lastStatus === "ok" ? "bg-success" : "bg-danger"}`}>{task.lastStatus === "ok" ? "OK" : "Failed"}</span> : <span className="text-body-secondary">Not run yet</span>}
                    {task.lastMessage ? <div className="text-body-secondary text-break">{task.lastMessage}</div> : null}
                  </td>
                  <td className="small">{time(task.nextRun)}</td>
                  {canManage ? (
                    <td className="text-end">
                      <button type="button" className="btn btn-sm btn-outline-primary" disabled={busy === task.key || task.running} onClick={() => void runNow(task.key)}>
                        {busy === task.key ? <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> : <i className="bi bi-play me-1" aria-hidden="true" />}
                        Run now
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header bg-white fw-semibold d-flex align-items-center">
          Recent Jobs{status ? ` · ${LABEL[status]}` : ""}
          {status ? (
            <button type="button" className="btn btn-link btn-sm ms-auto" onClick={() => { setStatus(""); void load(""); }}>
              Show all
            </button>
          ) : null}
        </div>
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th>Job</th>
                <th>Status</th>
                <th>Tries</th>
                <th>Queued</th>
                <th>Finished</th>
                {canManage ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {data.jobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-body-secondary py-4">
                    Waiting for jobs...
                  </td>
                </tr>
              ) : (
                data.jobs.map((job) => (
                  <tr key={job.id}>
                    <td>
                      <div className="fw-semibold small text-break">{job.label}</div>
                      <div className="small text-body-secondary">
                        <code>{job.name}</code>
                        {job.result ? ` · ${job.result}` : ""}
                      </div>
                      {job.error ? <div className="small text-danger text-break">{job.error}</div> : null}
                    </td>
                    <td>
                      <span className={`badge ${BADGE[job.status]}`}>{LABEL[job.status]}</span>
                      {job.status === "queued" && job.attempts > 0 ? <div className="small text-body-secondary">next try {time(job.runAt)}</div> : null}
                    </td>
                    <td className="small">
                      {job.attempts} / {job.maxAttempts}
                    </td>
                    <td className="small">{time(job.created)}</td>
                    <td className="small">{time(job.finished)}</td>
                    {canManage ? (
                      <td className="text-end">
                        {job.status === "failed" ? (
                          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => void retry(job.id)}>
                            <i className="bi bi-arrow-clockwise me-1" aria-hidden="true" /> Retry
                          </button>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="small text-body-secondary">Jobs are kept for 30 days. A failed job is tried again 3 times, waiting longer each time (30 s, 2 min, 8 min).</p>
    </>
  );
}
