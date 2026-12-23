/** The built-in website styles, loaded as files when no theme is active. */
export function BuiltinStyles() {
  // Plain files on purpose: they must load only when no theme is active, which a bundled import cannot do.
  /* eslint-disable @next/next/no-css-tags */
  return (
    <>
      <link rel="stylesheet" href="/vendor/coreui/coreui.min.css" precedence="low" />
      <link
        rel="stylesheet"
        href="/vendor/bootstrap-icons/bootstrap-icons.min.css"
        precedence="low"
      />
      <link rel="stylesheet" href="/site/site.css" precedence="medium" />
    </>
  );
}
/* eslint-enable @next/next/no-css-tags */
