import { headers } from "next/headers";
import { VyapaarShell } from "@/components/vyapaar/vyapaar-chrome";
import { getSite } from "@/lib/site";
import { requestNow } from "@/lib/site/now";
import { getThemeGlobals } from "@/lib/theme/globals";
import { assetVersion, resolveActiveTheme } from "@/lib/theme/loader";
import { renderThemeLayout } from "@/lib/theme/render";
import { loadThemeDataPayload, serializeThemeDataForHtml } from "@/lib/theme/theme-data";
import { ensureThemeSeeded } from "@/lib/theme/theme-seeds";
import { themeFileUrl } from "@/lib/theme/url";
import { CustomCss } from "./custom-css";
import { RecaptchaTags } from "./recaptcha-tags";
import { SiteExtras } from "./site-extras";
import { SitePopup } from "./site-popup";
import { StoreDock } from "@/components/store/store-dock";
import { StoreAuthHost } from "@/components/store/store-auth-host";
import { ThemeFrame } from "./theme-frame";
import { ThemeScripts } from "./theme-scripts";

/** The website inside the active theme's layout, with the theme's own stylesheets and scripts. */
export async function ThemedLayout({ children }: { children: React.ReactNode }) {
  const theme = (await resolveActiveTheme())!;
  await ensureThemeSeeded(theme.info.id);
  const path = await headers().then((h) => h.get("x-site-path") ?? "/");

  if (theme.info.id === "kodetri-portfolio") {
    const site = await getSite();
    return (
      <>
        <VyapaarShell currentPath={path} siteName={site?.name ?? "Kodetri Technologies"}>
          {children}
        </VyapaarShell>
        <CustomCss />
        <StoreDock />
        <StoreAuthHost />
        <SitePopup />
        <RecaptchaTags />
        <SiteExtras />
      </>
    );
  }

  const now = requestNow();
  const globals = await getThemeGlobals(theme.info.id);
  const [nodes, themeData] = await Promise.all([
    renderThemeLayout(theme, globals, theme.globalFields, { now, path }),
    loadThemeDataPayload(theme.info.id, theme.info.data, now),
  ]);
  const serializedData = serializeThemeDataForHtml(themeData);
  const scriptSrcs = [
    ...theme.info.js.map((file) => themeFileUrl(file, assetVersion(theme, file))),
    "/site/theme-runtime.js",
  ];
  const hasGoogleFonts = theme.info.css.some((file) =>
    file.startsWith("https://fonts.googleapis.com"),
  );
  return (
    <>
      {hasGoogleFonts ? (
        <>
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        </>
      ) : null}
      {theme.info.css.map((file) => (
        <link
          key={file}
          rel="stylesheet"
          href={themeFileUrl(file, assetVersion(theme, file))}
          precedence="theme"
        />
      ))}
      <CustomCss />
      {serializedData ? (
        <script
          id="theme-db-data"
          dangerouslySetInnerHTML={{ __html: `window.__THEME_DATA__=${serializedData};` }}
        />
      ) : null}
      <ThemeFrame nodes={nodes}>{children}</ThemeFrame>
      <StoreDock />
      <StoreAuthHost />
      <SitePopup />
      <RecaptchaTags />
      <SiteExtras />
      {/* Load theme scripts sequentially after hydration so DOM mutations never break React hydration. */}
      <ThemeScripts srcs={scriptSrcs} />
    </>
  );
}
