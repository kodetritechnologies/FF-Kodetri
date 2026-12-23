"use client";

import { useEffect, useRef, useState } from "react";

const DESKTOP_VIEWPORT_W = 1280;
const DESKTOP_VIEWPORT_H = 820;

export function buildThemePreviewSrc(
  themeId: string,
  options?: { siteName?: string; siteType?: "informative" | "ecommerce" },
): string {
  const slug = themeId || "builtin";
  const query =
    slug === "builtin"
      ? `?siteName=${encodeURIComponent(options?.siteName || "Your Website")}&type=${encodeURIComponent(
          options?.siteType || "informative",
        )}`
      : "";
  return `/api/platform/theme-preview/${encodeURIComponent(slug)}${query}`;
}

export function ThemePreviewFrame({
  previewSrc,
  title,
  viewport,
}: {
  previewSrc: string;
  title: string;
  viewport: "desktop" | "mobile";
}) {
  const [loadedKey, setLoadedKey] = useState("");
  const frameWrapRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(520);

  useEffect(() => {
    const el = frameWrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const next = el.clientWidth;
      if (next > 0) setContainerWidth(next);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const previewKey = `${previewSrc}:${viewport}`;
  const loading = loadedKey !== previewKey;
  const desktopScale = Math.min(1, Math.max(0.2, containerWidth / DESKTOP_VIEWPORT_W));
  const desktopHeight = Math.max(260, Math.round(DESKTOP_VIEWPORT_H * desktopScale));

  return (
    <div
      ref={frameWrapRef}
      className="position-relative bg-body-tertiary d-flex justify-content-center"
      style={{
        height: viewport === "desktop" ? desktopHeight : 440,
        overflow: "hidden",
      }}
    >
      {loading ? (
        <div
          className="position-absolute top-50 start-50 translate-middle d-flex align-items-center gap-2 bg-white px-3 py-2 rounded border shadow-sm small"
          style={{ zIndex: 2 }}
        >
          <span className="spinner-border spinner-border-sm text-primary" aria-hidden="true" />
          <span>Loading preview...</span>
        </div>
      ) : null}

      {viewport === "desktop" ? (
        <div
          style={{
            width: DESKTOP_VIEWPORT_W,
            height: DESKTOP_VIEWPORT_H,
            transform: `scale(${desktopScale})`,
            transformOrigin: "top left",
            position: "absolute",
            top: 0,
            left: 0,
            background: "#fff",
          }}
        >
          <iframe
            key={previewKey}
            src={previewSrc}
            title={`${title} desktop preview`}
            sandbox="allow-scripts allow-same-origin"
            onLoad={() => setLoadedKey(previewKey)}
            style={{ width: DESKTOP_VIEWPORT_W, height: DESKTOP_VIEWPORT_H, border: 0 }}
          />
        </div>
      ) : (
        <div
          className="my-2 border border-dark border-4 rounded-4 bg-white overflow-hidden shadow"
          style={{ width: 360, height: 420 }}
        >
          <iframe
            key={previewKey}
            src={previewSrc}
            title={`${title} mobile preview`}
            sandbox="allow-scripts allow-same-origin"
            onLoad={() => setLoadedKey(previewKey)}
            style={{ width: "100%", height: "100%", border: 0 }}
          />
        </div>
      )}
    </div>
  );
}

export function ThemePreviewModal({
  open,
  onClose,
  themeName,
  previewSrc,
  subtitle,
}: {
  open: boolean;
  onClose: () => void;
  themeName: string;
  previewSrc: string;
  subtitle?: string;
}) {
  const [modalViewport, setModalViewport] = useState<"desktop" | "mobile">("desktop");

  if (!open) return null;

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.72)", zIndex: 1060 }}
      role="dialog"
      aria-modal="true"
      aria-label={`${themeName} live preview`}
    >
      <div className="card shadow-lg w-100 h-100 d-flex flex-column" style={{ maxWidth: 1280, maxHeight: "90vh" }}>
        <div className="card-header bg-white d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 px-3">
          <div>
            <span className="fw-semibold">{themeName}</span>
            {subtitle ? <span className="small text-body-secondary"> · {subtitle}</span> : null}
          </div>
          <div className="d-flex align-items-center gap-2">
            <div className="btn-group btn-group-sm" role="group" aria-label="Full preview viewport">
              <button
                type="button"
                className={`btn ${modalViewport === "desktop" ? "btn-dark" : "btn-outline-secondary"}`}
                onClick={() => setModalViewport("desktop")}
              >
                Desktop
              </button>
              <button
                type="button"
                className={`btn ${modalViewport === "mobile" ? "btn-dark" : "btn-outline-secondary"}`}
                onClick={() => setModalViewport("mobile")}
              >
                Mobile
              </button>
            </div>
            <a href={previewSrc} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-secondary">
              Open in Tab
            </a>
            <button type="button" className="btn btn-sm btn-dark" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        <div className="card-body p-0 overflow-hidden bg-body-tertiary d-flex justify-content-center" style={{ flex: 1 }}>
          <iframe
            key={`${previewSrc}:${modalViewport}`}
            src={previewSrc}
            title={`${themeName} interactive preview`}
            sandbox="allow-scripts allow-same-origin"
            className={modalViewport === "mobile" ? "my-3 border border-dark border-4 rounded-4 shadow bg-white" : "bg-white"}
            style={{
              width: modalViewport === "mobile" ? 390 : "100%",
              height: modalViewport === "mobile" ? "calc(100% - 2rem)" : "100%",
              border: 0,
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** Card thumbnail showing a crisp 16:9 scaled live homepage preview + modal trigger. */
export function ThemeMiniPreview({
  themeId,
  themeName,
}: {
  themeId: string;
  themeName: string;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [wrapWidth, setWrapWidth] = useState(360);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      if (el.clientWidth > 0) setWrapWidth(el.clientWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const src = buildThemePreviewSrc(themeId);
  const scale = Math.min(1, Math.max(0.18, wrapWidth / DESKTOP_VIEWPORT_W));

  return (
    <>
      <div
        ref={wrapRef}
        className="position-relative border-bottom bg-body-tertiary overflow-hidden"
        style={{ height: 185, cursor: "pointer" }}
        onClick={() => setModalOpen(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setModalOpen(true);
          }
        }}
        aria-label={`Preview ${themeName}`}
      >
        {!loaded ? (
          <div className="position-absolute top-50 start-50 translate-middle small text-body-secondary">
            Loading preview...
          </div>
        ) : null}
        <div
          style={{
            width: DESKTOP_VIEWPORT_W,
            height: DESKTOP_VIEWPORT_H,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            pointerEvents: "none",
            background: "#fff",
          }}
        >
          <iframe
            src={src}
            title={`${themeName} thumbnail`}
            sandbox="allow-scripts allow-same-origin"
            loading="lazy"
            onLoad={() => setLoaded(true)}
            style={{ width: DESKTOP_VIEWPORT_W, height: DESKTOP_VIEWPORT_H, border: 0 }}
          />
        </div>
        <div className="position-absolute bottom-0 end-0 m-2 d-flex gap-1">
          <span className="btn btn-sm btn-dark bg-opacity-75 border-0 shadow-sm py-0 px-2" style={{ fontSize: "0.75rem" }}>
            <i className="bi bi-eye me-1" aria-hidden="true" />
            Live Preview
          </span>
        </div>
      </div>

      <ThemePreviewModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        themeName={themeName}
        previewSrc={src}
      />
    </>
  );
}

/** Button for table rows (`Uploaded Website Themes`) to open the live ThemePreviewModal. */
export function ThemePreviewTriggerButton({
  themeId,
  themeName,
  subtitle,
}: {
  themeId: string;
  themeName: string;
  subtitle?: string;
}) {
  const [open, setOpen] = useState(false);
  const src = buildThemePreviewSrc(themeId);

  return (
    <>
      <button
        type="button"
        className="btn btn-outline-primary btn-sm text-nowrap"
        onClick={() => setOpen(true)}
      >
        <i className="bi bi-eye me-1" aria-hidden="true" />
        Preview
      </button>
      <ThemePreviewModal
        open={open}
        onClose={() => setOpen(false)}
        themeName={themeName}
        previewSrc={src}
        subtitle={subtitle}
      />
    </>
  );
}
