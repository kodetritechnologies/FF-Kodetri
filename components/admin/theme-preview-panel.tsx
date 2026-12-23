"use client";

import { useState } from "react";
import {
  buildThemePreviewSrc,
  ThemePreviewFrame,
  ThemePreviewModal,
} from "@/components/theme/theme-preview-modal";

export interface ThemeCategoryFilterOption {
  id: string;
  name: string;
  slug: string;
  description?: string;
}

export interface ThemePreviewOption {
  id: string;
  name: string;
  version: string;
  description: string;
  sampleSummary?: string;
  categories?: Array<{ id: string; name: string; slug: string }>;
}

export function ThemePreviewPanel({
  themes,
  selectedCategory = null,
  selectedThemeId,
  onSelectTheme,
  previewUrl,
  siteName,
  siteType,
  themeError,
}: {
  themes: ThemePreviewOption[];
  selectedCategory?: ThemeCategoryFilterOption | null;
  selectedThemeId: string;
  onSelectTheme: (id: string) => void;
  previewUrl: string;
  siteName: string;
  siteType: "informative" | "ecommerce";
  themeError?: string;
}) {
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [modalOpen, setModalOpen] = useState(false);

  const visibleThemes = selectedCategory
    ? themes.filter((t) => (t.categories ?? []).some((c) => c.id === selectedCategory.id))
    : themes;

  const showBuiltinOption = !selectedCategory || visibleThemes.length === 0;
  const effectiveThemeId =
    selectedThemeId && visibleThemes.some((t) => t.id === selectedThemeId)
      ? selectedThemeId
      : showBuiltinOption
        ? ""
        : visibleThemes[0]?.id ?? "";

  const previewSrc = buildThemePreviewSrc(effectiveThemeId || "builtin", { siteName, siteType });
  const selectedMeta = visibleThemes.find((t) => t.id === effectiveThemeId);
  const selectedTitle = selectedMeta?.name ?? "Built-in design";

  return (
    <div className="u-stack">
      {selectedCategory ? (
        <div className="border rounded bg-light p-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div className="small">
            <span className="text-body-secondary">Website Category:</span>{" "}
            <strong className="text-body">{selectedCategory.name}</strong>
          </div>
          {selectedCategory.description ? (
            <span className="small text-body-secondary">{selectedCategory.description}</span>
          ) : null}
        </div>
      ) : null}

      <div className="row g-3 align-items-start">
        <div className="col-lg-5">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="form-label fs-6 mb-0">
              {selectedCategory
                ? `${selectedCategory.name} Themes (${visibleThemes.length})`
                : `Available Themes (${visibleThemes.length + 1})`}
            </span>
          </div>
          {themeError ? (
            <div className="alert alert-danger py-2 px-3 small mb-2">{themeError}</div>
          ) : null}
          <div
            className="u-stack pe-1"
            style={{ maxHeight: 470, overflowY: "auto" }}
            role="radiogroup"
            aria-label="Theme selection"
          >
            {selectedCategory && visibleThemes.length === 0 ? (
              <div className="border rounded p-3 bg-light small text-body-secondary">
                No approved themes are assigned to &ldquo;{selectedCategory.name}&rdquo; yet. You can
                proceed using the Built-in design below.
              </div>
            ) : null}

            {showBuiltinOption ? (
              <label
                className={`choice-card ${effectiveThemeId === "" ? "is-selected" : ""}`}
                style={{ height: "auto" }}
              >
                <input
                  type="radio"
                  name="reg-theme"
                  className="visually-hidden"
                  checked={effectiveThemeId === ""}
                  onChange={() => onSelectTheme("")}
                />
                <span className="d-block fw-semibold">Built-in design</span>
                <span className="d-block text-body-secondary small">
                  Clean responsive starter layout with full visual page builder.
                </span>
              </label>
            ) : null}

            {visibleThemes.map((t) => (
              <label
                key={t.id}
                className={`choice-card ${effectiveThemeId === t.id ? "is-selected" : ""}`}
                style={{ height: "auto" }}
              >
                <input
                  type="radio"
                  name="reg-theme"
                  className="visually-hidden"
                  checked={effectiveThemeId === t.id}
                  onChange={() => onSelectTheme(t.id)}
                />
                <span className="d-flex align-items-center justify-content-between gap-2 fw-semibold">
                  <span>{t.name}</span>
                  {t.version ? (
                    <span className="badge bg-light text-dark border">v{t.version}</span>
                  ) : null}
                </span>
                <span className="d-block text-body-secondary small">
                  {t.description || `Custom theme "${t.id}"`}
                </span>
                {t.categories && t.categories.length > 0 ? (
                  <span className="d-flex flex-wrap gap-1 mt-1">
                    {t.categories.map((cat) => (
                      <span
                        key={cat.id}
                        className="badge bg-primary-subtle text-primary border border-primary-subtle"
                      >
                        {cat.name}
                      </span>
                    ))}
                  </span>
                ) : null}
                {t.sampleSummary ? (
                  <span className="d-block text-primary small mt-1">{t.sampleSummary}</span>
                ) : null}
              </label>
            ))}
          </div>
        </div>

        <div className="col-lg-7">
          <div className="card border shadow-sm overflow-hidden">
            <div className="card-header bg-light py-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <div className="d-flex align-items-center gap-2 min-w-0">
                <span className="d-inline-flex gap-1" aria-hidden="true">
                  <span
                    className="rounded-circle bg-danger opacity-75"
                    style={{ width: 9, height: 9, display: "inline-block" }}
                  />
                  <span
                    className="rounded-circle bg-warning opacity-75"
                    style={{ width: 9, height: 9, display: "inline-block" }}
                  />
                  <span
                    className="rounded-circle bg-success opacity-75"
                    style={{ width: 9, height: 9, display: "inline-block" }}
                  />
                </span>
                <code className="small text-body-secondary text-truncate" style={{ maxWidth: 210 }}>
                  {previewUrl}
                </code>
              </div>

              <div className="d-flex align-items-center gap-1 flex-wrap">
                <div className="btn-group btn-group-sm" role="group" aria-label="Preview viewport">
                  <button
                    type="button"
                    className={`btn ${viewport === "desktop" ? "btn-dark" : "btn-outline-secondary"}`}
                    onClick={() => setViewport("desktop")}
                  >
                    Desktop
                  </button>
                  <button
                    type="button"
                    className={`btn ${viewport === "mobile" ? "btn-dark" : "btn-outline-secondary"}`}
                    onClick={() => setViewport("mobile")}
                  >
                    Mobile
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => setModalOpen(true)}
                >
                  Full Preview
                </button>
                <a
                  href={previewSrc}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm btn-outline-secondary"
                >
                  New Tab
                </a>
              </div>
            </div>

            <ThemePreviewFrame previewSrc={previewSrc} title={selectedTitle} viewport={viewport} />

            <div className="card-footer bg-white py-2 px-3 small text-body-secondary">
              <strong className="text-body">
                {selectedMeta ? `${selectedMeta.name} (v${selectedMeta.version || "1.0.0"})` : "Built-in design"}
              </strong>
              {selectedMeta?.sampleSummary ? ` — ${selectedMeta.sampleSummary}` : ""}
              <span className="d-block">
                You can enable dummy data on the next (final) step, or launch with the theme layout
                only.
              </span>
            </div>
          </div>
        </div>

        <ThemePreviewModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          themeName={selectedTitle}
          previewSrc={previewSrc}
          subtitle={`Live Preview (${previewUrl})`}
        />
      </div>
    </div>
  );
}
