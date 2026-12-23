import Link from "next/link";
import { getFaq, getSlider, listPublicBlogs } from "@/lib/site/content";
import { listPublicRecords, publicModule } from "@/lib/modules/site";
import { ModuleCards } from "./module-pages";
import { richText } from "@/lib/security/sanitize";
import { renderWithShortcodes } from "@/lib/site/html-tree";
import { BlogCards } from "./blog-cards";
import { ContactForm } from "./contact-form";
import { SiteForm } from "./site-form";
import { SiteSlider } from "./slider";
import { srcSetFor } from "@/lib/media/responsive";
import { ProductGrid } from "@/components/store/product-grid";

/**
 * Shortcodes an editor can type into page or blog content, each on its own line:
 *   [slider slug="home-banner"]   [faq slug="general"]   [contact-form]   [latest-blogs count="3"]
 *   [forms slug="admission-enquiry"]   (a Form Builder form; [form slug=".."] works too)
 *   [module slug="projects" limit="6" columns="3"]   (latest records of a Module Builder module)
 *   [product-grid limit="8" category="mugs" featured="true" columns="4"]   (store websites)
 *   [custom-field name="color"]   (a Custom Field value of this page or blog post)
 */
const SHORTCODE =
  /(?:<p>\s*)?\[(slider|faq|contact-form|latest-blogs|forms|form|module|custom-field|product-grid)((?:\s+[a-z-]+="[^"]*")*)\s*\](?:\s*<\/p>)?/gi;

function attributes(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const match of text.matchAll(/([a-z-]+)="([^"]*)"/gi))
    out[match[1].toLowerCase()] = match[2];
  return out;
}

export async function FaqList({ slug, showTitle = true }: { slug: string; showTitle?: boolean }) {
  const faq = await getFaq(slug);
  if (!faq || faq.items.length === 0) return null;
  return (
    <section className="site-faq my-4">
      {showTitle ? <h2 className="h4 mb-3">{faq.title}</h2> : null}
      {faq.items.map((item, index) => (
        <details key={index} className="site-faq-item" open={index === 0}>
          <summary>{item.question}</summary>
          <div className="site-prose" dangerouslySetInnerHTML={{ __html: richText(item.answer) }} />
        </details>
      ))}
    </section>
  );
}

const IMAGE_URL = /\.(jpe?g|png|webp|gif|svg|avif)$/i;

/** One Custom Field value: text, a number, an image, a file link or a gallery. */
function CustomFieldValue({ value }: { value: string | number | string[] | undefined }) {
  if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) return null;
  const file = (url: string) =>
    IMAGE_URL.test(url) ? (
      // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
      <img key={url} src={url} srcSet={srcSetFor(url)} sizes="(max-width: 768px) 100vw, 33vw" alt="" className="img-fluid rounded" loading="lazy" decoding="async" />
    ) : (
      <a key={url} href={url} target="_blank" rel="noreferrer" className="btn btn-outline-primary btn-sm">
        <i className="bi bi-download me-1" aria-hidden="true" /> Download
      </a>
    );
  if (Array.isArray(value)) return <div className="d-flex flex-wrap gap-3 my-3 site-cf-gallery">{value.map(file)}</div>;
  const text = String(value);
  if (text.startsWith("/media/")) return <div className="my-3">{file(text)}</div>;
  return <div className="site-cf-value my-2" style={{ whiteSpace: "pre-line" }}>{text}</div>;
}

async function Shortcode({
  name,
  attrs,
  now,
  fields,
}: {
  name: string;
  attrs: Record<string, string>;
  now: Date;
  fields?: Record<string, string | number | string[]>;
}) {
  if (name === "product-grid")
    return <ProductGrid now={now} options={{ limit: Number(attrs.limit), columns: Number(attrs.columns), category: attrs.category, flag: attrs.featured === "true" || attrs.featured === "1" ? "featured" : attrs.flag, sort: attrs.sort, onSale: attrs["on-sale"] === "true", showButton: attrs.button !== "false", title: attrs.title }} />;
  if (name === "custom-field") return <CustomFieldValue value={fields?.[String(attrs.name ?? "").toLowerCase()]} />;
  if (name === "slider") {
    const slider = attrs.slug ? await getSlider(attrs.slug) : null;
    return slider ? <SiteSlider slides={slider.slides} view={slider.view} /> : null;
  }
  if (name === "faq") return attrs.slug ? <FaqList slug={attrs.slug} /> : null;
  if (name === "contact-form") return <ContactForm type={attrs.type || "General"} />;
  if (name === "forms" || name === "form")
    return attrs.slug ? <SiteForm slug={attrs.slug.toLowerCase()} /> : null;
  if (name === "module") {
    const def = attrs.slug ? await publicModule(attrs.slug.toLowerCase()) : null;
    if (!def) return null;
    const limit = Math.min(Math.max(Number.parseInt(attrs.limit ?? "6", 10) || 6, 1), 24);
    const listing = await listPublicRecords(def, { limit });
    return listing.items.length ? (
      <section className="my-4">
        <ModuleCards items={listing.items} columns={Number.parseInt(attrs.columns ?? "3", 10) || 3} />
        {listing.pages > 1 ? (
          <div className="text-center mt-3">
            <Link href={`/${def.slug}`} className="btn btn-outline-primary">
              View all
            </Link>
          </div>
        ) : null}
      </section>
    ) : null;
  }
  const count = Math.min(Math.max(Number.parseInt(attrs.count ?? "3", 10) || 3, 1), 12);
  const listing = await listPublicBlogs(now, { limit: count });
  return listing.items.length ? (
    <section className="my-4">
      <BlogCards items={listing.items} />
      <div className="text-center mt-3">
        <Link href="/blog" className="btn btn-outline-primary">
          View all posts
        </Link>
      </div>
    </section>
  ) : null;
}

/** Renders saved rich text, replacing shortcodes with the blocks they stand for. */
export function RichContent({
  html,
  now,
  fields,
}: {
  html: string;
  now: Date;
  /** Custom Field values of the page or post, for [custom-field name=".."]. */
  fields?: Record<string, string | number | string[]>;
}) {
  // Cleaned again on the way out, in case content was saved before a sanitiser change.
  // Shortcodes render in their place, also inside grid rows and columns.
  return renderWithShortcodes(richText(html), SHORTCODE, (match, key) => (
    <Shortcode key={key} name={match[1].toLowerCase()} attrs={attributes(match[2] ?? "")} now={now} fields={fields} />
  ));
}
