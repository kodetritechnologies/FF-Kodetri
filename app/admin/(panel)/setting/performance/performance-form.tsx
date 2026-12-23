"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmDialog, toast } from "@/lib/confirm";
import type { PerformanceSettings } from "@/lib/performance";
import { clearImageCacheAction, savePerformanceAction } from "./actions";

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`);

/** Settings → Performance: image resizing (srcset, AVIF/WebP) and CSS / JavaScript minifying. */
export function PerformanceForm({ initial, cache, readOnly }: { initial: PerformanceSettings; cache: { files: number; bytes: number }; readOnly: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const flag = (key: "resize_images" | "avif" | "minify_assets" | "minify_custom_css", label: string, hint: string, disabled = false) => (
    <div className="form-check form-switch">
      <input className="form-check-input" type="checkbox" role="switch" id={`perf-${key}`} checked={value[key]} disabled={readOnly || disabled} onChange={(event) => setValue({ ...value, [key]: event.target.checked })} />
      <label className="form-check-label fw-semibold" htmlFor={`perf-${key}`}>
        {label}
      </label>
      <div className="form-text mt-0">{hint}</div>
    </div>
  );

  async function save() {
    setBusy(true);
    const result = await savePerformanceAction(value).catch(() => ({ ok: false, message: "Could not save the settings." }));
    setBusy(false);
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) router.refresh();
  }

  async function clear() {
    const ok = await confirmDialog({ title: "Clear the image cache?", text: "Resized copies are made again when visitors next open the pages. Your uploaded files are not touched.", confirmText: "Yes, clear it" });
    if (!ok) return;
    const result = await clearImageCacheAction().catch(() => ({ ok: false, message: "Could not clear the cache." }));
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) router.refresh();
  }

  return (
    <div className="row g-3">
      <div className="col-12">
        <h1 className="h5 mb-0">Performance</h1>
        <div className="small text-body-secondary">Faster pages: smaller images for each screen and lighter CSS and JavaScript.</div>
      </div>
      <div className="col-lg-7">
        <div className="card mb-3">
          <div className="card-header card-header-dark">Images</div>
          <div className="card-body u-stack">
            {flag("resize_images", "Resize images for each screen", "Photos from the media library are sent at the width the page needs (srcset): a phone gets a small copy, a large screen a sharp one. Copies are made on first view and kept.")}
            {flag("avif", "Send AVIF to browsers that support it", "AVIF is often 20 to 50% smaller than WebP. Other browsers get WebP.", !value.resize_images)}
            <div>
              <label htmlFor="perf-quality" className="form-label fw-semibold mb-1">
                Image quality: <span data-testid="quality-value">{value.quality}</span>
              </label>
              <input id="perf-quality" type="range" className="form-range" min={40} max={95} step={5} value={value.quality} disabled={readOnly || !value.resize_images} onChange={(event) => setValue({ ...value, quality: Number(event.target.value) })} />
              <div className="form-text mt-0">75 suits most photos. Higher is sharper and larger.</div>
            </div>
          </div>
        </div>
        <div className="card mb-3">
          <div className="card-header card-header-dark">CSS &amp; JavaScript</div>
          <div className="card-body u-stack">
            {flag("minify_assets", "Minify the theme's CSS and JavaScript", "Spaces and comments are removed when the theme files are sent (files named .min. are sent as they are). The files on disk do not change.")}
            {flag("minify_custom_css", "Minify Custom Css", "The CSS from Settings → Custom Css is sent minified.")}
            <div className="small text-body-secondary">
              Always on: the admin panel and website scripts are bundled and minified when the site is built; theme files carry a version (?v=) so browsers keep them for a year and fetch them again only after a change; pages are sent compressed.
            </div>
          </div>
        </div>
        {!readOnly ? (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
            {busy ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : null}
            Save Settings
          </button>
        ) : null}
      </div>
      <div className="col-lg-5">
        <div className="card">
          <div className="card-header card-header-dark">Image Cache</div>
          <div className="card-body u-stack">
            <div data-testid="image-cache">
              <span className="fs-4 fw-bold">{cache.files.toLocaleString("en-US")}</span> resized cop{cache.files === 1 ? "y" : "ies"}, {size(cache.bytes)}
            </div>
            <div className="small text-body-secondary">Copies of a photo are removed when the photo is deleted from the file manager. A new quality makes new copies; clearing the cache frees the space of the old ones.</div>
            {!readOnly ? (
              <div>
                <button type="button" className="btn btn-outline-danger btn-sm" onClick={clear} disabled={cache.files === 0}>
                  <i className="bi bi-trash me-1" aria-hidden="true" />
                  Clear image cache
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
