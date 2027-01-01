/**
 * Structured data for search engines (JSON-LD). Emitted directly in a clean script tag;
 * "<" is escaped so no text can break out of JSON-LD.
 */
export function JsonLd({ data }: { data: unknown }) {
  if (!data) return null;
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

/** FAQPage schema helper for pages rendering FAQ items. */
export function faqPageSchema(items: Array<{ question: string; answer: string }>) {
  const valid = items.filter((item) => item.question.trim() && item.answer.trim());
  if (valid.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: valid.map((item) => ({
      "@type": "Question",
      name: item.question.trim(),
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer.trim(),
      },
    })),
  };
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
