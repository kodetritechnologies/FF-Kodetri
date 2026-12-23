"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CodeBoxes } from "@/components/admin/code-boxes";
import { confirmDialog, toast } from "@/lib/confirm";
import {
  beginTwoFactorAction,
  confirmTwoFactorAction,
  disableTwoFactorAction,
  forgetDevicesAction,
  regenerateBackupCodesAction,
  removeAvatarAction,
  uploadAvatarAction,
} from "./security-actions";

/** The profile photo: preview, choose a new one (cut to a square on the server), or remove. */
export function PhotoCard({ avatar, initials }: { avatar: string; initials: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(avatar);
  const [busy, setBusy] = useState(false);

  async function choose(file: File) {
    setPreview(URL.createObjectURL(file));
    setBusy(true);
    const body = new FormData();
    body.set("photo", file);
    const result = await uploadAvatarAction(body).catch(() => ({ ok: false, message: "Something went wrong. Please try again.", url: undefined }));
    setBusy(false);
    toast(result.ok ? "success" : "error", result.message);
    setPreview(result.ok && result.url ? result.url : avatar);
    if (result.ok) router.refresh();
  }

  async function remove() {
    if (!(await confirmDialog({ title: "Remove photo?", text: "Your initials are shown instead.", confirmText: "Yes, remove it", danger: true }))) return;
    const result = await removeAvatarAction();
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) {
      setPreview("");
      router.refresh();
    }
  }

  return (
    <div className="d-flex align-items-center gap-3">
      <div className="profile-photo">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- the admin's own photo, served by /media
          <img src={preview} alt="Profile photo" />
        ) : (
          <span className="avatar-initials">{initials}</span>
        )}
        <button type="button" className="profile-photo-btn" title="Change photo" aria-label="Change photo" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <span className="spinner-border spinner-border-sm" aria-hidden="true" /> : <i className="bi bi-camera-fill" aria-hidden="true" />}
        </button>
      </div>
      <div>
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-sm btn-outline-primary" disabled={busy} onClick={() => input.current?.click()}>
            {preview ? "Change photo" : "Upload photo"}
          </button>
          {preview ? (
            <button type="button" className="btn btn-sm btn-outline-danger" disabled={busy} onClick={remove}>
              Remove
            </button>
          ) : null}
        </div>
        <div className="form-text">JPG, PNG, WebP or GIF, up to 5 MB. It is cut to a square around the face or main subject.</div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        hidden
        aria-label="Profile photo"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void choose(file);
          event.target.value = "";
        }}
      />
    </div>
  );
}

function BackupCodes({ codes }: { codes: string[] }) {
  const text = codes.join("\n");
  return (
    <div className="alert alert-warning">
      <div className="fw-semibold mb-2">Save these backup codes now. Each works once, if you lose your phone. They are not shown again.</div>
      <div className="backup-codes font-monospace mb-2" data-testid="backup-codes">
        {codes.map((code) => (
          <span key={code}>{code}</span>
        ))}
      </div>
      <div className="d-flex gap-2">
        <button
          type="button"
          className="btn btn-sm btn-outline-dark"
          onClick={() => {
            void navigator.clipboard.writeText(text);
            toast("success", "Codes copied");
          }}
        >
          <i className="bi bi-clipboard me-1" aria-hidden="true" /> Copy
        </button>
        <a className="btn btn-sm btn-outline-dark" download="backup-codes.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}>
          <i className="bi bi-download me-1" aria-hidden="true" /> Download
        </a>
      </div>
    </div>
  );
}

