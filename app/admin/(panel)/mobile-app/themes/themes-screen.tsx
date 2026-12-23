"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Swal from "sweetalert2";
import type { MobileTheme } from "@/lib/mobile-app/themes";
import { activateThemeAction } from "./actions";

/** A small phone drawn in the theme's colours, in place of a screenshot. */
function ThemeShot({ theme }: { theme: MobileTheme }) {
  const c = theme.colors.light;
  return (
    <div className="mab-theme-shot d-flex justify-content-center align-items-center" style={{ background: c.surface }}>
      <div style={{ width: 150, height: 300, borderRadius: 22, border: "6px solid #1c1f24", background: c.background, overflow: "hidden", display: "flex", flexDirection: "column" }}>
        <div style={{ background: c.primary, color: c.onPrimary, fontSize: 11, fontWeight: 600, padding: "10px 8px" }}>{theme.name}</div>
        <div style={{ margin: 8, height: 14, borderRadius: 7, background: c.surface, border: `1px solid ${c.primary}33` }} />
        <div style={{ margin: "0 8px", height: 64, borderRadius: 10, background: `linear-gradient(135deg, ${c.primary}, ${c.secondary})` }} />
        <div style={{ display: "flex", gap: 6, margin: 8 }}>
          {[0, 1, 2, 3].map((index) => (
            <div key={index} style={{ width: 24, height: 24, borderRadius: "50%", background: index % 2 ? c.secondary : c.primary, opacity: 0.85 }} />
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, margin: "0 8px" }}>
          {[0, 1, 2, 3].map((index) => (
            <div key={index} style={{ height: 52, borderRadius: 8, background: c.surface }} />
          ))}
        </div>
        <div style={{ marginTop: "auto", display: "flex", justifyContent: "space-around", padding: 6, background: c.surface }}>
          {[0, 1, 2, 3].map((index) => (
            <div key={index} style={{ width: 12, height: 12, borderRadius: 3, background: index === 0 ? c.primary : `${c.onSurface}44` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ThemesScreen({ themes, active, canActivate }: { themes: MobileTheme[]; active: string; canActivate: boolean }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const shown = themes.filter((theme) => theme.name.toLowerCase().includes(search.toLowerCase()));
  const activate = async (theme: MobileTheme) => {
    const answer = await Swal.fire({
      title: `Activate ${theme.name}?`,
      html: "The app's colours change to this theme's colours. Your screens, sliders, FAQs, forms and modules are kept.",
      input: "checkbox",
      inputValue: 1,
      inputPlaceholder: "Also add sample screens for screens you have not built yet",
      showCancelButton: true,
      confirmButtonText: "Activate",
      confirmButtonColor: "#f27f0c",
    });
    if (!answer.isConfirmed) return;
    void Swal.fire({ title: "Activating Theme...", text: "Please wait while we activate the selected theme.", allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    const result = await activateThemeAction(theme.slug, answer.value === 1);
    if (!result.ok) return void Swal.fire({ icon: "error", title: "Error", text: result.message });
    await Swal.fire({ icon: "success", title: "Theme Activated!", text: result.message, confirmButtonText: "OK" });
    router.refresh();
  };
  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h4 className="mb-0">Select Your Theme</h4>
        <div className="d-flex align-items-center gap-2">
          <div className="input-group" style={{ maxWidth: 280 }}>
            <span className="input-group-text bg-transparent">
              <i className="bi bi-search" aria-hidden="true" />
            </span>
            <input className="form-control" placeholder="Search mobile themes..." aria-label="Search mobile themes" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <span className="badge text-bg-light border">{shown.length} Themes</span>
        </div>
      </div>
      <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-3 row-cols-xxl-4 g-3">
        {shown.map((theme) => {
          const isActive = theme.slug === active;
          return (
            <div className="col" key={theme.slug}>
              <div className={`card mab-theme-card h-100 ${isActive ? "is-active" : ""}`} data-testid="theme-card">
                <div className="position-relative">
                  <ThemeShot theme={theme} />
                  <span className="badge text-bg-dark position-absolute" style={{ top: 10, left: 10 }}>
                    v{theme.version}
                  </span>
                  {isActive ? (
                    <span className="badge rounded-pill position-absolute" style={{ top: 10, right: 10, background: "#f27f0c" }}>
                      <i className="bi bi-check-lg" aria-hidden="true" /> Active
                    </span>
                  ) : null}
                </div>
                <div className="card-body">
                  <div className="fw-semibold">{theme.name}</div>
                  <div className="small text-body-secondary">{theme.description}</div>
                </div>
                <div className="card-footer bg-transparent">
                  {isActive ? (
                    <button type="button" className="btn btn-warning w-100" disabled>
                      Active
                    </button>
                  ) : (
                    <button type="button" className="btn btn-outline-primary w-100" disabled={!canActivate} onClick={() => void activate(theme)}>
                      Activate
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
