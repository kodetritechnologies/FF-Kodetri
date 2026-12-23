"use client";

import { useState } from "react";
import { FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import {
  ADMIN_THEME_PRESETS,
  DEFAULT_ADMIN_THEME,
  buildAdminThemeCss,
  normalizeAdminTheme,
  type AdminThemeSettings,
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
  const [draft, setDraft] = useState<AdminThemeSettings>(() => normalizeAdminTheme(values));
  const [prevValuesKey, setPrevValuesKey] = useState(() => JSON.stringify(values));

  const valuesKey = JSON.stringify(values);
  if (prevValuesKey !== valuesKey) {
    setPrevValuesKey(valuesKey);
    setDraft(normalizeAdminTheme(values));
  }

  const isDirty = JSON.stringify(draft) !== valuesKey;
  const previewCss = isDirty ? buildAdminThemeCss(draft) : "";

  const selectPreset = (presetId: string) => {
    const found = ADMIN_THEME_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setDraft({
      preset: found.id,
      primary: found.primary,
      sidebar: found.sidebar,
      background: found.background,
      accent: found.accent,
    });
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
      <input type="hidden" name="primary" value={draft.primary} />
      <input type="hidden" name="sidebar" value={draft.sidebar} />
      <input type="hidden" name="background" value={draft.background} />
      <input type="hidden" name="accent" value={draft.accent} />

      <fieldset disabled={readOnly} className="u-stack border-0 p-0 m-0">
        <div className="card">
          <div className="card-header card-header-primary d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <div className="fw-semibold">Admin Color Presets</div>
              <div className="small opacity-75">
                Choose a preset palette or customize colors below. Changes apply only to this website&apos;s admin panel.
              </div>
            </div>
            {isDirty ? (
              <span className="badge bg-light text-dark border-0 shadow-sm">
                Live preview active
              </span>
            ) : null}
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

            <div className="mt-3 p-3 border rounded bg-white d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div className="d-flex flex-wrap align-items-center gap-2">
                <span className="small text-body-secondary me-1">Preview:</span>
                <button type="button" className="btn btn-primary btn-sm">
                  Primary Button
                </button>
                <button type="button" className="btn btn-outline-primary btn-sm">
                  Outline
                </button>
                <a href="#preview" className="small ms-1" onClick={(e) => e.preventDefault()}>
                  Sample Link
                </a>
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
        </div>
      </fieldset>
    </form>
  );
}
