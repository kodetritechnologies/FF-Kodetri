import Link from "next/link";
import type { PublicBlogCard } from "@/lib/site/content";
import { srcSetFor } from "@/lib/media/responsive";

function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function BlogCards({ items }: { items: PublicBlogCard[] }) {
  return (
    <div className="row g-4">
      {items.map((post) => (
        <div key={post.id} className="col-md-6">
          <article className="card h-100 tourm-card overflow-hidden position-relative">
            <Link
              href={`/blog/${post.slug}`}
              className="site-card-image d-block overflow-hidden"
              tabIndex={-1}
              aria-hidden="true"
            >
              {post.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
                <img
                  src={post.image}
                  srcSet={srcSetFor(post.image)}
                  sizes="(max-width: 768px) 100vw, (max-width: 992px) 50vw, 33vw"
                  alt=""
                  style={{ height: 230, width: "100%", objectFit: "cover" }}
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <span className="site-card-placeholder" style={{ height: 230 }}>
                  <i className="bi bi-journal-text" />
                </span>
              )}
            </Link>
            <div className="card-body p-4 d-flex flex-column">
              <div className="d-flex flex-wrap align-items-center gap-2 small mb-2" style={{ color: "#6e7070" }}>
                <span className="d-inline-flex align-items-center gap-1">
                  <i className="bi bi-calendar3" style={{ color: "#1ca8cb" }} aria-hidden="true" />
                  <time dateTime={post.publishedAt}>{formatDay(post.publishedAt)}</time>
                </span>
                {post.featured ? (
                  <span
                    className="badge rounded-pill px-2 py-1"
                    style={{ backgroundColor: "#e9f6f9", color: "#113d48", fontWeight: 600 }}
                  >
                    Featured
                  </span>
                ) : null}
              </div>
              <h2 className="h5 mb-2" style={{ color: "#113d48", fontWeight: 700, lineHeight: 1.4 }}>
                <Link
                  href={`/blog/${post.slug}`}
                  className="stretched-link text-decoration-none"
                  style={{ color: "#113d48" }}
                >
                  {post.name}
                </Link>
              </h2>
              {post.excerpt ? (
                <p className="mb-3 small" style={{ color: "#6e7070", lineHeight: 1.65 }}>
                  {post.excerpt}
                </p>
              ) : null}
              <div className="mt-auto pt-2">
                <span className="th-btn style4" style={{ padding: "8px 18px", fontSize: 13 }}>
                  Read More <i className="bi bi-arrow-right ms-1" aria-hidden="true" />
                </span>
              </div>
            </div>
          </article>
        </div>
      ))}
    </div>
  );
}

export function SitePagination({
  page,
  pages,
  basePath,
}: {
  page: number;
  pages: number;
  basePath: string;
}) {
  if (pages <= 1) return null;
  const href = (n: number) => (n === 1 ? basePath : `${basePath}?page=${n}`);
  return (
    <nav aria-label="Pages" className="mt-5">
      <ul className="pagination justify-content-center">
        <li className={`page-item ${page === 1 ? "disabled" : ""}`}>
          <Link className="page-link" href={href(Math.max(1, page - 1))} aria-label="Previous page">
            &laquo;
          </Link>
        </li>
        {Array.from({ length: pages }, (_, i) => i + 1)
          .filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 2)
          .map((n, i, list) => (
            <li key={n} className={`page-item ${n === page ? "active" : ""}`}>
              {i > 0 && n - list[i - 1] > 1 ? <span className="page-link border-0">…</span> : null}
              <Link
                className="page-link"
                href={href(n)}
                aria-current={n === page ? "page" : undefined}
              >
                {n}
              </Link>
            </li>
          ))}
        <li className={`page-item ${page === pages ? "disabled" : ""}`}>
          <Link className="page-link" href={href(Math.min(pages, page + 1))} aria-label="Next page">
            &raquo;
          </Link>
        </li>
      </ul>
    </nav>
  );
}
