import Link from "next/link";
import { blogCategoriesWithPosts, listPublicBlogs } from "@/lib/site/content";

function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export async function BlogSidebar({ now, active }: { now: Date; active?: string }) {
  const [categories, recent] = await Promise.all([
    blogCategoriesWithPosts(now),
    listPublicBlogs(now, { limit: 3 }),
  ]);
  if (categories.length === 0 && recent.items.length === 0) return null;
  return (
    <aside className="d-flex flex-column gap-4 site-side">
      {categories.length > 0 ? (
        <div className="tourm-widget">
          <h2 className="tourm-widget-title">Categories</h2>
          <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
            {categories.map((category) => (
              <li
                key={category.slug}
                className="d-flex justify-content-between align-items-center py-2 border-bottom"
                style={{ borderColor: "#d5e7ec" }}
              >
                <Link
                  href={`/category/${category.slug}`}
                  className={`text-decoration-none ${category.slug === active ? "fw-bold" : "fw-medium"}`}
                  style={{ color: category.slug === active ? "#1ca8cb" : "#113d48" }}
                >
                  <i className="bi bi-compass me-2" style={{ color: "#1ca8cb" }} aria-hidden="true" />
                  {category.name}
                </Link>
                <span
                  className="badge rounded-pill"
                  style={{ backgroundColor: "#ffffff", color: "#113d48", border: "1px solid #d5e7ec" }}
                >
                  {category.count}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {recent.items.length > 0 ? (
        <div className="tourm-widget">
          <h2 className="tourm-widget-title">Recent Posts</h2>
          <div className="d-flex flex-column gap-3">
            {recent.items.map((post) => (
              <div key={post.id} className="d-flex gap-3 align-items-center">
                <Link href={`/blog/${post.slug}`} className="flex-shrink-0">
                  {post.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
                    <img
                      src={post.image}
                      alt=""
                      className="rounded-3"
                      style={{ width: 68, height: 68, objectFit: "cover", display: "block" }}
                      loading="lazy"
                    />
                  ) : (
                    <span
                      className="rounded-3 d-inline-flex align-items-center justify-content-center bg-white"
                      style={{ width: 68, height: 68, color: "#1ca8cb" }}
                    >
                      <i className="bi bi-journal-text" />
                    </span>
                  )}
                </Link>
                <div className="min-w-0">
                  <div className="small mb-1" style={{ color: "#6e7070" }}>
                    <i className="bi bi-calendar3 me-1" style={{ color: "#1ca8cb" }} aria-hidden="true" />
                    {formatDay(post.publishedAt)}
                  </div>
                  <h3 className="h6 mb-0" style={{ lineHeight: 1.35 }}>
                    <Link
                      href={`/blog/${post.slug}`}
                      className="text-decoration-none"
                      style={{ color: "#113d48" }}
                    >
                      {post.name}
                    </Link>
                  </h3>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </aside>
  );
}
