"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/admin/modal";
import type { ApiEndpoint } from "@/lib/api-v1/endpoints";
import { confirmDialog, toast } from "@/lib/confirm";
import { createApiKeyAction, deleteApiKeyAction } from "./actions";

interface KeyRow {
  id: string;
  name: string;
  visible: string;
  created: string;
  createdBy: string;
  expires: string;
  expired: boolean;
  lastUsed: string;
  uses: number;
}

const tomorrow = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export function ApiKeysManager({
  keys,
  canCreate,
  canDelete,
  baseUrl,
  endpoints,
}: {
  keys: KeyRow[];
  canCreate: boolean;
  canDelete: boolean;
  baseUrl: string;
  endpoints: ApiEndpoint[];
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [expires, setExpires] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState("");
  const [copied, setCopied] = useState(false);

  const closeCreate = () => {
    setCreating(false);
    setName("");
    setExpires("");
    setErrors({});
  };

  const generate = async () => {
    setBusy(true);
    const result = await createApiKeyAction({ name, expires }).catch(() => ({ ok: false, message: "Something went wrong. Please try again.", key: undefined, errors: undefined }));
    setBusy(false);
    if (!result.ok || !result.key) {
      setErrors(result.errors ?? {});
      if (!result.errors) toast("error", result.message);
      return;
    }
    closeCreate();
    setCopied(false);
    setRevealed(result.key);
    router.refresh();
  };

  const remove = async (row: KeyRow) => {
    const sure = await confirmDialog({
      title: "Delete this API key?",
      text: `Apps and websites using "${row.name}" stop getting data at once. This cannot be undone.`,
      confirmText: "Yes, delete it",
      danger: true,
    });
    if (!sure) return;
    const result = await deleteApiKeyAction(row.id);
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) router.refresh();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(revealed);
      setCopied(true);
    } catch {
      toast("error", "Copy failed. Select the key and copy it by hand.");
    }
  };

  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">API Access Keys</h1>
          <div className="small text-body-secondary">
            <span className="text-danger fw-semibold">
              <i className="bi bi-shield-exclamation me-1" aria-hidden="true" />
              Important:
            </span>{" "}
            Secret keys are only visible once upon creation.
          </div>
        </div>
        {canCreate ? (
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            <i className="bi bi-plus-lg me-1" aria-hidden="true" />
            Create New Key
          </button>
        ) : null}
      </div>

      <div className="card mb-4">
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th>Name</th>
                <th>Secret Key</th>
                <th>Created</th>
                <th>Expires</th>
                <th>Last Used</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {keys.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-5">
                    <i className="bi bi-key fs-1 text-body-secondary" aria-hidden="true" />
                    <h5 className="text-body-secondary mt-2">No API Keys Found</h5>
                    <p className="small text-body-secondary mb-0">Click the &quot;Create New Key&quot; button to get started.</p>
                  </td>
                </tr>
              ) : (
                keys.map((row) => (
                  <tr key={row.id} data-testid="api-key-row">
                    <td className="fw-semibold">{row.name}</td>
                    <td>
                      <code className="text-body">{row.visible}</code>
                    </td>
                    <td>
                      <span title={row.createdBy ? `by ${row.createdBy}` : undefined}>{row.created}</span>
                    </td>
                    <td>
                      {!row.expires ? (
                        <span className="badge bg-success-subtle text-success rounded-pill px-3">Never</span>
                      ) : row.expired ? (
                        <span className="badge bg-danger-subtle text-danger rounded-pill px-3" title={row.expires}>
                          Expired
                        </span>
                      ) : (
                        row.expires
                      )}
                    </td>
                    <td className="small">
                      {row.lastUsed ? (
                        <>
                          {row.lastUsed}
                          <div className="text-body-secondary">{row.uses.toLocaleString()} request(s)</div>
                        </>
                      ) : (
                        <span className="text-body-secondary">Never used</span>
                      )}
                    </td>
                    <td className="text-end">
                      {canDelete ? (
                        <button type="button" className="btn btn-sm btn-ghost-danger" title="Permanent Delete" aria-label={`Delete ${row.name}`} onClick={() => void remove(row)}>
                          <i className="bi bi-trash" aria-hidden="true" />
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
        <div className="card-header bg-white d-flex flex-wrap align-items-center justify-content-between gap-2">
          <span className="fw-semibold">
            <i className="bi bi-braces me-2" aria-hidden="true" />
            Using the API
          </span>
          <a className="btn btn-sm btn-outline-primary" href="/api/admin/api-keys/postman" download>
            <i className="bi bi-download me-1" aria-hidden="true" />
            Download Postman Collection
          </a>
        </div>
        <div className="card-body u-stack">
          <p className="mb-0 small text-body-secondary">
            Apps and other websites can read your published content. Send the key in the <code>x-api-key</code> header with every request. Only published pages and posts are returned, and nothing secret.
          </p>
          <pre className="bg-body-tertiary border rounded p-3 small mb-0">
            <code>{`curl -H "x-api-key: YOUR_KEY" ${baseUrl}/api/v1/pages`}</code>
          </pre>
          <div className="table-responsive">
            <table className="table table-sm small mb-0">
              <thead>
                <tr>
                  <th style={{ width: 70 }}>Method</th>
                  <th>Address</th>
                  <th>Returns</th>
                </tr>
              </thead>
              <tbody>
                {endpoints.map((endpoint) => (
                  <tr key={`${endpoint.method} ${endpoint.path}`}>
                    <td>
                      <span className={`badge ${endpoint.method === "GET" ? "bg-success-subtle text-success" : "bg-primary-subtle text-primary"}`}>{endpoint.method}</span>
                    </td>
                    <td>
                      <code>{endpoint.path}</code>
                      {endpoint.query ? <div className="text-body-secondary">?{endpoint.query}</div> : null}
                    </td>
                    <td>{endpoint.title}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mb-0 small text-body-secondary">
            Module Builder records have their own addresses under <code>/api/module/&lt;module&gt;</code> (see <code>/api/v1/modules</code>).
          </p>
        </div>
      </div>

      {creating ? (
        <Modal
          title="Create New API Key"
          onClose={closeCreate}
          footer={
            <>
              <button type="button" className="btn btn-link text-body-secondary text-decoration-none" onClick={closeCreate}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void generate()}>
                {busy ? <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> : <i className="bi bi-key me-1" aria-hidden="true" />}
                Generate Key
              </button>
            </>
          }
        >
          <form
            className="u-stack"
            onSubmit={(event) => {
              event.preventDefault();
              void generate();
            }}
          >
            <div>
              <label htmlFor="key_name" className="form-label fw-semibold">
                Key Name
              </label>
              <input
                id="key_name"
                name="name"
                className={`form-control ${errors.name ? "is-invalid" : ""}`}
                maxLength={20}
                required
                autoFocus
                placeholder="e.g. Mobile App"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              {errors.name ? <div className="invalid-feedback">{errors.name}</div> : null}
            </div>
            <div>
              <label htmlFor="key_expires" className="form-label fw-semibold">
                Expiration Date <small className="text-body-secondary fw-normal">(Optional)</small>
              </label>
              <input
                id="key_expires"
                name="expires_at"
                type="date"
                min={tomorrow()}
                className={`form-control ${errors.expires ? "is-invalid" : ""}`}
                value={expires}
                onChange={(event) => setExpires(event.target.value)}
              />
              {errors.expires ? <div className="invalid-feedback">{errors.expires}</div> : <div className="form-text">Leave empty for a key that never expires. It works until the end of the chosen day.</div>}
            </div>
            <button type="submit" hidden />
          </form>
        </Modal>
      ) : null}

      {revealed ? (
        <Modal
          title="Your New API Key"
          onClose={() => setRevealed("")}
          footer={
            <button type="button" className="btn btn-secondary" onClick={() => setRevealed("")}>
              Done
            </button>
          }
        >
          <div className="text-center">
            <h5 className="fw-bold mb-3 text-body-secondary">Copy Your API Key</h5>
            <code data-testid="revealed-key" className="fw-bold d-block border rounded p-3 mb-3 text-break user-select-all">
              {revealed}
            </code>
            <button type="button" className="btn btn-primary" onClick={() => void copy()}>
              <i className={`bi ${copied ? "bi-check2" : "bi-clipboard"} me-1`} aria-hidden="true" />
              {copied ? "Copied!" : "Copy to Clipboard"}
            </button>
            <p className="text-body-secondary mt-3 mb-0 small">Make sure to copy this key now — you won’t see it again!</p>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
