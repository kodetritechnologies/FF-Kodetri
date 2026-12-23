import Link from "next/link";
import type { PublicModuleCard, PublicModuleField } from "@/lib/modules/site";
import { SitePagination } from "./blog-cards";
import { lazyImages } from "@/lib/site/html-tree";
import { SIZES, srcSetFor } from "@/lib/media/responsive";

/** Cards of module records, used by the list page and the [module] shortcode. */
export function ModuleCards({ items, columns = 3 }: { items: PublicModuleCard[]; columns?: number }) {
  const col = columns === 2 ? "col-md-6" : columns === 4 ? "col-md-6 col-lg-3" : "col-md-6 col-lg-4";
  return (
    <div className="row g-4">
      {items.map((item) => (
        <div key={item.id} className={col}>
          <article className="card h-100 site-card">
            {item.image ? (
              <Link href={item.url} className="site-card-image" tabIndex={-1} aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media */}
                <img src={item.image} srcSet={srcSetFor(item.image)} sizes={SIZES.card} alt="" loading="lazy" decoding="async" />
              </Link>
            ) : null}
            <div className="card-body d-flex flex-column">
              <h2 className="h5">
                <Link href={item.url} className="stretched-link text-decoration-none text-body">
                  {item.title}
                </Link>
              </h2>
              {item.excerpt ? <p className="text-body-secondary mb-0">{item.excerpt}</p> : null}
            </div>
          </article>
        </div>
      ))}
    </div>
  );
}

export function ModuleListingView({ items, page, pages, basePath }: { items: PublicModuleCard[]; page: number; pages: number; basePath: string }) {
  return (
    <div className="container py-5">
      {items.length === 0 ? <p className="text-body-secondary">Nothing has been published here yet.</p> : <ModuleCards items={items} />}
      <SitePagination page={page} pages={pages} basePath={basePath} />
    </div>
  );
}

const ARCHIVE_LINKS: Record<string, string> = {
  destinations: "/destinations",
  "tour-packages": "/packages",
  tours: "/packages",
  services: "/flights-hotels",
  "tour-guides": "/packages",
};

