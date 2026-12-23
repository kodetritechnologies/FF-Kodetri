import { BUILTIN_SCOPE, blocksCssVersion } from "@/lib/site/blocks-css";
import { resolveActiveTheme } from "@/lib/theme/loader";

/**
 * Built-in content (blocks, blog pages, forms, the slider) on a theme website: wrapped in
 * `.sa-blocks` with the built-in styles limited to it. Without a theme it is left as it is.
 */
export async function BuiltinScope({ children }: { children: React.ReactNode }) {
  if (!(await resolveActiveTheme())) return <>{children}</>;
  const version = await blocksCssVersion();
  return (
    <>
      <link rel="stylesheet" href={`/site/blocks.css?v=${version}`} precedence="low" />
      <div className={BUILTIN_SCOPE}>{children}</div>
    </>
  );
}
