export interface AdminThemePreset {
  id: string;
  name: string;
  description: string;
  primary: string;
  sidebar: string;
  background: string;
  accent: string;
}

export interface AdminThemeSettings {
  preset: string;
  primary: string;
  sidebar: string;
  background: string;
  accent: string;
}

export const ADMIN_THEME_PRESETS: AdminThemePreset[] = [
  {
    id: "kodetri",
    name: "Kodetri Vyapaar Slate & Rust",
    description: "Slate #0F172A headings & sidebar, #C2410C primary buttons, #2563EB links, #F8FAFC background.",
    primary: "#c2410c",
    sidebar: "#0f172a",
    background: "#f8fafc",
    accent: "#2563eb",
  },
  {
    id: "forest",
    name: "Forest Canopy",
    description: "Rich forest green with warm gold accents.",
    primary: "#2f6b3a",
    sidebar: "#1d4a26",
    background: "#ffffff",
    accent: "#f0c35a",
  },
  {
    id: "ocean",
    name: "Ocean Blue",
    description: "Crisp cobalt buttons with matching deep cobalt sidebar.",
    primary: "#1d63b8",
    sidebar: "#12417d",
    background: "#ffffff",
    accent: "#38bdf8",
  },
  {
    id: "indigo",
    name: "Royal Indigo",
    description: "Modern violet-indigo accent with matching indigo sidebar.",
    primary: "#5b46d6",
    sidebar: "#37298f",
    background: "#ffffff",
    accent: "#c4b5fd",
  },
  {
    id: "crimson",
    name: "Crimson Rose",
    description: "Bold berry accent with matching deep crimson sidebar.",
    primary: "#c22b4c",
    sidebar: "#7a1930",
    background: "#ffffff",
    accent: "#fda4af",
  },
  {
    id: "amber",
    name: "Warm Amber",
    description: "Rich terracotta-amber accent with warm amber sidebar.",
    primary: "#b45309",
    sidebar: "#713306",
    background: "#ffffff",
    accent: "#fcd34d",
  },
  {
    id: "slate",
    name: "Charcoal Slate",
    description: "Clean neutral slate for a minimal monochrome look.",
    primary: "#334155",
    sidebar: "#1e293b",
    background: "#ffffff",
    accent: "#38bdf8",
  },
  {
    id: "teal",
    name: "Teal Lagoon",
    description: "Fresh sea-teal accent with matching deep teal sidebar.",
    primary: "#0f766e",
    sidebar: "#0c4f4a",
    background: "#ffffff",
    accent: "#5eead4",
  },
  {
    id: "sunset",
    name: "Sunset Coral",
    description: "Energetic coral-orange accent with warm coral sidebar.",
    primary: "#dc4c2e",
    sidebar: "#8f2c18",
    background: "#ffffff",
    accent: "#fdba74",
  },
  {
    id: "light",
    name: "Clean Light",
    description: "Crisp white sidebar with clean royal blue controls.",
    primary: "#2563eb",
    sidebar: "#ffffff",
    background: "#ffffff",
    accent: "#93c5fd",
  },
  {
    id: "midnight",
    name: "Midnight Cyan",
    description: "Deep cyan-blue sidebar paired with bright sky-cyan.",
    primary: "#0284c7",
    sidebar: "#075985",
    background: "#ffffff",
    accent: "#7dd3fc",
  },
  {
    id: "violet",
    name: "Plum Violet",
    description: "Vibrant orchid violet with matching deep plum sidebar.",
    primary: "#9333ea",
    sidebar: "#581c87",
    background: "#ffffff",
    accent: "#f0abfc",
  },
  {
    id: "espresso",
    name: "Coffee Espresso",
    description: "Warm roasted mocha accent with matching espresso sidebar.",
    primary: "#7c4a2d",
    sidebar: "#4e2c19",
    background: "#ffffff",
    accent: "#f3c68f",
  },
  {
    id: "emerald",
    name: "Emerald Mint",
    description: "Fresh emerald buttons with matching botanical emerald sidebar.",
    primary: "#059669",
    sidebar: "#065f46",
    background: "#ffffff",
    accent: "#6ee7b7",
  },
  {
    id: "arctic",
    name: "Arctic Aqua",
    description: "Crisp ocean-aqua controls with deep fjord cyan sidebar.",
    primary: "#0e7490",
    sidebar: "#155e75",
    background: "#ffffff",
    accent: "#67e8f9",
  },
  {
    id: "sapphire",
    name: "Sapphire Navy",
    description: "Bold sapphire primary with rich midnight-navy sidebar.",
    primary: "#1e40af",
    sidebar: "#172554",
    background: "#ffffff",
    accent: "#60a5fa",
  },
  {
    id: "magenta",
    name: "Magenta Berry",
    description: "Vibrant magenta accent with matching raspberry sidebar.",
    primary: "#db2777",
    sidebar: "#831843",
    background: "#ffffff",
    accent: "#f9a8d4",
  },
  {
    id: "ruby",
    name: "Ruby Velvet",
    description: "Clean ruby red headers paired with deep crimson-red sidebar.",
    primary: "#dc2626",
    sidebar: "#7f1d1d",
    background: "#ffffff",
    accent: "#fca5a5",
  },
  {
    id: "burgundy",
    name: "Wine Burgundy",
    description: "Classic claret burgundy buttons with dark velvet-rose sidebar.",
    primary: "#881337",
    sidebar: "#4c0519",
    background: "#ffffff",
    accent: "#fda4af",
  },
  {
    id: "olive",
    name: "Olive Sage",
    description: "Earthy woodland olive with matched sage-moss sidebar.",
    primary: "#4d7c0f",
    sidebar: "#365314",
    background: "#ffffff",
    accent: "#bef264",
  },
  {
    id: "ochre",
    name: "Ochre Gold",
    description: "Warm golden ochre controls with rich bronze-gold sidebar.",
    primary: "#a16207",
    sidebar: "#5c3905",
    background: "#ffffff",
    accent: "#fde047",
  },
  {
    id: "copper",
    name: "Copper Bronze",
    description: "Metallic terracotta copper with deep roasted rust sidebar.",
    primary: "#9a3412",
    sidebar: "#5c200b",
    background: "#ffffff",
    accent: "#fdba74",
  },
  {
    id: "orchid",
    name: "Orchid Fuchsia",
    description: "Modern electric orchid with deep mulberry-fuchsia sidebar.",
    primary: "#c026d3",
    sidebar: "#701a75",
    background: "#ffffff",
    accent: "#f5d0fe",
  },
  {
    id: "denim",
    name: "Steel Denim",
    description: "Cool matte steel-denim controls with slate-blue sidebar.",
    primary: "#475569",
    sidebar: "#334155",
    background: "#ffffff",
    accent: "#cbd5e1",
  },
  {
    id: "noir",
    name: "Noir Gold",
    description: "Sleek graphite monochrome paired with champagne gold accent.",
    primary: "#27272a",
    sidebar: "#18181b",
    background: "#ffffff",
    accent: "#fbbf24",
  },
];

