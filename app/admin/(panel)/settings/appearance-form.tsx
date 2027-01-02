"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import {
  ADMIN_THEME_PRESETS,
  ADMIN_UI_DESIGNS,
  DEFAULT_ADMIN_THEME,
  buildAdminThemeCss,
  normalizeAdminTheme,
  type AdminThemeSettings,
  type AdminUiStyleId,
} from "@/lib/admin/palette";
import { saveAdminThemeAction } from "./actions";

const COLOR_FIELDS: Array<{
  key: keyof Pick<AdminThemeSettings, "primary" | "sidebar" | "background" | "accent">;
  label: string;
  hint: string;
}> = [
  { key: "primary", label: "Primary Color", hint: "Buttons, card & table headers, links & focus ring" },
  { key: "sidebar", label: "Sidebar Color", hint: "Left navigation background & borders" },
  { key: "background", label: "Page Background", hint: "Admin workspace canvas background" },
  { key: "accent", label: "Highlight Accent", hint: "Sidebar section labels & avatar ring" },
];

export function AppearanceForm({
  values,
  readOnly,
}: {
  values: AdminThemeSettings;
  readOnly: boolean;
}) {
  const [state, action] = useFormAction(saveAdminThemeAction);
  const [activeTab, setActiveTab] = useState<"palettes" | "design">("palettes");
  const [draft, setDraft] = useState<AdminThemeSettings>(() => normalizeAdminTheme(values));
  const [prevValuesKey, setPrevValuesKey] = useState(() => JSON.stringify(values));

  const valuesKey = JSON.stringify(values);
  if (prevValuesKey !== valuesKey) {
    setPrevValuesKey(valuesKey);
    setDraft(normalizeAdminTheme(values));
  }

  const isDirty = JSON.stringify(draft) !== valuesKey;
  const previewCss = isDirty ? buildAdminThemeCss(draft) : "";

  useEffect(() => {
    const frame = document.querySelector(".app-frame");
    if (!frame) return;
    frame.setAttribute("data-admin-ui", draft.design);
    return () => {
      frame.setAttribute("data-admin-ui", normalizeAdminTheme(values).design);
    };
  }, [draft.design, values]);

  const selectPreset = (presetId: string) => {
    const found = ADMIN_THEME_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setDraft((prev) => ({
      ...prev,
      preset: found.id,
      primary: found.primary,
      sidebar: found.sidebar,
      background: found.background,
      accent: found.accent,
    }));
  };

  const selectDesign = (designId: AdminUiStyleId) => {
    setDraft((prev) => ({ ...prev, design: designId }));
  };

  const setColor = (
    key: keyof Pick<AdminThemeSettings, "primary" | "sidebar" | "background" | "accent">,
    hex: string,
  ) => {
    setDraft((prev) => normalizeAdminTheme({ ...prev, preset: "custom", [key]: hex }));
  };

  return (
    <form action={action} className="u-medium u-stack" noValidate>
      {previewCss ? <style id="admin-palette-preview">{previewCss}</style> : null}
      <FormMessage state={state} />

      <input type="hidden" name="preset" value={draft.preset} />
      <input type="hidden" name="design" value={draft.design} />
      <input type="hidden" name="primary" value={draft.primary} />
      <input type="hidden" name="sidebar" value={draft.sidebar} />
      <input type="hidden" name="background" value={draft.background} />
      <input type="hidden" name="accent" value={draft.accent} />

      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="nav nav-pills gap-2" role="tablist" aria-label="Appearance sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "palettes"}
            className={`nav-link ${activeTab === "palettes" ? "active fw-semibold" : "border bg-white"}`}
            onClick={() => setActiveTab("palettes")}
          >
            <i className="bi bi-palette2 me-2" aria-hidden="true" />
            Color Palettes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "design"}
            className={`nav-link ${activeTab === "design" ? "active fw-semibold" : "border bg-white"}`}
            onClick={() => setActiveTab("design")}
          >
            <i className="bi bi-window-desktop me-2" aria-hidden="true" />
            UI Design
          </button>
        </div>

        {!readOnly ? (
          <div className="d-flex flex-wrap align-items-center gap-2">
            <SubmitButton name="intent" value="save" className="btn-sm">
              Save Appearance
            </SubmitButton>
            <button
              type="submit"
              name="intent"
              value="reset"
              className="btn btn-outline-secondary btn-sm"
              onClick={() => setDraft(DEFAULT_ADMIN_THEME)}
            >
              Reset
            </button>
          </div>
        ) : null}
      </div>

      <fieldset disabled={readOnly} className="u-stack border-0 p-0 m-0">
        {activeTab === "palettes" ? (
          <>
            <div className="card">
              <div className="card-header card-header-primary">
                <div className="fw-semibold">Admin Color Presets</div>
                <div className="small opacity-75">
                  Choose a preset palette or customize colors below. Click Save Appearance to apply permanently.
                </div>
              </div>
              <div className="card-body">
                <div className="u-grid-3">
                  {ADMIN_THEME_PRESETS.map((preset) => {
                    const selected = draft.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => selectPreset(preset.id)}
                        className={`choice-card text-start bg-white ${selected ? "is-selected" : ""}`}
                        aria-pressed={selected}
                      >
                        <div className="d-flex justify-content-between align-items-center gap-2 mb-2">
                          <span className="fw-semibold small">{preset.name}</span>
                          {selected ? (
                            <i className="bi bi-check-circle-fill text-primary" aria-hidden="true" />
                          ) : null}
                        </div>
                        <div className="d-flex align-items-center gap-1 mb-2" aria-hidden="true">
                          <span
                            className="colour-dot"
                            style={{ backgroundColor: preset.sidebar, width: 18, height: 18 }}
                            title="Sidebar"
                          />
                          <span
                            className="colour-dot"
                            style={{ backgroundColor: preset.primary, width: 18, height: 18 }}
                            title="Primary"
                          />
                          <span
                            className="colour-dot"
                            style={{ backgroundColor: preset.background, width: 18, height: 18 }}
                            title="Background"
                          />
                          <span
                            className="colour-dot"
                            style={{ backgroundColor: preset.accent, width: 18, height: 18 }}
                            title="Accent"
                          />
                        </div>
                        <div className="small text-body-secondary">{preset.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header card-header-primary d-flex justify-content-between align-items-center">
                <span className="fw-semibold">Custom Colors</span>
                <span className="badge bg-light text-dark border-0 text-capitalize">
                  {draft.preset === "custom" ? "Custom Palette" : `${draft.preset} preset`}
                </span>
              </div>
              <div className="card-body">
                <div className="u-grid-2">
                  {COLOR_FIELDS.map((field) => (
                    <div
                      key={field.key}
                      className="d-flex align-items-center justify-content-between gap-3 p-2 border rounded"
                    >
                      <div className="min-w-0">
                        <label htmlFor={`color-${field.key}`} className="form-label fw-semibold mb-0">
                          {field.label}
                        </label>
                        <div className="small text-body-secondary">{field.hint}</div>
                      </div>
                      <div className="d-flex align-items-center gap-2 flex-shrink-0">
                        <code className="small text-uppercase">{draft[field.key]}</code>
                        <input
                          id={`color-${field.key}`}
                          type="color"
                          className="form-control form-control-color p-1"
                          value={draft[field.key]}
                          onChange={(e) => setColor(field.key, e.target.value)}
                          aria-label={field.label}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="card">
              <div className="card-header card-header-primary">
                <div className="fw-semibold">Admin UI Design</div>
                <div className="small opacity-75">
                  Choose from 12 distinct panel styles — Glassmorphism, Minimal Wireframe, Bento Accent, Carbon Dark, Bold Geometric, Soft Pill, or Compact Pro.
                </div>
              </div>
            <div className="card-body">
              <div className="u-grid-3">
                {ADMIN_UI_DESIGNS.map((design) => {
                  const selected = draft.design === design.id;
                  return (
                    <button
                      key={design.id}
                      type="button"
                      onClick={() => selectDesign(design.id)}
                      className={`choice-card text-start bg-white ${selected ? "is-selected" : ""}`}
                      aria-pressed={selected}
                    >
                      <div className="ui-design-thumb mb-2">
                        <Image
                          src={design.image}
                          alt={`${design.name} admin panel design sample`}
                          width={640}
                          height={360}
                          loading="eager"
                          unoptimized
                        />
                      </div>
                      <div className="d-flex justify-content-between align-items-center gap-2 mb-1">
                        <span className="fw-semibold small">{design.name}</span>
                        {selected ? (
                          <i className="bi bi-check-circle-fill text-primary" aria-hidden="true" />
                        ) : null}
                      </div>
                      <div className="small text-body-secondary">{design.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div className="card">
          <div className="card-footer bg-white d-flex flex-wrap justify-content-between align-items-center gap-2 border-0 py-3">
            <div className="small text-body-secondary">
              Save your selected Color Palette and UI Design to apply across this website&apos;s admin panel.
            </div>
            <div className="d-flex flex-wrap gap-2">
              <SubmitButton name="intent" value="save">
                Save Appearance
              </SubmitButton>
              <button
                type="submit"
                name="intent"
                value="reset"
                className="btn btn-outline-secondary"
                onClick={() => setDraft(DEFAULT_ADMIN_THEME)}
              >
                Reset to Default
              </button>
            </div>
          </div>
        </div>
      </fieldset>
    </form>
  );
}
