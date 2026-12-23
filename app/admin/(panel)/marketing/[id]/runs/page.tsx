import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { getSite } from "@/lib/site";
import { Campaign } from "@/models/Campaign";
import { CampaignRun } from "@/models/CampaignRun";

export const metadata: Metadata = { title: "Sent History" };
export const dynamic = "force-dynamic";

const REASON: Record<string, string> = { manual: "Sent by hand", schedule: "Scheduled", trigger: "Triggered" };

function Totals({ value }: { value?: { sent?: number; failed?: number; skipped?: number } | null }) {
  if (!value || !(value.sent || value.failed || value.skipped)) return <span className="text-body-secondary">—</span>;
  return (
    <span className="small">
      <span className="text-success fw-semibold">{value.sent} sent</span>
      {value.failed ? <span className="text-danger"> · {value.failed} failed</span> : null}
      {value.skipped ? <span className="text-body-secondary"> · {value.skipped} skipped</span> : null}
    </span>
  );
}

export default async function CampaignRunsPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("Marketing", "view");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const campaign = await Campaign.findById(id).lean();
  if (!campaign) notFound();
  const [runs, site] = await Promise.all([CampaignRun.find({ campaign: id }).sort({ started_at: -1 }).limit(200).lean(), getSite()]);
  return (
    <>
      <div className="page-bar">
        <div className="d-flex align-items-center gap-3">
          <Link href={`/admin/marketing/${id}/edit`} className="btn btn-light border" aria-label="Back to campaign" title="Back">
            <i className="bi bi-arrow-left-square" aria-hidden="true" />
          </Link>
          <div>
            <h1 className="page-title mb-0">Sent History</h1>
            <div className="small text-body-secondary">{campaign.name}</div>
          </div>
        </div>
      </div>
      <div className="card">
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th>When</th>
                <th>Why</th>
                <th>Recipients</th>
                <th>Email</th>
                <th>SMS</th>
                <th>WhatsApp</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {runs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-body-secondary py-4">
                    This campaign has not been sent yet.
                  </td>
                </tr>
              ) : (
                runs.map((run) => (
                  <tr key={String(run._id)}>
                    <td className="small text-nowrap">{formatDateTime(run.started_at, site?.timezone)}</td>
                    <td className="small">
                      {REASON[run.reason] ?? run.reason}
                      {run.actor_name && run.reason === "manual" ? <div className="text-body-secondary">{run.actor_name}</div> : null}
                    </td>
                    <td>{run.recipients}</td>
                    <td>
                      <Totals value={run.email} />
                    </td>
                    <td>
                      <Totals value={run.sms} />
                    </td>
                    <td>
                      <Totals value={run.whatsapp} />
                    </td>
                    <td>
                      <span className={`badge ${run.status === "completed" ? "bg-success" : run.status === "failed" ? "bg-danger" : "bg-info text-dark"}`}>{run.status === "running" ? "Sending" : run.status === "completed" ? "Completed" : "Failed"}</span>
                      {run.errors?.length ? (
                        <details className="small mt-1">
                          <summary className="text-danger">{run.errors.length} message(s)</summary>
                          <ul className="ps-3 mb-0">
                            {run.errors.slice(0, 50).map((line, index) => (
                              <li key={index}>{line}</li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="small text-body-secondary mt-2">History is kept for a year. Skipped: no email or phone number for that channel, or the person unsubscribed.</p>
    </>
  );
}
