import { headers } from "next/headers";
import { requestNow } from "@/lib/site/now";
import { getThemeGlobals } from "@/lib/theme/globals";
import { assetVersion, resolveActiveTheme } from "@/lib/theme/loader";
import { renderThemeLayout } from "@/lib/theme/render";
import { themeFileUrl } from "@/lib/theme/url";
import { CustomCss } from "./custom-css";
import { RecaptchaTags } from "./recaptcha-tags";
import { SiteExtras } from "./site-extras";
import { SitePopup } from "./site-popup";
import { StoreDock } from "@/components/store/store-dock";
import { ThemeFrame } from "./theme-frame";
import { ThemeScripts } from "./theme-scripts";

/** The website inside the active theme's layout, with the theme's own stylesheets and scripts. */
export async function ThemedLayout({ children }: { children: React.ReactNode }) {
  const theme = (await resolveActiveTheme())!;
  const path = (await headers()).get("x-site-path") ?? "/";
  const nodes = await renderThemeLayout(
    theme,
    await getThemeGlobals(theme.info.id),
    theme.globalFields,
    { now: requestNow(), path },
  );
  const scriptSrcs = [
    ...theme.info.js.map((file) => themeFileUrl(file, assetVersion(theme, file))),
    "/site/theme-runtime.js",
  ];
  return (
    <>
      {theme.info.css.map((file) => (
        <link
          key={file}
          rel="stylesheet"
          href={themeFileUrl(file, assetVersion(theme, file))}
          precedence="theme"
        />
      ))}
      <CustomCss />
      <ThemeFrame nodes={nodes}>{children}</ThemeFrame>
      <StoreDock />
      <SitePopup />
      <RecaptchaTags />
      <SiteExtras />
      {/* Load theme scripts sequentially after hydration so DOM mutations never break React hydration. */}
      <ThemeScripts srcs={scriptSrcs} />
    </>
  );
}
