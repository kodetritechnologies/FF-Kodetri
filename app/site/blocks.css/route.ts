import { blocksCss } from "@/lib/site/blocks-css";

/** Built-in block styles for theme websites (see lib/site/blocks-css.ts). */
export async function GET(request: Request) {
  const { version, css } = await blocksCss();
  const versioned = new URL(request.url).searchParams.get("v") === version;
  const cc = versioned ? "public, max-age=31536000, immutable" : "public, max-age=300";
  return new Response(css, {
    headers: {
      "Content-Type": "text/css; charset=utf-8",
      "Cache-Control": cc,
      "CDN-Cache-Control": cc,
    },
  });
}