export const DEFAULT_ADMIN_THEME: AdminThemeSettings = {
  preset: ADMIN_THEME_PRESETS[0].id,
  primary: ADMIN_THEME_PRESETS[0].primary,
  sidebar: ADMIN_THEME_PRESETS[0].sidebar,
  background: ADMIN_THEME_PRESETS[0].background,
  accent: ADMIN_THEME_PRESETS[0].accent,
};

export const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

function safeHex(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().toLowerCase();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

export function normalizeAdminTheme(
  input?: Partial<AdminThemeSettings> | null,
): AdminThemeSettings {
  const presetId = typeof input?.preset === "string" ? input.preset.trim().toLowerCase() : "";
  const preset = ADMIN_THEME_PRESETS.find((p) => p.id === presetId);
  if (preset) {
    return {
      preset: preset.id,
      primary: preset.primary,
      sidebar: preset.sidebar,
      background: preset.background,
      accent: preset.accent,
    };
  }
  const primary = safeHex(input?.primary, DEFAULT_ADMIN_THEME.primary);
  const sidebar = safeHex(input?.sidebar, DEFAULT_ADMIN_THEME.sidebar);
  const background = safeHex(input?.background, DEFAULT_ADMIN_THEME.background);
  const accent = safeHex(input?.accent, DEFAULT_ADMIN_THEME.accent);
  const matched = ADMIN_THEME_PRESETS.find(
    (p) =>
      p.primary === primary &&
      p.sidebar === sidebar &&
      p.background === background &&
      p.accent === accent,
  );
  return {
    preset: matched ? matched.id : "custom",
    primary,
    sidebar,
    background,
    accent,
  };
}

export function isDefaultAdminTheme(theme: AdminThemeSettings): boolean {
  return (
    theme.primary === DEFAULT_ADMIN_THEME.primary &&
    theme.sidebar === DEFAULT_ADMIN_THEME.sidebar &&
    theme.background === DEFAULT_ADMIN_THEME.background &&
    theme.accent === DEFAULT_ADMIN_THEME.accent
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

function mixHex(hexA: string, hexB: string, weightA: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex(r1 * w + r2 * (1 - w), g1 * w + g2 * (1 - w), b1 * w + b2 * (1 - w));
}

function relativeLuminance(hex: string): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function deriveAdminThemeVars(raw: AdminThemeSettings): Record<string, string> {
  const theme = normalizeAdminTheme(raw);
  const isKodetri = theme.preset === "kodetri" || (
    theme.primary === "#c2410c" &&
    theme.sidebar === "#0f172a" &&
    theme.background === "#f8fafc"
  );
  const [pr, pg, pb] = hexToRgb(theme.primary);
  const [sr, sg, sb] = hexToRgb(theme.sidebar);
  const [ar, ag, ab] = hexToRgb(theme.accent);

  const sidebarLight = relativeLuminance(theme.sidebar) > 0.45;
  const sidebarBgTop = isKodetri
    ? "#0f172a"
    : sidebarLight
      ? theme.sidebar
      : mixHex(theme.sidebar, theme.primary, 0.88);
  const sidebarBgBottom = isKodetri
    ? "#0f172a"
    : sidebarLight
      ? mixHex(theme.sidebar, theme.background, 0.72)
      : mixHex(theme.sidebar, "#000000", 0.88);

  const darkAnchor = sidebarLight ? theme.primary : theme.sidebar;
  const brand900 = isKodetri ? "#0f172a" : mixHex(darkAnchor, "#000000", 0.6);
  const brand800 = isKodetri ? "#1e293b" : sidebarLight ? mixHex(theme.primary, "#000000", 0.68) : theme.sidebar;
  const brand700 = isKodetri ? "#9a3412" : sidebarLight ? theme.primary : mixHex(theme.sidebar, theme.primary, 0.48);
  const brand600 = theme.primary;
  const brand500 = isKodetri ? "#2563eb" : mixHex(theme.primary, "#ffffff", 0.85);
  const brand100 = isKodetri ? "#eff6ff" : mixHex(theme.primary, "#ffffff", 0.14);
  const brandMint = isKodetri ? "#dbeafe" : mixHex(theme.primary, "#ffffff", 0.24);
  const [mr, mg, mb] = hexToRgb(brandMint);
  const [dr, dg, db] = hexToRgb(brand800);

  const linkColor = isKodetri ? "#2563eb" : brand600;
  const [lr, lg, lb] = hexToRgb(linkColor);
  const linkHover = isKodetri ? "#1d4ed8" : mixHex(theme.primary, "#000000", 0.72);
  const [hr, hg, hb] = hexToRgb(linkHover);

  const borderSubtle = isKodetri ? "#e2e8f0" : mixHex(theme.background, darkAnchor, 0.85);
  const primaryBorderSubtle = isKodetri ? "#fed7aa" : mixHex(theme.primary, "#ffffff", 0.38);
  const surface = isKodetri ? "#ffffff" : mixHex(theme.background, theme.primary, 0.97);
  const surfaceHover = isKodetri ? "#f1f5f9" : mixHex(theme.background, theme.primary, 0.92);
  const tertiaryBg = isKodetri ? "#f1f5f9" : mixHex(theme.background, darkAnchor, 0.955);

  const bgLight = relativeLuminance(theme.background) > 0.35;
  const darkInkAnchor = sidebarLight ? "#0f172a" : theme.sidebar;
  const bodyInk = isKodetri ? "#334155" : bgLight ? mixHex(darkInkAnchor, "#0b1510", 0.45) : "#f8fafc";
  const mutedInk = isKodetri ? "#475569" : bgLight ? mixHex(darkInkAnchor, "#64748b", 0.35) : "#cbd5e1";

  const btnInk = contrastRatio(theme.primary, "#ffffff") >= 3.2 ? "#ffffff" : "#111827";
  const tableHead = isKodetri ? brand900 : brand600;
  const tableHeadInk = btnInk;
  const tableHeadLight = brand100;
  const tableHeadLightInk =
    contrastRatio(tableHeadLight, brand900) >= 4.5
      ? brand900
      : relativeLuminance(tableHeadLight) > 0.45
        ? "#0f172a"
        : "#ffffff";
  const btnCloseFilter = btnInk === "#ffffff" ? "invert(1) grayscale(100%) brightness(200%)" : "none";
  const sidebarInk = isKodetri ? "#f8fafc" : sidebarLight ? "#0f172a" : "#ffffff";
  const sidebarLink = isKodetri ? "rgba(248, 250, 252, 0.9)" : sidebarLight ? "rgba(15, 23, 42, 0.84)" : "rgba(255, 255, 255, 0.9)";
  const sidebarMuted = isKodetri ? "#93c5fd" : sidebarLight ? "rgba(15, 23, 42, 0.56)" : "rgba(255, 255, 255, 0.72)";
  const sidebarTitle = isKodetri
    ? "#cbd5e1"
    : sidebarLight
      ? mixHex(theme.primary, "#000000", 0.75)
      : contrastRatio(theme.accent, theme.sidebar) >= 3.2
        ? `rgba(${ar}, ${ag}, ${ab}, 0.88)`
        : "rgba(255, 255, 255, 0.75)";
  const sidebarActiveIcon = isKodetri
    ? "#ffffff"
    : contrastRatio(theme.accent, brand600) >= 2.2
      ? theme.accent
      : btnInk;
  const sidebarHoverBg = sidebarLight ? "rgba(15, 23, 42, 0.06)" : "rgba(255, 255, 255, 0.1)";
  const sidebarGroupBg = sidebarLight ? "rgba(15, 23, 42, 0.04)" : "rgba(15, 23, 42, 0.25)";
  const sidebarSearchBg = sidebarLight ? "rgba(15, 23, 42, 0.04)" : "rgba(255, 255, 255, 0.1)";
  const sidebarSearchBorder = sidebarLight
    ? "rgba(15, 23, 42, 0.14)"
    : "rgba(255, 255, 255, 0.18)";
  const sidebarBorder = sidebarLight
    ? borderSubtle
    : "rgba(255, 255, 255, 0.14)";
  const cardDarkInk = btnInk;

  return {
    "--brand-900": brand900,
    "--brand-800": brand800,
    "--brand-700": brand700,
    "--brand-600": brand600,
    "--brand-500": brand500,
    "--brand-100": brand100,
    "--brand-accent": linkColor,
    "--brand-gold": isKodetri ? "#93c5fd" : theme.accent,
    "--brand-mist": theme.background,
    "--brand-mint": brandMint,
    "--brand-ink": bodyInk,
    "--brand-muted": mutedInk,
    "--brand-dark-rgb": `${dr}, ${dg}, ${db}`,
    "--brand-gold-rgb": `${ar}, ${ag}, ${ab}`,
    "--brand-mint-rgb": `${mr}, ${mg}, ${mb}`,
    "--brand-surface": surface,
    "--brand-surface-hover": surfaceHover,
    "--brand-table-head": tableHead,
    "--brand-table-head-ink": tableHeadInk,
    "--brand-table-head-light": tableHeadLight,
    "--brand-table-head-light-ink": tableHeadLightInk,
    "--brand-border-subtle": borderSubtle,
    "--brand-btn-ink": btnInk,
    "--brand-btn-close-filter": btnCloseFilter,
    "--brand-sidebar-bg-top": sidebarBgTop,
    "--brand-sidebar-bg-bottom": sidebarBgBottom,
    "--brand-sidebar-ink": sidebarInk,
    "--brand-sidebar-link": sidebarLink,
    "--brand-sidebar-muted": sidebarMuted,
    "--brand-sidebar-title": sidebarTitle,
    "--brand-sidebar-active-icon": sidebarActiveIcon,
    "--brand-sidebar-hover-bg": sidebarHoverBg,
    "--brand-sidebar-group-bg": sidebarGroupBg,
    "--brand-sidebar-search-bg": sidebarSearchBg,
    "--brand-sidebar-search-border": sidebarSearchBorder,
    "--brand-sidebar-border": sidebarBorder,
    "--brand-card-dark-ink": cardDarkInk,
    "--cui-primary": brand600,
    "--cui-primary-rgb": `${pr}, ${pg}, ${pb}`,
    "--cui-primary-text-emphasis": brand800,
    "--cui-primary-bg-subtle": brand100,
    "--cui-primary-border-subtle": primaryBorderSubtle,
    "--cui-link-color": linkColor,
    "--cui-link-color-rgb": `${lr}, ${lg}, ${lb}`,
    "--cui-link-hover-color": linkHover,
    "--cui-link-hover-color-rgb": `${hr}, ${hg}, ${hb}`,
    "--cui-focus-ring-color": `rgba(${lr}, ${lg}, ${lb}, 0.22)`,
    "--cui-body-bg": theme.background,
    "--cui-tertiary-bg": tertiaryBg,
    "--cui-secondary-bg": surfaceHover,
    "--cui-body-color": bodyInk,
    "--cui-emphasis-color": brand900,
    "--cui-secondary-color": mutedInk,
    "--cui-border-color": borderSubtle,
    "--cui-border-color-translucent": `rgba(${sr}, ${sg}, ${sb}, 0.12)`,
  };
}

/** Picks the best website logo for the admin sidebar header based on sidebar brightness. */
export function resolveAdminLogo(
  logos: {
    admin_logo?: string;
    primary_logo?: string;
    header_logo_light?: string;
    header_logo_dark?: string;
  },
  sidebarHex: string,
): string {
  if (logos.admin_logo) return logos.admin_logo;
  const sidebarLight = relativeLuminance(safeHex(sidebarHex, DEFAULT_ADMIN_THEME.sidebar)) > 0.45;
  if (sidebarLight) {
    return logos.header_logo_dark || logos.primary_logo || logos.header_logo_light || "";
  }
  return logos.header_logo_light || logos.primary_logo || logos.header_logo_dark || "";
}

export function buildAdminThemeCss(theme: AdminThemeSettings): string {
  const vars = deriveAdminThemeVars(theme);
  const declarations = Object.entries(vars)
    .map(([key, value]) => `${key}:${value};`)
    .join("");
  return `:root,[data-coreui-theme="light"],.admin-theme-root{${declarations}}`;
}