/** Turn two-factor authentication on (QR code → first code → backup codes) or manage it. */
export function TwoFactorCard({ enabled, enabledAt, backupLeft, trusted, hasPassword }: { enabled: boolean; enabledAt: string; backupLeft: number; trusted: number; hasPassword: boolean }) {
  const router = useRouter();
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"" | "disable" | "regenerate">("");
  const [busy, setBusy] = useState(false);

  async function begin() {
    setError("");
    const result = await beginTwoFactorAction();
    if (!result.ok || !result.qr) return setError(result.message);
    setSetup({ qr: result.qr, secret: result.secret ?? "" });
  }

  async function confirm(form: FormData) {
    setBusy(true);
    const result = await confirmTwoFactorAction(String(form.get("code") ?? ""));
    setBusy(false);
    if (!result.ok) return setError(result.message);
    setError("");
    setSetup(null);
    setCodes(result.codes ?? []);
    toast("success", result.message);
    router.refresh();
  }

  async function manage(form: FormData) {
    setBusy(true);
    if (mode === "disable") {
      const result = await disableTwoFactorAction(String(form.get("password") ?? ""), String(form.get("code") ?? ""));
      setBusy(false);
      if (!result.ok) return setError(result.message);
      toast("success", result.message);
      setMode("");
      setCodes(null);
    } else {
      const result = await regenerateBackupCodesAction(String(form.get("code") ?? ""));
      setBusy(false);
      if (!result.ok) return setError(result.message);
      toast("success", result.message);
      setMode("");
      setCodes(result.codes ?? []);
    }
    setError("");
    router.refresh();
  }

  async function forget() {
    const result = await forgetDevicesAction();
    toast(result.ok ? "success" : "error", result.message);
    router.refresh();
  }

  return (
    <div>
      {codes ? <BackupCodes codes={codes} /> : null}
      {error ? <div className="alert alert-danger">{error}</div> : null}
      {enabled ? (
        <>
          <div className="d-flex align-items-center gap-2 mb-2">
            <span className="badge bg-success">On</span>
            <span>Signing in asks for a code from your authenticator app{enabledAt ? ` (since ${enabledAt})` : ""}.</span>
          </div>
          <div className="small text-body-secondary mb-3">
            Backup codes left: <strong>{backupLeft}</strong> · Remembered devices: <strong>{trusted}</strong>
          </div>
          {mode ? (
            <form action={manage} className="border rounded p-3" style={{ maxWidth: 420 }}>
              {mode === "disable" ? (
                <div className="mb-2">
                  <label className="form-label" htmlFor="tf-password">
                    Current password
                  </label>
                  <input id="tf-password" name="password" type="password" className="form-control" autoComplete="current-password" required />
                  {!hasPassword ? <div className="form-text">Your account has no password yet: set one above first.</div> : null}
                </div>
              ) : null}
              <label className="form-label" htmlFor="tf-code">
                {mode === "disable" ? "Code from the app (or a backup code)" : "Code from the app"}
              </label>
              <input id="tf-code" name="code" className="form-control" autoComplete="one-time-code" inputMode="numeric" required />
              <div className="d-flex gap-2 mt-3">
                <button type="submit" className={`btn ${mode === "disable" ? "btn-danger text-white" : "btn-primary"}`} disabled={busy}>
                  {mode === "disable" ? "Turn off" : "Make new codes"}
                </button>
                <button type="button" className="btn btn-secondary text-white" onClick={() => setMode("")}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="d-flex flex-wrap gap-2">
              <button type="button" className="btn btn-outline-primary" onClick={() => setMode("regenerate")}>
                <i className="bi bi-arrow-repeat me-1" aria-hidden="true" /> New backup codes
              </button>
              {trusted ? (
                <button type="button" className="btn btn-outline-secondary" onClick={forget}>
                  Forget remembered devices
                </button>
              ) : null}
              <button type="button" className="btn btn-outline-danger" onClick={() => setMode("disable")}>
                Turn off two-factor authentication
              </button>
            </div>
          )}
        </>
      ) : setup ? (
        <div className="row g-3 align-items-start">
          <div className="col-md-auto text-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- a generated QR code */}
            <img src={setup.qr} alt="QR code for the authenticator app" width={220} height={220} className="border rounded" />
          </div>
          <div className="col-md">
            <ol className="ps-3">
              <li>Open an authenticator app (Google Authenticator, Microsoft Authenticator, Authy, 1Password…).</li>
              <li>Scan this QR code, or type the key by hand:</li>
            </ol>
            <code className="d-block mb-3 fs-6" data-testid="totp-secret">
              {setup.secret}
            </code>
            <form action={confirm}>
              <div className="fw-semibold">3. Enter the 6-digit code the app shows</div>
              <CodeBoxes autoSubmit={false} />
              <div className="d-flex gap-2">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  Verify & turn on
                </button>
                <button type="button" className="btn btn-secondary text-white" onClick={() => setSetup(null)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        <>
          <p className="mb-3">
            <span className="badge bg-secondary me-2">Off</span>
            Add a second step to signing in: a code from an app on your phone. Someone who learns your password still cannot get in.
          </p>
          <button type="button" className="btn btn-primary" onClick={begin}>
            <i className="bi bi-shield-lock me-1" aria-hidden="true" /> Enable two-factor authentication
          </button>
        </>
      )}
    </div>
  );
}
