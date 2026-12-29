"use client";

import { useEffect, useRef, useState } from "react";

const DESKTOP_VIEWPORT_W = 1280;
const DESKTOP_VIEWPORT_H = 820;

const PHONE_SCREEN_W = 375;
const PHONE_SCREEN_H = 680;
const PHONE_FRAME_W = 399; // 375 screen + 12px bezel left/right
const PHONE_FRAME_H = 748; // 28px top bar + 680px iframe + 16px bottom bar + 24px vertical bezel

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

function appendPreviewFlag(src: string, flag: string): string {
  return src.includes("?") ? `${src}&${flag}` : `${src}?${flag}`;
}

function injectHideScrollbar(iframe: HTMLIFrameElement | null) {
  try {
    const doc = iframe?.contentDocument;
    if (!doc?.head || doc.getElementById("platform-preview-hide-scrollbar")) return;
    const style = doc.createElement("style");
    style.id = "platform-preview-hide-scrollbar";
    style.textContent = `
      html, body, * {
        scrollbar-width: none !important;
        -ms-overflow-style: none !important;
      }
      html::-webkit-scrollbar,
      body::-webkit-scrollbar,
      *::-webkit-scrollbar {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
      }
    `;
    doc.head.appendChild(style);
  } catch {
    // Ignore cross-origin frame access if external
  }
}

