import { minify } from "@/lib/assets/minify";
import { getPerformanceSettings } from "@/lib/performance";
import { getCustomCss, safeCss } from "@/lib/site-settings";

/** CSS from Website Settings → Custom Css. React places it in <head>, after the other styles. */
export async function CustomCss() {
  let css = safeCss(await getCustomCss());
  if (!css.trim()) return null;
  // Settings → Performance: minified, unless it is switched off.
  if ((await getPerformanceSettings()).minify_custom_css) css = safeCss(await minify(css, "css"));
  return (
    <style href="site-custom-css" precedence="custom">
      {css}
    </style>
  );
}
