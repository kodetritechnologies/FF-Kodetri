import { BlogCards, SitePagination } from "./blog-cards";
import { BlogSidebar } from "./blog-sidebar";
import type { BlogListing } from "@/lib/site/content";

/** Blog list body shared by /blog, categories and tags. */
export function BlogListingView({
  listing,
  basePath,
  now,
  activeCategory,
  empty = "No posts have been published yet.",
}: {
  listing: BlogListing;
  basePath: string;
  now: Date;
  activeCategory?: string;
  empty?: string;
}) {
  return (
    <div className="container py-5">
      <div className="row g-4 align-items-start">
        <div className="col-lg-8">
          {listing.items.length === 0 ? (
            <p className="text-body-secondary">{empty}</p>
          ) : (
            <BlogCards items={listing.items} />
          )}
          <SitePagination page={listing.page} pages={listing.pages} basePath={basePath} />
        </div>
        <div className="col-lg-4">
          <BlogSidebar now={now} active={activeCategory} />
        </div>
      </div>
    </div>
  );
}

export function pageParam(value: string | string[] | undefined): number {
  const page = Number.parseInt(Array.isArray(value) ? (value[0] ?? "") : (value ?? ""), 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}
