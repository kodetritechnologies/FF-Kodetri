"use client";

import { useEffect, useRef, useState } from "react";

const TITLE_MAX = 70;
const DESCRIPTION_MAX = 160;

/** Variables the meta title and description can use; the website fills them in. */
const VARIABLES = [
  { token: "%%title%%", label: "Title" },
  { token: "%%sitename%%", label: "Site title" },
  { token: "%%separator%%", label: "Separator" },
  { token: "%%excerpt%%", label: "Excerpt" },
  { token: "%%currentyear%%", label: "Current year" },
  { token: "%%date%%", label: "Date" },
];

const ROBOTS = [
  { value: "index, follow", label: "Show in search results, follow links (recommended)" },
  { value: "noindex, follow", label: "Hide from search results, follow links" },
  { value: "index, nofollow", label: "Show in search results, do not follow links" },
  { value: "noindex, nofollow", label: "Hide from search results, do not follow links" },
];

const plain = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const words = (text: string) => (text ? text.split(/\s+/).length : 0);
const fold = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

function counterTone(length: number, max: number): string {
  if (length > max) return "text-danger";
  if (length >= 40) return "text-success";
  return "text-body-secondary";
}

interface Finding {
  kind: "problem" | "improvement" | "good";
  text: string;
}

/** The SEO checks: the reference's three, plus focus keyword, structure, images, links and robots. */
function analyse(input: { title: string; description: string; html: string; slug: string; keyword: string; robots: string; siteUrl: string }): Finding[] {
  const out: Finding[] = [];
  const { title, description, html, slug } = input;
  if (title.length === 0) out.push({ kind: "problem", text: "Please create an SEO title." });
  else if (title.length > TITLE_MAX) out.push({ kind: "problem", text: "SEO title is too long." });
  else if (title.length < 40) out.push({ kind: "improvement", text: "SEO title is too short." });
  else out.push({ kind: "good", text: "SEO title length is good." });

  if (description.length === 0) out.push({ kind: "problem", text: "Meta description is missing." });
  else if (description.length > DESCRIPTION_MAX) out.push({ kind: "problem", text: "Meta description is too long." });
  else if (description.length < 120) out.push({ kind: "improvement", text: "Meta description is too short." });
  else out.push({ kind: "good", text: "Meta description length is good." });

  const text = plain(html);
  const count = words(text);
  if (count < 300) out.push({ kind: "problem", text: `Text contains ${count} words (min 300).` });
  else out.push({ kind: "good", text: "Text length is sufficient." });

  if (input.robots.startsWith("noindex")) out.push({ kind: "problem", text: "This page is hidden from search engines (Robots: noindex)." });

  const keyword = fold(input.keyword.trim());
  if (!keyword) out.push({ kind: "improvement", text: "Set a focus keyword to see more checks." });
  else {
    const has = (value: string) => fold(value).includes(keyword);
    out.push(has(title) ? { kind: "good", text: "Focus keyword appears in the SEO title." } : { kind: "problem", text: "Focus keyword does not appear in the SEO title." });
    out.push(has(description) ? { kind: "good", text: "Focus keyword appears in the meta description." } : { kind: "improvement", text: "Use the focus keyword in the meta description." });
    out.push(has(slug.replace(/[-/]/g, " ")) ? { kind: "good", text: "Focus keyword appears in the URL slug." } : { kind: "improvement", text: "Use the focus keyword in the URL slug." });
    out.push(has(text.split(/\s+/).slice(0, 100).join(" ")) ? { kind: "good", text: "Focus keyword appears in the first paragraph." } : { kind: "improvement", text: "Use the focus keyword at the start of the text." });
    if (count > 0) {
      const hits = fold(text).split(keyword).length - 1;
      const density = ((hits * words(keyword)) / count) * 100;
      if (density < 0.5) out.push({ kind: "improvement", text: `Keyword density is low (${density.toFixed(1)}%). Aim for 0.5% to 2.5%.` });
      else if (density > 2.5) out.push({ kind: "problem", text: `Keyword density is too high (${density.toFixed(1)}%). Do not repeat the keyword too often.` });
      else out.push({ kind: "good", text: `Keyword density is good (${density.toFixed(1)}%).` });
    }
  }

  if (count >= 150 && !/<h[2-4][\s>]/i.test(html)) out.push({ kind: "improvement", text: "Add subheadings (H2, H3) to break the text up." });
  const images = html.match(/<img\b[^>]*>/gi) ?? [];
  const noAlt = images.filter((tag) => !/\balt\s*=\s*"[^"]+"/i.test(tag)).length;
  if (images.length && noAlt) out.push({ kind: "improvement", text: `${noAlt} image(s) have no alt text.` });
  else if (images.length) out.push({ kind: "good", text: "All images have alt text." });
  const host = input.siteUrl.replace(/^https?:\/\//, "");
  const links = html.match(/<a\b[^>]*href="([^"]+)"/gi) ?? [];
  const internal = links.filter((tag) => /href="\//i.test(tag) || tag.includes(host)).length;
  if (count >= 150) out.push(internal ? { kind: "good", text: "The text links to other pages of the website." } : { kind: "improvement", text: "Add a link to another page of your website." });
  if (slug.length > 75) out.push({ kind: "improvement", text: "The URL slug is long; shorter addresses are easier to share." });
  return out;
}

const GROUPS = [
  { kind: "problem", title: "Problems", tone: "danger", icon: "x-circle-fill" },
  { kind: "improvement", title: "Improvements", tone: "warning", icon: "exclamation-circle-fill" },
  { kind: "good", title: "Good Results", tone: "success", icon: "check-circle-fill" },
] as const;

export interface SeoDefaults {
  metaTitle: string;
  metaKeywords: string;
  metaDescription: string;
  focusKeyword?: string;
  robots?: string;
  canonical?: string;
  schema?: string;
}

/**
 * The "SEO Meta Details" card body: search-result preview, focus keyword, the meta fields with
 * counters and variables, advanced settings (robots, canonical, schema markup) and the analysis.
 * It reads the title, slug and content of the form it sits in.
 */
export function SeoFields({
  siteName,
  siteUrl,
  pathPrefix = "",
  defaults,
  errors = {},
}: {
  siteName: string;
  siteUrl: string;
  /** Path before the slug in the public address, e.g. "blog". */
  pathPrefix?: string;
  defaults: SeoDefaults;
  errors?: Record<string, string>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const titleBox = useRef<HTMLInputElement>(null);
  const [metaTitle, setMetaTitle] = useState(defaults.metaTitle);
  const [metaDescription, setMetaDescription] = useState(defaults.metaDescription);
  const [keyword, setKeyword] = useState(defaults.focusKeyword ?? "");
  const [robots, setRobots] = useState(defaults.robots || "index, follow");
  const [pageTitle, setPageTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [html, setHtml] = useState("");

  // Follow the other fields of the surrounding form.
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const read = () => {
      const value = (name: string) => {
        const field = form.elements.namedItem(name);
        return field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement ? field.value : "";
      };
      setPageTitle(value("name"));
      setSlug(value("slug"));
      setHtml(value("content"));
    };
    read();
    form.addEventListener("input", read);
    // The editor fills its hidden field without firing an input event.
    const timer = window.setInterval(read, 1500);
    return () => {
      form.removeEventListener("input", read);
      window.clearInterval(timer);
    };
  }, []);

  /** The variables filled in, as the website will show them. */
  const resolve = (text: string) =>
    text
      .replace(/%%title%%/g, pageTitle)
      .replace(/%%sitename%%/g, siteName)
      .replace(/%%separator%%/g, "-")
      .replace(/%%excerpt%%/g, plain(html).slice(0, 150))
      .replace(/%%currentyear%%/g, String(new Date().getFullYear()))
      .replace(/%%date%%/g, new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }))
      .replace(/\s+/g, " ")
      .trim();
  const resolvedTitle = resolve(metaTitle);
  const resolvedDescription = resolve(metaDescription);
  const shownTitle = resolvedTitle || (pageTitle ? `${pageTitle} - ${siteName}` : "");
  const domain = siteUrl.replace(/^https?:\/\//, "");
  const findings = analyse({ title: resolvedTitle || shownTitle, description: resolvedDescription, html, slug, keyword, robots, siteUrl });

  function insert(token: string) {
    const box = titleBox.current;
    const at = box?.selectionStart ?? metaTitle.length;
    setMetaTitle(`${metaTitle.slice(0, at)}${metaTitle && !metaTitle.slice(0, at).endsWith(" ") ? " " : ""}${token} ${metaTitle.slice(at)}`.replace(/\s+$/, " ").trimEnd());
    requestAnimationFrame(() => box?.focus());
  }

  return (
    <div ref={root} className="u-stack">
      <div>
        <div className="form-label">Search appearance</div>
        <div className="serp">
          <div className="serp-url text-break">
            <i className="bi bi-globe2 me-1" aria-hidden="true" />
            {siteName} · {domain}
            {pathPrefix ? ` › ${pathPrefix}` : ""}
            {slug ? ` › ${slug}` : ""}
          </div>
          <div className="serp-title">{shownTitle || "Please enter a title"}</div>
          <div className="serp-desc">{resolvedDescription || "Please provide a meta description..."}</div>
        </div>
      </div>

      <div>
        <label htmlFor="focus_keyword" className="form-label">
          Focus Keyword <span className="text-body-secondary fw-normal small">(the phrase people search to find this page)</span>
        </label>
        <input id="focus_keyword" name="focus_keyword" type="text" className="form-control" maxLength={100} placeholder="e.g. web design agency" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
      </div>

      <div>
        <div className="d-flex justify-content-between">
          <label htmlFor="meta_title" className="form-label">
            Meta Title <span className="text-body-secondary fw-normal small">(Recommended: 50-60 characters)</span>
          </label>
          <span className={`small ${counterTone(resolvedTitle.length, TITLE_MAX)}`} data-counter="meta_title">
            {resolvedTitle.length} / {TITLE_MAX}
          </span>
        </div>
        <input
          ref={titleBox}
          id="meta_title"
          name="meta_title"
          type="text"
          className={`form-control ${errors.meta_title ? "is-invalid" : ""}`}
          placeholder="Meta Title for SEO"
          maxLength={200}
          value={metaTitle}
          onChange={(event) => setMetaTitle(event.target.value)}
        />
        <div className="d-flex flex-wrap gap-1 mt-1" aria-label="Insert variable">
          <span className="small text-body-secondary me-1">Insert variable:</span>
          {VARIABLES.map((item) => (
            <button key={item.token} type="button" className="btn btn-xs btn-outline-secondary py-0 px-2 small" title={item.token} onClick={() => insert(item.token)}>
              {item.label}
            </button>
          ))}
        </div>
        {errors.meta_title ? <div className="invalid-feedback d-block">{errors.meta_title}</div> : null}
      </div>

      <div>
        <label htmlFor="meta_keywords" className="form-label">
          Meta Keywords <span className="text-body-secondary fw-normal small">(Separate keywords with commas)</span>
        </label>
        <input
          id="meta_keywords"
          name="meta_keywords"
          type="text"
          className={`form-control ${errors.meta_keywords ? "is-invalid" : ""}`}
          placeholder="keyword1, keyword2, keyword3"
          maxLength={200}
          defaultValue={defaults.metaKeywords}
        />
        {errors.meta_keywords ? <div className="invalid-feedback d-block">{errors.meta_keywords}</div> : null}
      </div>

      <div>
        <div className="d-flex justify-content-between">
          <label htmlFor="meta_description" className="form-label">
            Meta Description <span className="text-body-secondary fw-normal small">(Recommended: 150-160 characters)</span>
          </label>
          <span className={`small ${counterTone(resolvedDescription.length, DESCRIPTION_MAX)}`} data-counter="meta_description">
            {resolvedDescription.length} / {DESCRIPTION_MAX}
          </span>
        </div>
        <textarea
          id="meta_description"
          name="meta_description"
          rows={3}
          className={`form-control ${errors.meta_description ? "is-invalid" : ""}`}
          placeholder="Brief description of the page content"
          maxLength={300}
          value={metaDescription}
          onChange={(event) => setMetaDescription(event.target.value)}
        />
        {errors.meta_description ? <div className="invalid-feedback d-block">{errors.meta_description}</div> : null}
      </div>

      <details className="border rounded px-3 py-2" open={Boolean(errors.canonical_url || errors.schema_markup || (defaults.robots && defaults.robots !== "index, follow") || defaults.canonical || defaults.schema)}>
        <summary className="fw-semibold">Advanced SEO</summary>
        <div className="u-stack mt-2">
          <div>
            <label htmlFor="robots_meta" className="form-label">
              Robots
            </label>
            <select id="robots_meta" name="robots_meta" className="form-select" value={robots} onChange={(event) => setRobots(event.target.value)}>
              {ROBOTS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="canonical_url" className="form-label">
              Canonical URL <span className="text-body-secondary fw-normal small">(only when this page copies another one)</span>
            </label>
            <input id="canonical_url" name="canonical_url" className={`form-control ${errors.canonical_url ? "is-invalid" : ""}`} maxLength={500} placeholder={`${siteUrl}/original-page`} defaultValue={defaults.canonical ?? ""} />
            {errors.canonical_url ? <div className="invalid-feedback d-block">{errors.canonical_url}</div> : <div className="form-text">Leave empty: the page&apos;s own address is used.</div>}
          </div>
          <div>
            <label htmlFor="schema_markup" className="form-label">
              Schema Markup (JSON-LD)
            </label>
            <textarea id="schema_markup" name="schema_markup" rows={4} className={`form-control font-monospace small ${errors.schema_markup ? "is-invalid" : ""}`} placeholder='{"@context": "https://schema.org", "@type": "FAQPage", ...}' defaultValue={defaults.schema ?? ""} />
            {errors.schema_markup ? <div className="invalid-feedback d-block">{errors.schema_markup}</div> : <div className="form-text">Optional. Breadcrumbs, the website and (for posts) the article are added for you.</div>}
          </div>
        </div>
      </details>

      <div>
        <div className="form-label">SEO Analysis</div>
        <div className="border rounded" data-testid="seo-analysis">
          {GROUPS.map((group) => {
            const items = findings.filter((finding) => finding.kind === group.kind);
            return (
              <details key={group.kind} open={items.length > 0} className="border-bottom px-3 py-2">
                <summary className={`fw-semibold text-${group.tone}`}>
                  <i className={`bi bi-${group.icon} me-1`} aria-hidden="true" />
                  {group.title} ({items.length})
                </summary>
                {items.length === 0 ? (
                  <div className="text-body-secondary small mt-1">Nothing here.</div>
                ) : (
                  <ul className="mb-0 mt-1 ps-4 small">
                    {items.map((item) => (
                      <li key={item.text}>{item.text}</li>
                    ))}
                  </ul>
                )}
              </details>
            );
          })}
        </div>
      </div>
    </div>
  );
}
