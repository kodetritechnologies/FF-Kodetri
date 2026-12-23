/**
 * Structured data for search engines (JSON-LD). Written as raw HTML so the browser never runs
 * or re-renders it; "<" is escaped so no text can close the script tag.
 */
export function JsonLd({ data }: { data: unknown }) {
  if (!data) return null;
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <div hidden dangerouslySetInnerHTML={{ __html: `<script type="application/ld+json">${json}</script>` }} />;
}

/** "Home › Blog › Post" as a BreadcrumbList. */
export function breadcrumbList(base: string, trail: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...trail].map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: `${base}${item.path}` })),
  };
}

/** The page's own schema markup (Advanced SEO), already checked to be JSON when saved. */
export function customSchema(text: string | undefined) {
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
