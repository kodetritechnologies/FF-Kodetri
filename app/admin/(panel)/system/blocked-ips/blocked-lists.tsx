"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { BlockedIp } from "@/lib/blocked-ips";
import { confirmDialog, toast } from "@/lib/confirm";
import type { LimitedEntry } from "@/lib/security/rate-limit";
import { blockIpAction, unblockIpAction, unblockLimitAction } from "./actions";
import { limitLabel } from "./labels";

function remaining(ms: number): string {
  if (ms <= 0) return "Expired";
  const seconds = Math.ceil(ms / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  return minutes ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}

export function BlockedLists({ limited, manual, canManage, ownIp, now: serverNow }: { limited: LimitedEntry[]; manual: BlockedIp[]; canManage: boolean; ownIp: string; now: number }) {
  const router = useRouter();
  const [now, setNow] = useState(serverNow);
  const [ip, setIp] = useState("");
  const [reason, setReason] = useState("");
  const [duration, setDuration] = useState("1d");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  // The countdowns move every second, starting from the server's clock.
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setNow(serverNow + (Date.now() - started)), 1000);
    return () => clearInterval(timer);
  }, [serverNow]);

  const run = async (work: () => Promise<{ ok: boolean; message: string; errors?: Record<string, string> }>) => {
    setBusy(true);
    const result = await work().catch(() => ({ ok: false, message: "Something went wrong. Please try again.", errors: undefined }));
    setBusy(false);
    setErrors(result.errors ?? {});
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) router.refresh();
    return result.ok;
  };

  const active = limited.filter((row) => row.until > now);

  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">Blocked IPs</h1>
          <div className="small text-body-secondary">
            Addresses and accounts stopped by the request limits, and addresses you block yourself. Your address: <code data-testid="own-ip">{ownIp}</code>
          </div>
        </div>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => router.refresh()}>
          <i className="bi bi-arrow-clockwise me-1" aria-hidden="true" />
          Refresh
        </button>
      </div>

      <div className="card mb-4">
        <div className="card-header bg-white fw-semibold">
          <i className="bi bi-speedometer2 me-2" aria-hidden="true" />
          Stopped by the request limits <span className="badge bg-secondary ms-1">{active.length}</span>
        </div>
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th>IP Address / Account</th>
                <th>Limit</th>
                <th>Refused</th>
                <th>Remaining Time</th>
                <th>Status</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {active.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-body-secondary py-4">
                    Nobody is blocked by a limit right now.
                  </td>
                </tr>
              ) : (
                active.map((row) => (
                  <tr key={`${row.scope}:${row.identifier}`} data-testid="limited-row">
                    <td>
                      <code className="text-body">{row.identifier}</code>
                    </td>
                    <td>{limitLabel(row.scope)}</td>
                    <td>{row.refused}×</td>
                    <td>{remaining(row.until - now)}</td>
                    <td>
                      <span className="badge bg-danger-subtle text-danger">Blocked</span>
                    </td>
                    <td className="text-end">
                      {canManage ? (
                        <button type="button" className="btn btn-sm btn-outline-success" disabled={busy} onClick={() => void run(() => unblockLimitAction(row.scope, row.identifier))}>
                          Unblock
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header bg-white fw-semibold">
          <i className="bi bi-slash-circle me-2" aria-hidden="true" />
          Blocked by hand <span className="badge bg-secondary ms-1">{manual.length}</span>
        </div>
        {canManage ? (
          <form
            className="card-body border-bottom"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await run(() => blockIpAction({ ip, reason, duration }))) {
                setIp("");
                setReason("");
              }
            }}
          >
            <div className="row g-2 align-items-start">
              <div className="col-md-3">
                <label htmlFor="block-ip" className="form-label small fw-semibold">
                  IP Address
                </label>
                <input id="block-ip" className={`form-control ${errors.ip ? "is-invalid" : ""}`} placeholder="e.g. 203.0.113.7" value={ip} onChange={(event) => setIp(event.target.value)} required />
                {errors.ip ? <div className="invalid-feedback">{errors.ip}</div> : null}
              </div>
              <div className="col-md-4">
                <label htmlFor="block-reason" className="form-label small fw-semibold">
                  Reason <span className="text-body-secondary fw-normal">(optional)</span>
                </label>
                <input id="block-reason" className="form-control" maxLength={200} placeholder="e.g. spam form posts" value={reason} onChange={(event) => setReason(event.target.value)} />
              </div>
              <div className="col-md-3">
                <label htmlFor="block-duration" className="form-label small fw-semibold">
                  Block for
                </label>
                <select id="block-duration" className="form-select" value={duration} onChange={(event) => setDuration(event.target.value)}>
                  <option value="1h">1 hour</option>
                  <option value="1d">1 day</option>
                  <option value="7d">7 days</option>
                  <option value="30d">30 days</option>
                  <option value="forever">Until unblocked</option>
                </select>
              </div>
              <div className="col-md-2 d-grid">
                <label className="form-label small d-none d-md-block">&nbsp;</label>
                <button type="submit" className="btn btn-danger" disabled={busy}>
                  <i className="bi bi-slash-circle me-1" aria-hidden="true" />
                  Block IP
                </button>
              </div>
            </div>
            <div className="form-text">A blocked address gets &quot;Access denied&quot; on the website, the admin panel and the API.</div>
          </form>
        ) : null}
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th>IP Address</th>
                <th>Reason</th>
                <th>Remaining Time</th>
                <th>Blocked By</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {manual.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-body-secondary py-4">
                    No address is blocked by hand.
                  </td>
                </tr>
              ) : (
                manual.map((row) => (
                  <tr key={row.ip} data-testid="manual-row">
                    <td>
                      <code className="text-body">{row.ip}</code>
                    </td>
                    <td>{row.reason || <span className="text-body-secondary">—</span>}</td>
                    <td>{row.until === null ? <span className="badge bg-dark">Until unblocked</span> : remaining(row.until - now)}</td>
                    <td className="small">{row.by}</td>
                    <td className="text-end">
                      {canManage ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-success"
                          disabled={busy}
                          onClick={async () => {
                            if (await confirmDialog({ title: `Unblock ${row.ip}?`, text: "Requests from this address are let through again.", confirmText: "Yes, unblock" })) void run(() => unblockIpAction(row.ip));
                          }}
                        >
                          Unblock
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
