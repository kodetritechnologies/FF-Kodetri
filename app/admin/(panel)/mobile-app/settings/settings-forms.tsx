"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Swal from "sweetalert2";
import { confirmDialog, toast } from "@/lib/confirm";
import { COLOR_KEYS, COLOR_LABELS, cleanColors, type ThemeColors } from "@/lib/mobile-app/widgets";
import { ColorField, ImagePick, type PickedImage } from "../controls";
import type { EditorData } from "../editor-data";
import { removeFirebaseAction, revealKeystoreAction, saveAppColorsAction, saveAppDetailsAction, saveFirebaseAction } from "./actions";

interface Initial {
  colors: ThemeColors;
  app_name: string;
  package_name: string;
  version_name: string;
  next_version_code: number;
  splash_background: string;
  icon: PickedImage | null;
  splash: PickedImage | null;
  firebase: { android: boolean; ios: boolean };
  keystore: { alias: string; created_at: string } | null;
  apiKey: boolean;
}

export function AppSettingsForms({ initial, readOnly, fileAccess }: { initial: Initial; readOnly: boolean; fileAccess: EditorData["fileAccess"] }) {
  const router = useRouter();
  const [colors, setColors] = useState(initial.colors);
  const [mode, setMode] = useState<"light" | "dark">("light");
  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [details, setDetails] = useState({ app_name: initial.app_name, package_name: initial.package_name, version_name: initial.version_name, splash_background: initial.splash_background });
  const [icon, setIcon] = useState(initial.icon);
  const [splash, setSplash] = useState(initial.splash);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");

  const saveColors = async () => {
    setBusy("colors");
    const result = await saveAppColorsAction(colors);
    setBusy("");
    toast(result.ok ? "success" : "error", result.ok ? "Theme Color settings saved!" : result.message);
  };
  const applyJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      setColors(cleanColors(parsed, colors));
      toast("success", "Colours applied. Press Save Theme to keep them.");
    } catch {
      toast("error", "That is not valid JSON.");
    }
  };
  const saveDetails = async () => {
    setBusy("details");
    const result = await saveAppDetailsAction({ ...details, icon: icon?.id ?? "", splash: splash?.id ?? "" });
    setBusy("");
    setErrors(result.errors ?? {});
    toast(result.ok ? "success" : "error", result.ok ? "App Details settings saved!" : result.message);
    if (result.ok) router.refresh();
  };
  const upload = async (platform: "android" | "ios", file: File | undefined) => {
    if (!file) return;
    setBusy(platform);
    const result = await saveFirebaseAction(platform, await file.text());
    setBusy("");
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) router.refresh();
  };
  const remove = async (platform: "android" | "ios") => {
    if (!(await confirmDialog({ title: "Remove the Firebase config?", confirmText: "Remove", danger: true }))) return;
    const result = await removeFirebaseAction(platform);
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) router.refresh();
  };
  const reveal = async () => {
    const result = await revealKeystoreAction();
    if (!result.ok) return toast("error", result.message);
    void Swal.fire({ title: "Signing key", html: `<div class="text-start small"><div>Alias: <code>${result.alias}</code></div><div>Password (key and store): <code>${result.password}</code></div><p class="mt-2 mb-0">Keep these safe. Every update of the app on Play Store must be signed with this key.</p></div>` });
  };
  const field = (name: keyof typeof details, label: string, hint?: string, placeholder?: string) => (
    <div className="mb-3">
      <label htmlFor={`app-${name}`} className="form-label fw-semibold small">
        {label}
      </label>
      <input id={`app-${name}`} className={`form-control ${errors[name] ? "is-invalid" : ""}`} value={details[name]} placeholder={placeholder} disabled={readOnly} onChange={(event) => setDetails({ ...details, [name]: event.target.value })} />
      {errors[name] ? <div className="invalid-feedback">{errors[name]}</div> : hint ? <div className="form-text">{hint}</div> : null}
    </div>
  );

  return (
    <div>
      <h4 className="mb-3">App Settings</h4>
      <div className="row g-3">
        <div className="col-lg-6">
          <div className="card mab-card h-100">
            <div className="card-header d-flex justify-content-between align-items-center">
              <span>
                <i className="bi bi-palette-fill mab-accent me-2" aria-hidden="true" />
                Theme Colors
              </span>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => {
                  setJsonOpen((value) => !value);
                  setJsonText(JSON.stringify(colors, null, 2));
                }}
              >
                Import / Export JSON
              </button>
            </div>
            <div className="card-body">
              {jsonOpen ? (
                <div className="mb-3 p-3 border rounded">
                  <div className="fw-semibold small mb-2">Theme JSON Config</div>
                  <textarea className="form-control font-monospace small" rows={8} value={jsonText} onChange={(event) => setJsonText(event.target.value)} aria-label="Theme JSON" />
                  <div className="d-flex gap-2 mt-2">
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setJsonText(JSON.stringify(colors, null, 2))}>
                      Generate JSON
                    </button>
                    <button type="button" className="btn btn-sm btn-success" onClick={applyJson} disabled={readOnly}>
                      Apply JSON
                    </button>
                  </div>
                </div>
              ) : null}
              <div className="mb-3">
                <div className="form-label fw-semibold small">Select Theme Mode</div>
                {(["light", "dark"] as const).map((value) => (
                  <div className="form-check form-check-inline" key={value}>
                    <input className="form-check-input" type="radio" name="theme-mode" id={`mode-${value}`} checked={mode === value} onChange={() => setMode(value)} />
                    <label className="form-check-label" htmlFor={`mode-${value}`}>
                      {value === "light" ? "Light Theme" : "Dark Theme"}
                    </label>
                  </div>
                ))}
              </div>
              <div className="row">
                {COLOR_KEYS.map((key) => (
                  <div className="col-md-6 col-xl-4" key={key}>
                    <ColorField id={`set-${mode}-${key}`} label={COLOR_LABELS[key]} value={colors[mode][key]} onChange={(value) => /^#[0-9A-F]{6}$/i.test(value) && setColors({ ...colors, [mode]: { ...colors[mode], [key]: value } })} />
                  </div>
                ))}
              </div>
              <div className="small text-body-secondary">These colours are shared with the screen editor&apos;s Theme Colors card.</div>
            </div>
            <div className="card-footer bg-transparent text-end">
              <button type="button" className="btn btn-primary" disabled={readOnly || busy === "colors"} onClick={() => void saveColors()}>
                {busy === "colors" ? "Saving..." : "Save Theme"}
              </button>
            </div>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="card mab-card h-100">
            <div className="card-header">
              <i className="bi bi-phone mab-accent me-2" aria-hidden="true" />
              App Details
            </div>
            <div className="card-body">
              <div className="border rounded p-3 mb-3">
                <div className="row">
                  <div className="col-md-6">{field("app_name", "App Name", "Shown under the app icon (30 characters at most).", "My Store")}</div>
                  <div className="col-md-6">{field("package_name", "Package Name", "Cannot change after the app is on Play Store.", "com.mystore.app")}</div>
                  <div className="col-md-6">{field("version_name", "Version", `The next build gets version code ${initial.next_version_code}.`, "1.0.0")}</div>
                </div>
              </div>
              <div className="border rounded p-3">
                <div className="fw-semibold mb-2">Branding</div>
                <div className="row">
                  <div className="col-md-6">
                    <ImagePick label="App Icon" value={icon} access={fileAccess} onChange={setIcon} />
                    {errors.icon ? <div className="text-danger small">{errors.icon}</div> : <div className="form-text mt-n2 mb-2">A square PNG, 512×512 or larger.</div>}
                  </div>
                  <div className="col-md-6">
                    <ImagePick label="Splash Screen" value={splash} access={fileAccess} onChange={setSplash} />
                    {errors.splash ? <div className="text-danger small">{errors.splash}</div> : null}
                    <ColorField label="Splash background" value={details.splash_background} onChange={(value) => setDetails({ ...details, splash_background: value })} />
                  </div>
                </div>
              </div>
            </div>
            <div className="card-footer bg-transparent text-end">
              <button type="button" className="btn btn-primary" disabled={readOnly || busy === "details"} onClick={() => void saveDetails()}>
                {busy === "details" ? "Saving..." : "Save Details"}
              </button>
            </div>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="card mab-card h-100">
            <div className="card-header">
              <i className="bi bi-fire mab-accent me-2" aria-hidden="true" />
              Firebase (optional)
            </div>
            <div className="card-body">
              {(
                [
                  ["android", "Android", "google-services.json", ".json,application/json"],
                  ["ios", "iOS", "GoogleService-Info.plist", ".plist"],
                ] as const
              ).map(([platform, label, fileName, accept]) => (
                <div key={platform} className="d-flex flex-wrap align-items-center gap-2 mb-3">
                  <div className="flex-grow-1">
                    <div className="fw-semibold">
                      <i className={`bi bi-${platform === "android" ? "android2" : "apple"} me-1`} aria-hidden="true" />
                      {label} Firebase Config
                    </div>
                    <div className="small text-body-secondary">
                      {initial.firebase[platform] ? (
                        <span className="text-success">
                          <i className="bi bi-check-circle-fill me-1" aria-hidden="true" />
                          Configured
                        </span>
                      ) : (
                        `Upload ${fileName}`
                      )}
                    </div>
                  </div>
                  <label className={`btn btn-sm btn-outline-primary mb-0 ${readOnly ? "disabled" : ""}`}>
                    {busy === platform ? "Uploading..." : initial.firebase[platform] ? "Replace" : "Upload"}
                    <input type="file" hidden accept={accept} disabled={readOnly} data-testid={`firebase-${platform}`} onChange={(event) => void upload(platform, event.target.files?.[0])} />
                  </label>
                  {initial.firebase[platform] ? (
                    <>
                      <a className="btn btn-sm btn-outline-secondary" href={`/api/admin/mobile-app/firebase?platform=${platform}`}>
                        Download
                      </a>
                      <button type="button" className="btn btn-sm btn-outline-danger" disabled={readOnly} onClick={() => void remove(platform)}>
                        Remove
                      </button>
                    </>
                  ) : null}
                </div>
              ))}
              <div className="small text-body-secondary">Needed only for Firebase features such as push notifications. The files are stored encrypted.</div>
            </div>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="card mab-card h-100">
            <div className="card-header">
              <i className="bi bi-key-fill mab-accent me-2" aria-hidden="true" />
              Signing Key &amp; API Access
            </div>
            <div className="card-body small">
              <div className="mb-3">
                <div className="fw-semibold">Release signing key</div>
                {initial.keystore ? (
                  <>
                    <div className="text-body-secondary mb-2">Made on {initial.keystore.created_at.slice(0, 10)}. Every release is signed with it, so Play Store accepts updates.</div>
                    <div className="d-flex gap-2">
                      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a file download, not a page */}
                      <a className="btn btn-sm btn-outline-secondary" href="/api/admin/mobile-app/keystore">
                        <i className="bi bi-download me-1" aria-hidden="true" />
                        Download key
                      </a>
                      <button type="button" className="btn btn-sm btn-outline-secondary" disabled={readOnly} onClick={() => void reveal()}>
                        Show password
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-body-secondary">It is made for this website with the first release build.</div>
                )}
              </div>
              <div>
                <div className="fw-semibold">API access</div>
                <div className="text-body-secondary">{initial.apiKey ? 'The app uses the API key named "Mobile App" (see Settings › API Keys). Deleting it stops the installed app until the next build.' : 'An API key named "Mobile App" is made for the app with the first build or preview.'}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