function MobilePhoneMockup({
  src,
  title,
  scale,
  onLoad,
}: {
  src: string;
  title: string;
  scale: number;
  onLoad?: () => void;
}) {
  const scaledW = Math.round(PHONE_FRAME_W * scale);
  const scaledH = Math.round(PHONE_FRAME_H * scale);

  return (
    <div
      style={{
        width: scaledW,
        height: scaledH,
        position: "relative",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: PHONE_FRAME_W,
          height: PHONE_FRAME_H,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          borderRadius: 46,
          padding: 12,
          background: "linear-gradient(145deg, #2b313d 0%, #151821 55%, #0c0e14 100%)",
          boxShadow:
            "inset 0 0 0 1.5px rgba(255,255,255,0.16), 0 24px 48px rgba(15, 23, 42, 0.34), 0 4px 14px rgba(15, 23, 42, 0.18)",
          position: "relative",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Left Side Volume Rockers */}
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            left: -3,
            top: 108,
            width: 3,
            height: 28,
            borderRadius: "3px 0 0 3px",
            background: "#2d3340",
          }}
        />
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            left: -3,
            top: 152,
            width: 3,
            height: 46,
            borderRadius: "3px 0 0 3px",
            background: "#2d3340",
          }}
        />
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            left: -3,
            top: 208,
            width: 3,
            height: 46,
            borderRadius: "3px 0 0 3px",
            background: "#2d3340",
          }}
        />
        {/* Right Side Power Button */}
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            right: -3,
            top: 164,
            width: 3,
            height: 64,
            borderRadius: "0 3px 3px 0",
            background: "#2d3340",
          }}
        />

        {/* Inner Phone Screen */}
        <div
          style={{
            flex: 1,
            background: "#ffffff",
            borderRadius: 36,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            boxShadow: "inset 0 0 0 1px rgba(15, 23, 42, 0.08)",
          }}
        >
          {/* Phone Top Status Bar & Dynamic Island */}
          <div
            aria-hidden="true"
            style={{
              height: 28,
              background: "#ffffff",
              borderBottom: "1px solid rgba(15, 23, 42, 0.06)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingInline: 20,
              flexShrink: 0,
              userSelect: "none",
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 700, color: "#0f172a", letterSpacing: "0.02em" }}>
              9:41
            </span>
            <span
              style={{
                width: 82,
                height: 18,
                borderRadius: 999,
                background: "#0f1218",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "flex-end",
                paddingRight: 7,
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: "radial-gradient(circle at 35% 35%, #38bdf8, #1e293b 70%)",
                }}
              />
            </span>
            <span className="d-inline-flex align-items-center gap-1" style={{ color: "#0f172a" }}>
              <span
                style={{
                  display: "inline-block",
                  width: 14,
                  height: 8,
                  border: "1.2px solid #0f172a",
                  borderRadius: 2.5,
                  padding: 1,
                }}
              >
                <span
                  style={{
                    display: "block",
                    width: "100%",
                    height: "100%",
                    background: "#0f172a",
                    borderRadius: 1,
                  }}
                />
              </span>
            </span>
          </div>

          {/* Mobile Viewport Iframe (scrollbar hidden) */}
          <iframe
            src={src}
            title={title}
            sandbox="allow-scripts allow-same-origin"
            onLoad={(e) => {
              injectHideScrollbar(e.currentTarget);
              onLoad?.();
            }}
            style={{
              width: PHONE_SCREEN_W,
              height: PHONE_SCREEN_H,
              flex: 1,
              border: 0,
              display: "block",
              background: "#fff",
            }}
          />

          {/* Bottom Home Indicator */}
          <div
            aria-hidden="true"
            style={{
              height: 16,
              background: "#ffffff",
              borderTop: "1px solid rgba(15, 23, 42, 0.05)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <span
              style={{
                width: 112,
                height: 4,
                borderRadius: 999,
                background: "rgba(15, 23, 42, 0.28)",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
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

  const embedSrc = appendPreviewFlag(previewSrc, "hideScrollbar=1");
  const previewKey = `${embedSrc}:${viewport}`;
  const loading = loadedKey !== previewKey;
  const desktopScale = Math.min(1, Math.max(0.2, containerWidth / DESKTOP_VIEWPORT_W));
  const desktopHeight = Math.max(260, Math.round(DESKTOP_VIEWPORT_H * desktopScale));

  const mobileStageH = 500;
  const mobileScale = Math.min(
    (mobileStageH - 24) / PHONE_FRAME_H,
    Math.max(0.35, (containerWidth - 24) / PHONE_FRAME_W),
    1,
  );

  return (
    <div
      ref={frameWrapRef}
      className="position-relative bg-body-tertiary d-flex align-items-center justify-content-center"
      style={{
        height: viewport === "desktop" ? desktopHeight : mobileStageH,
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
            src={embedSrc}
            title={`${title} desktop preview`}
            sandbox="allow-scripts allow-same-origin"
            onLoad={(e) => {
              injectHideScrollbar(e.currentTarget);
              setLoadedKey(previewKey);
            }}
            style={{ width: DESKTOP_VIEWPORT_W, height: DESKTOP_VIEWPORT_H, border: 0 }}
          />
        </div>
      ) : (
        <MobilePhoneMockup
          key={previewKey}
          src={embedSrc}
          title={`${title} mobile preview`}
          scale={mobileScale}
          onLoad={() => setLoadedKey(previewKey)}
        />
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
  const modalBodyRef = useRef<HTMLDivElement | null>(null);
  const [bodyBox, setBodyBox] = useState({ width: 1000, height: 760 });

  useEffect(() => {
    if (!open) return;
    const el = modalBodyRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setBodyBox({ width: el.clientWidth, height: el.clientHeight });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, modalViewport]);

  if (!open) return null;

  const embedSrc = appendPreviewFlag(previewSrc, "hideScrollbar=1");
  const mobileScale = Math.min(
    1,
    Math.max(0.42, (bodyBox.height - 28) / PHONE_FRAME_H),
    Math.max(0.42, (bodyBox.width - 28) / PHONE_FRAME_W),
  );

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
        <div
          ref={modalBodyRef}
          className="card-body p-0 overflow-hidden bg-body-tertiary d-flex align-items-center justify-content-center"
          style={{ flex: 1 }}
        >
          {modalViewport === "mobile" ? (
            <MobilePhoneMockup
              key={`${embedSrc}:mobile`}
              src={embedSrc}
              title={`${themeName} mobile preview`}
              scale={mobileScale}
            />
          ) : (
            <iframe
              key={`${embedSrc}:desktop`}
              src={embedSrc}
              title={`${themeName} interactive preview`}
              sandbox="allow-scripts allow-same-origin"
              className="bg-white"
              onLoad={(e) => injectHideScrollbar(e.currentTarget)}
              style={{
                width: "100%",
                height: "100%",
                border: 0,
              }}
            />
          )}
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
  const thumbSrc = appendPreviewFlag(src, "hideScrollbar=1");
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
            src={thumbSrc}
            title={`${themeName} thumbnail`}
            sandbox="allow-scripts allow-same-origin"
            loading="lazy"
            onLoad={(e) => {
              injectHideScrollbar(e.currentTarget);
              setLoaded(true);
            }}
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
