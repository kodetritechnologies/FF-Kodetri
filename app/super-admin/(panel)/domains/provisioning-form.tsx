"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/confirm";
import type { DomainProvisioningView } from "@/lib/platform/vercel-domains";
import { saveSuperDomainProvisioningAction } from "../settings-actions";

export function DomainProvisioningForm({ view }: { view: DomainProvisioningView }) {
  const router = useRouter();
  const [vercelEnabled, setVercelEnabled] = useState(view.vercelEnabled);
  const [vercelToken, setVercelToken] = useState("");
  const [vercelProjectId, setVercelProjectId] = useState(view.vercelProjectId);
  const [vercelTeamId, setVercelTeamId] = useState(view.vercelTeamId);
  const [defaultIpv4, setDefaultIpv4] = useState(view.defaultIpv4);
  const [defaultCname, setDefaultCname] = useState(view.defaultCname);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    const res = await saveSuperDomainProvisioningAction({
      vercelEnabled,
      vercelToken,
      vercelProjectId,
      vercelTeamId,
      defaultIpv4,
      defaultCname,
    }).catch(() => ({ ok: false, message: "Could not reach server. Try again.", errors: undefined }));
    setSaving(false);
    setErrors(res.errors ?? {});
    if (res.ok) {
      setVercelToken("");
      toast("success", res.message);
      router.refresh();
    } else {
      toast("error", res.message);
    }
  }

  return (
    <form className="card mb-4" onSubmit={submit} noValidate>
      <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div>
          <h6 className="mb-0">Auto-Provisioning &amp; DNS Targets (Vercel / VPS)</h6>
          <div className="small text-body-secondary">
            Enable Vercel Project Domains API so when any Website Admin adds a GoDaddy/Hostinger domain under{" "}
            <code>/admin/domains</code>, it is automatically added to your Vercel project with automatic SSL.
          </div>
        </div>
        <span
          className={`badge ${
            view.effectiveActive
              ? "bg-success"
              : "bg-secondary"
          }`}
        >
          {view.source === "super_admin"
            ? "Vercel Auto-SSL: Active (Super Admin)"
            : view.source === "env"
              ? "Vercel Auto-SSL: Active (.env)"
              : "Vercel Auto-SSL: Off"}
        </span>
      </div>

      <div className="card-body">
        <div className="form-check form-switch mb-3">
          <input
            id="vercel-domain-enable"
            className="form-check-input"
            type="checkbox"
            role="switch"
            checked={vercelEnabled}
            onChange={(event) => setVercelEnabled(event.target.checked)}
          />
          <label className="form-check-label fw-semibold" htmlFor="vercel-domain-enable">
            Automatically sync tenant custom domains with Vercel Project Domains API
          </label>
        </div>

        <div className="row g-3">
          <div className="col-md-4">
            <label htmlFor="vercel-project-id" className="form-label small">
              Vercel Project ID or Name {vercelEnabled ? <span className="text-danger">*</span> : null}
            </label>
            <input
              id="vercel-project-id"
              type="text"
              className={`form-control form-control-sm ${errors.vercelProjectId ? "is-invalid" : ""}`}
              placeholder="e.g., prj_xxxx or ff-kodetri"
              value={vercelProjectId}
              disabled={!vercelEnabled}
              onChange={(event) => setVercelProjectId(event.target.value)}
            />
            {errors.vercelProjectId ? (
              <div className="invalid-feedback">{errors.vercelProjectId}</div>
            ) : null}
          </div>

          <div className="col-md-4">
            <label htmlFor="vercel-api-token" className="form-label small">
              Vercel API Token {vercelEnabled ? <span className="text-danger">*</span> : null}
            </label>
            <input
              id="vercel-api-token"
              type="password"
              autoComplete="new-password"
              className={`form-control form-control-sm ${errors.vercelToken ? "is-invalid" : ""}`}
              placeholder={view.hasSavedToken ? "Saved — leave empty to keep" : "Paste Vercel token"}
              value={vercelToken}
              disabled={!vercelEnabled}
              onChange={(event) => setVercelToken(event.target.value)}
            />
            {errors.vercelToken ? <div className="invalid-feedback">{errors.vercelToken}</div> : null}
          </div>

          <div className="col-md-4">
            <label htmlFor="vercel-team-id" className="form-label small">
              Vercel Team ID / Slug (Optional)
            </label>
            <input
              id="vercel-team-id"
              type="text"
              className="form-control form-control-sm"
              placeholder="e.g., team_xxxx or my-team"
              value={vercelTeamId}
              disabled={!vercelEnabled}
              onChange={(event) => setVercelTeamId(event.target.value)}
            />
          </div>

          <div className="col-md-6">
            <label htmlFor="default-dns-ipv4" className="form-label small">
              Default A Record IPv4 shown to Admins
            </label>
            <input
              id="default-dns-ipv4"
              type="text"
              className={`form-control form-control-sm ${errors.defaultIpv4 ? "is-invalid" : ""}`}
              placeholder={view.effectiveIpv4 || "76.76.21.21 (Vercel) or Server IP"}
              value={defaultIpv4}
              onChange={(event) => setDefaultIpv4(event.target.value)}
            />
            {errors.defaultIpv4 ? (
              <div className="invalid-feedback">{errors.defaultIpv4}</div>
            ) : (
              <div className="form-text">
                Effective target shown in Admin DNS Guide: <code>{view.effectiveIpv4 || "Not set"}</code>
              </div>
            )}
          </div>

          <div className="col-md-6">
            <label htmlFor="default-dns-cname" className="form-label small">
              Default CNAME Target shown to Admins
            </label>
            <input
              id="default-dns-cname"
              type="text"
              className={`form-control form-control-sm ${errors.defaultCname ? "is-invalid" : ""}`}
              placeholder={view.effectiveCname || "cname.vercel-dns.com"}
              value={defaultCname}
              onChange={(event) => setDefaultCname(event.target.value)}
            />
            {errors.defaultCname ? (
              <div className="invalid-feedback">{errors.defaultCname}</div>
            ) : (
              <div className="form-text">
                Effective CNAME target shown in Admin DNS Guide: <code>{view.effectiveCname || "Not set"}</code>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card-footer d-flex align-items-center justify-content-between gap-2">
        <span className="small text-body-secondary">
          Or configure via env vars: <code>VERCEL_TOKEN</code>, <code>VERCEL_PROJECT_ID</code>,{" "}
          <code>PLATFORM_IPS</code>.
        </span>
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
          {saving ? "Saving…" : "Save Provisioning Settings"}
        </button>
      </div>
    </form>
  );
}