/** A record's own page: featured image, highlights, rich prose sections, and sticky Tourm summary card. */
export function ModuleRecordView({
  image,
  fields,
  moduleSlug,
  recordSlug,
}: {
  image: string | null;
  fields: PublicModuleField[];
  moduleSlug?: string;
  recordSlug?: string;
}) {
  const priceField =
    fields.find((f) => f.text && (f.name === "price_display" || f.name === "starting_price" || f.name === "price")) ??
    fields.find(
      (f) => f.text && f.name !== "price_number" && /(?:^|_)(price|amount|cost|fee)(?:$|_)/i.test(f.name),
    );
  const proseFields = fields.filter(
    (f) => f.html !== undefined || (f.text && f.text.length > 90 && f !== priceField) || f.files,
  );
  const metaFields = fields.filter(
    (f) => f !== priceField && !proseFields.includes(f) && f.text,
  );
  const hasSidebar = Boolean(priceField || metaFields.length > 0);
  const backHref = (moduleSlug && ARCHIVE_LINKS[moduleSlug]) || (moduleSlug ? `/${moduleSlug}` : "/");

  return (
    <div className="container py-5">
      <div className="row g-4 align-items-start">
        <div className={hasSidebar ? "col-lg-8" : "col-lg-10 mx-auto"}>
          {image ? (
            <div className="overflow-hidden rounded-4 shadow-sm mb-4 bg-white border" style={{ borderColor: "#e1ecef" }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media */}
              <img
                src={image}
                srcSet={srcSetFor(image)}
                sizes={SIZES.content}
                alt=""
                className="w-100"
                style={{ maxHeight: 460, objectFit: "cover", display: "block" }}
                fetchPriority="high"
              />
            </div>
          ) : null}

          {metaFields.length > 0 ? (
            <div className="d-flex flex-wrap gap-2 mb-4">
              {metaFields.map((field) => (
                <span key={field.name || field.label} className="tourm-pill">
                  <i className="bi bi-check2-circle" aria-hidden="true" />
                  <span>
                    <strong className="fw-semibold">{field.label}:</strong> {field.text}
                  </span>
                </span>
              ))}
            </div>
          ) : null}

          {proseFields.length > 0 ? (
            <div className="d-flex flex-column gap-4">
              {proseFields.map((field) => (
                <div key={field.name || field.label} className="tourm-card p-4 p-md-4">
                  <h2 className="h4 mb-3" style={{ color: "#113d48" }}>
                    {field.label}
                  </h2>
                  {field.html !== undefined ? (
                    <div
                      className="site-prose"
                      dangerouslySetInnerHTML={{ __html: lazyImages(field.html) }}
                    />
                  ) : field.files ? (
                    <div className="d-flex flex-wrap gap-3">
                      {field.files.map((file) =>
                        file.kind === "image" ? (
                          <a key={file.url} href={file.url} target="_blank" rel="noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media */}
                            <img
                              src={file.url}
                              alt={file.name}
                              className="rounded-3 border"
                              style={{ width: 170, height: 126, objectFit: "cover" }}
                              loading="lazy"
                            />
                          </a>
                        ) : file.kind === "video" ? (
                          <video key={file.url} src={file.url} controls preload="metadata" style={{ maxWidth: "100%" }} />
                        ) : file.kind === "audio" ? (
                          <audio key={file.url} src={file.url} controls preload="metadata" />
                        ) : (
                          <a
                            key={file.url}
                            href={file.url}
                            target="_blank"
                            rel="noreferrer"
                            className="th-btn style4"
                          >
                            <i className="bi bi-download" aria-hidden="true" /> {file.name}
                          </a>
                        ),
                      )}
                    </div>
                  ) : (
                    <p className="mb-0" style={{ whiteSpace: "pre-line", color: "#4b5563", lineHeight: 1.75 }}>
                      {field.text}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {hasSidebar ? (
          <div className="col-lg-4">
            <aside className="tourm-sidebar-card">
              <div className="tourm-sidebar-head">
                {priceField ? (
                  <div>
                    <div className="small text-uppercase fw-semibold" style={{ color: "#6e7070", letterSpacing: "0.04em" }}>
                      {priceField.label}
                    </div>
                    <div className="fs-2 fw-bold mt-1" style={{ color: "#113d48" }}>
                      {priceField.text}
                      <span className="fs-6 fw-normal text-body-secondary"> / Person</span>
                    </div>
                  </div>
                ) : (
                  <h2 className="h5 mb-0" style={{ color: "#113d48" }}>
                    Overview &amp; Details
                  </h2>
                )}
              </div>
              <div className="p-4">
                {metaFields.length > 0 ? (
                  <ul className="list-unstyled mb-4 d-flex flex-column gap-3">
                    {metaFields.map((field) => (
                      <li
                        key={field.name || field.label}
                        className="d-flex justify-content-between align-items-baseline gap-3 pb-2 border-bottom"
                        style={{ borderColor: "#edf4f6" }}
                      >
                        <span className="text-body-secondary small">{field.label}</span>
                        <span className="fw-semibold text-end" style={{ color: "#113d48" }}>
                          {field.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="d-grid gap-2">
                  {moduleSlug === "tours" ? (
                    <a href="#book-tour" className="th-btn style3 w-100">
                      Book This Tour
                    </a>
                  ) : moduleSlug === "destinations" || moduleSlug === "tour-packages" ? (
                    <Link
                      href={recordSlug ? `/contact?destination=${encodeURIComponent(recordSlug)}` : "/contact"}
                      className="th-btn style3 w-100"
                    >
                      Book / Enquire Now
                    </Link>
                  ) : (
                    <Link href="/contact" className="th-btn style3 w-100">
                      Inquire Now
                    </Link>
                  )}
                  <Link href={backHref} className="th-btn style4 w-100">
                    Explore More
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        ) : null}
      </div>
    </div>
  );
}
