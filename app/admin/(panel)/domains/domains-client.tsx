"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/lib/confirm";
import {
  addAdminDomainAction,
  removeAdminDomainAction,
  setAdminPrimaryDomainAction,
  verifyAdminDomainAction,
} from "./actions";

export interface AdminDomainRow {
  id: string;
  domain: string;
  verificationToken: string;
  verificationStatus: "pending" | "verified" | "failed";
  sslStatus: "pending" | "active" | "failed";
  vercelVerified: boolean;
  vercelMisconfigured: boolean;
  recommendedIpv4: string;
  recommendedCname: string;
  vercelChallenge: { type: string; domain: string; value: string } | null;
  lastCheckedAt: string | null;
  lastError: string;
}

export interface DnsGuideInfo {
  vercelEnabled: boolean;
  ipv4: string;
  cname: string;
  platformRoot: string;
}

type RegistrarTab = "godaddy" | "hostinger" | "cloudflare";

export function AdminDomainsClient({
  siteName,
  siteUrl,
  primaryDomain,
  platformSubdomain,
  domains,
  dnsGuide,
  readOnly,
}: {
  siteName: string;
  siteUrl: string;
  primaryDomain: string;
  platformSubdomain: string;
  domains: AdminDomainRow[];
  dnsGuide: DnsGuideInfo;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [domainInput, setDomainInput] = useState("");
  const [includeWww, setIncludeWww] = useState(true);
  const [busyKey, setBusyKey] = useState("");
  const [registrar, setRegistrar] = useState<RegistrarTab>("godaddy");
  const [feedback, setFeedback] = useState<{ kind: "success" | "danger" | "info"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState("");

  const cleanDraft = domainInput
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .split("/")[0] ?? "";
  const isTwoLabelRoot =
    cleanDraft.length > 0 && !cleanDraft.startsWith("www.") && cleanDraft.split(".").length === 2;

  const focusDomain = domains.find((d) => d.verificationStatus !== "verified") ?? domains[0] ?? null;
  const effectiveIpv4 = focusDomain?.recommendedIpv4 || dnsGuide.ipv4 || "76.76.21.21";
  const effectiveCname =
    focusDomain?.recommendedCname ||
    dnsGuide.cname ||
    (dnsGuide.platformRoot && dnsGuide.platformRoot !== "localhost"
      ? dnsGuide.platformRoot
      : "cname.vercel-dns.com");
  const needsTxtNotice = !dnsGuide.vercelEnabled && !dnsGuide.ipv4 && !dnsGuide.cname;

  function copyValue(key: string, value: string) {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    toast("success", `Copied: ${value}`);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? "" : prev)), 1500);
  }

  async function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    if (!domainInput.trim()) return;
    setBusyKey("add");
    setFeedback(null);
    const res = await addAdminDomainAction({
      domain: domainInput.trim(),
      includeWww: isTwoLabelRoot ? includeWww : false,
    }).catch(() => ({ ok: false, message: "Could not reach server. Try again." }));
    setBusyKey("");
    setFeedback({ kind: res.ok ? "success" : "danger", text: res.message });
    if (res.ok) {
      setDomainInput("");
      toast("success", "Domain added!");
      router.refresh();
    }
  }

  async function handleVerify(id: string) {
    setBusyKey(`verify:${id}`);
    setFeedback(null);
    const res = await verifyAdminDomainAction(id).catch(() => ({
      ok: false,
      message: "DNS check could not finish. Try again.",
    }));
    setBusyKey("");
    setFeedback({ kind: res.ok ? "success" : "danger", text: res.message });
    if (res.ok) toast("success", "Domain verified & activated!");
    router.refresh();
  }

  async function handleSetPrimary(domain: string) {
    setBusyKey(`primary:${domain}`);
    setFeedback(null);
    const res = await setAdminPrimaryDomainAction(domain).catch(() => ({
      ok: false,
      message: "Could not change primary domain.",
    }));
    setBusyKey("");
    setFeedback({ kind: res.ok ? "success" : "danger", text: res.message });
    if (res.ok) toast("success", res.message);
    router.refresh();
  }

  async function handleRemove(id: string, domain: string) {
    if (!window.confirm(`Remove custom domain "${domain}" from ${siteName}?`)) return;
    setBusyKey(`remove:${id}`);
    setFeedback(null);
    const res = await removeAdminDomainAction(id).catch(() => ({
      ok: false,
      message: "Could not remove domain.",
    }));
    setBusyKey("");
    setFeedback({ kind: res.ok ? "info" : "danger", text: res.message });
    router.refresh();
  }

  return (
    <div className="u-stack">
      {feedback ? (
        <div
          className={`alert alert-${feedback.kind} alert-dismissible fade show`}
          role={feedback.kind === "danger" ? "alert" : "status"}
        >
          {feedback.text}
          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={() => setFeedback(null)}
          />
        </div>
      ) : null}

      <div className="row g-4">
        <div className="col-lg-5">
          <div className="card h-100">
            <div className="card-header card-header-primary d-flex align-items-center justify-content-between gap-2">
              <span className="fw-semibold">Active Website Addresses</span>
              <span className="badge bg-light text-dark">
                {dnsGuide.vercelEnabled ? "Auto-SSL Ready" : "DNS Verification"}
              </span>
            </div>
            <div className="card-body d-flex flex-column gap-3">
              <div>
                <div className="small text-body-secondary mb-1">Primary Live URL</div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <code className="fs-6">{primaryDomain}</code>
                  <a
                    href={siteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline-primary btn-sm"
                  >
                    Open Site ↗
                  </a>
                </div>
              </div>

              <div className="border-top pt-3">
                <div className="small text-body-secondary mb-1">Default Free Subdomain</div>
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <code>{platformSubdomain}</code>
                  {!readOnly && primaryDomain !== platformSubdomain ? (
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm"
                      disabled={busyKey === `primary:${platformSubdomain}`}
                      onClick={() => void handleSetPrimary(platformSubdomain)}
                    >
                      Switch Primary to Subdomain
                    </button>
                  ) : (
                    <span className="badge bg-success-subtle text-success">Always Active</span>
                  )}
                </div>
                <div className="form-text">
                  Your built-in subdomain keeps working even after you attach a custom domain.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="col-lg-7">
          <form className="card h-100" onSubmit={handleAdd} noValidate>
            <div className="card-header card-header-dark d-flex align-items-center justify-content-between gap-2">
              <h6 className="mb-0">Connect Custom Domain (GoDaddy, Hostinger, Namecheap, Cloudflare)</h6>
            </div>
            <div className="card-body d-flex flex-column gap-3">
              <div>
                <label htmlFor="custom-domain-input" className="form-label fw-semibold">
                  Your Domain Name
                </label>
                <div className="input-group">
                  <span className="input-group-text">https://</span>
                  <input
                    id="custom-domain-input"
                    type="text"
                    className="form-control"
                    placeholder="e.g., mybrand.com or shop.mybrand.com"
                    value={domainInput}
                    disabled={readOnly || busyKey === "add"}
                    onChange={(event) => setDomainInput(event.target.value)}
                    required
                  />
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={readOnly || busyKey === "add" || !domainInput.trim()}
                  >
                    {busyKey === "add" ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                        Connecting…
                      </>
                    ) : (
                      "Add Domain"
                    )}
                  </button>
                </div>
                <div className="form-text">
                  Enter your domain without <code>https://</code> or trailing paths.
                </div>
              </div>

              {(isTwoLabelRoot || !cleanDraft) && (
                <div className="form-check">
                  <input
                    id="include-www-check"
                    className="form-check-input"
                    type="checkbox"
                    checked={includeWww}
                    disabled={readOnly || busyKey === "add"}
                    onChange={(event) => setIncludeWww(event.target.checked)}
                  />
                  <label className="form-check-label small" htmlFor="include-www-check">
                    Also connect <code>www.{cleanDraft || "yourdomain.com"}</code> automatically so both versions work seamlessly
                  </label>
                </div>
              )}
            </div>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div>
            <h6 className="mb-0">DNS Setup Instructions for GoDaddy / Hostinger</h6>
            <div className="small text-body-secondary">
              Because DNS is controlled at your domain registrar, add these records once where you purchased your domain, then click <strong>Verify DNS</strong>.
            </div>
          </div>
          <div className="btn-group btn-group-sm" role="group" aria-label="Registrar guide selector">
            <button
              type="button"
              className={`btn ${registrar === "godaddy" ? "btn-primary" : "btn-outline-primary"}`}
              onClick={() => setRegistrar("godaddy")}
            >
              GoDaddy
            </button>
            <button
              type="button"
              className={`btn ${registrar === "hostinger" ? "btn-primary" : "btn-outline-primary"}`}
              onClick={() => setRegistrar("hostinger")}
            >
              Hostinger
            </button>
            <button
              type="button"
              className={`btn ${registrar === "cloudflare" ? "btn-primary" : "btn-outline-primary"}`}
              onClick={() => setRegistrar("cloudflare")}
            >
              Cloudflare / Namecheap
            </button>
          </div>
        </div>
        <div className="card-body">
          {registrar === "godaddy" ? (
            <ol className="small mb-3 ps-3 text-body-secondary">
              <li>
                Sign in to <strong>GoDaddy</strong> → open <strong>My Products</strong> → click{" "}
                <strong>DNS</strong> next to your domain.
              </li>
              <li>
                Edit or remove any existing parked <code>A (@)</code> or <code>CNAME (www)</code> record pointing elsewhere, then add the records below.
              </li>
              <li>Wait 2–10 minutes for propagation, then click <strong>Verify DNS</strong> in the table below.</li>
            </ol>
          ) : registrar === "hostinger" ? (
            <ol className="small mb-3 ps-3 text-body-secondary">
              <li>
                Open <strong>hPanel (Hostinger)</strong> → go to <strong>Domains</strong> →{" "}
                <strong>Manage</strong> → <strong>DNS / Nameservers</strong>.
              </li>
              <li>
                Under <strong>Manage DNS records</strong>, remove conflicting <code>@ (A)</code> or <code>www (CNAME)</code> records pointing to Hostinger parking, and add the records below.
              </li>
              <li>Save and click <strong>Verify DNS</strong> below once propagated (usually 2–10 minutes).</li>
            </ol>
          ) : (
            <ol className="small mb-3 ps-3 text-body-secondary">
              <li>Open your domain&apos;s <strong>DNS Records</strong> panel (Cloudflare / Namecheap / BigRock).</li>
              <li>Add the <code>A</code> and <code>CNAME</code> records below (if using Cloudflare, set Proxy status to <strong>DNS Only / grey cloud</strong> during initial SSL verification).</li>
              <li>Return here and click <strong>Verify DNS</strong>.</li>
            </ol>
          )}

          <div className="table-responsive">
            <table className="table table-bordered align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th style={{ width: 90 }}>Type</th>
                  <th style={{ width: 220 }}>Name / Host</th>
                  <th>Value / Points To</th>
                  <th style={{ width: 120 }}>For</th>
                  <th style={{ width: 90 }} className="text-end">Copy</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><span className="badge text-bg-primary">A</span></td>
                  <td><code>@</code></td>
                  <td><code>{effectiveIpv4}</code></td>
                  <td>Root domain</td>
                  <td className="text-end">
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm py-0 px-2"
                      onClick={() => copyValue("a", effectiveIpv4)}
                    >
                      {copiedKey === "a" ? "Copied" : "Copy"}
                    </button>
                  </td>
                </tr>
                <tr>
                  <td><span className="badge text-bg-info">CNAME</span></td>
                  <td><code>www</code></td>
                  <td><code>{effectiveCname}</code></td>
                  <td>www subdomain</td>
                  <td className="text-end">
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm py-0 px-2"
                      onClick={() => copyValue("cname", effectiveCname)}
                    >
                      {copiedKey === "cname" ? "Copied" : "Copy"}
                    </button>
                  </td>
                </tr>
                {focusDomain?.vercelChallenge ? (
                  <tr>
                    <td><span className="badge text-bg-warning">{focusDomain.vercelChallenge.type}</span></td>
                    <td><code>{focusDomain.vercelChallenge.domain}</code></td>
                    <td className="text-break"><code>{focusDomain.vercelChallenge.value}</code></td>
                    <td>Vercel Ownership</td>
                    <td className="text-end">
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm py-0 px-2"
                        onClick={() => copyValue("vtxt", focusDomain.vercelChallenge!.value)}
                      >
                        {copiedKey === "vtxt" ? "Copied" : "Copy"}
                      </button>
                    </td>
                  </tr>
                ) : null}
                {(needsTxtNotice || (focusDomain && !dnsGuide.vercelEnabled)) && (
                  <tr>
                    <td><span className="badge text-bg-secondary">TXT</span></td>
                    <td>
                      <code>
                        {focusDomain ? `_kodetri-verify.${focusDomain.domain}` : "_kodetri-verify"}
                      </code>
                    </td>
                    <td className="text-break">
                      <code>
                        {focusDomain
                          ? focusDomain.verificationToken
                          : "(Shown automatically once you add a domain)"}
                      </code>
                    </td>
                    <td>{needsTxtNotice ? "Required Verification" : "Optional Fallback"}</td>
                    <td className="text-end">
                      {focusDomain ? (
                        <button
                          type="button"
                          className="btn btn-outline-secondary btn-sm py-0 px-2"
                          onClick={() => copyValue("ktxt", focusDomain.verificationToken)}
                        >
                          {copiedKey === "ktxt" ? "Copied" : "Copy"}
                        </button>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header d-flex align-items-center justify-content-between">
          <h6 className="mb-0">Connected Custom Domains ({domains.length})</h6>
        </div>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Domain</th>
                <th>DNS Status</th>
                <th>SSL Certificate</th>
                <th>Details</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {domains.map((dom) => {
                const isPrimary = primaryDomain === dom.domain;
                return (
                  <tr key={dom.id}>
                    <td>
                      <div className="d-flex flex-wrap align-items-center gap-2">
                        <code className="fw-semibold">{dom.domain}</code>
                        {isPrimary ? <span className="badge bg-primary">Primary</span> : null}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge bg-${
                          dom.verificationStatus === "verified"
                            ? "success"
                            : dom.verificationStatus === "failed"
                              ? "danger"
                              : "warning text-dark"
                        } text-capitalize`}
                      >
                        {dom.verificationStatus}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge bg-${dom.sslStatus === "active" ? "success" : "secondary"} text-capitalize`}
                      >
                        {dom.sslStatus === "active" ? "SSL Active" : "Pending SSL"}
                      </span>
                    </td>
                    <td className="small">
                      {dom.lastError ? (
                        <span className="text-danger">{dom.lastError}</span>
                      ) : dom.verificationStatus === "verified" ? (
                        <span className="text-success">
                          Active &amp; routing traffic to {siteName}
                        </span>
                      ) : (
                        <span className="text-body-secondary">
                          Waiting for DNS check — add GoDaddy/Hostinger records above, then click Verify DNS.
                        </span>
                      )}
                    </td>
                    <td className="text-end">
                      {!readOnly ? (
                        <div className="d-inline-flex flex-wrap gap-2">
                          {dom.verificationStatus !== "verified" ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={busyKey === `verify:${dom.id}`}
                              onClick={() => void handleVerify(dom.id)}
                            >
                              {busyKey === `verify:${dom.id}` ? "Checking…" : "Verify DNS"}
                            </button>
                          ) : !isPrimary ? (
                            <button
                              type="button"
                              className="btn btn-outline-primary btn-sm"
                              disabled={busyKey === `primary:${dom.domain}`}
                              onClick={() => void handleSetPrimary(dom.domain)}
                            >
                              Set Primary
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn btn-outline-danger btn-sm"
                            disabled={busyKey === `remove:${dom.id}`}
                            onClick={() => void handleRemove(dom.id, dom.domain)}
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
              {domains.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-4 text-body-secondary">
                    No custom domains added yet. Enter your GoDaddy or Hostinger domain above to get started.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
