import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RichContent } from "@/components/site/content";
import { PageLayout } from "@/components/site/page-layout";
import { PageTitle } from "@/components/site/page-title";
import { getPublicPage } from "@/lib/site/content";
import { requestNow } from "@/lib/site/now";
import { pageMetadata } from "@/lib/site/seo";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { JsonLd, breadcrumbList, customSchema } from "@/components/site/json-ld";
import { getWebsiteBaseUrl } from "@/lib/tenant/context";
import { PreviewBar } from "@/components/site/preview-bar";
import { previewLayout } from "@/lib/site/preview";
import { pageParam } from "@/components/site/blog-listing";
import { ModuleListingView, ModuleRecordView } from "@/components/site/module-pages";
import { TourBookingForm } from "@/components/site/tour-booking-form";
import { getTourBookingOptions } from "@/lib/modules/tour-booking";
import { getPublicRecord, listPublicRecords, publicModule, getFlyrootsPackageDetail } from "@/lib/modules/site";
import { SIZES, srcSetFor } from "@/lib/media/responsive";
import { FlyrootsPackageDetail } from "@/components/site/flyroots-package-detail";
import { createThemeSection } from "@/lib/builder/blocks";
import { getThemeGlobals } from "@/lib/theme/globals";
import { resolveActiveTheme } from "@/lib/theme/loader";

type Props = {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const pathOf = async (params: Props["params"]) =>
  (await params).slug.map((part) => decodeURIComponent(part)).join("/");

/** A Module Builder module's list page (/<module>) or a record's page (/<module>/<record>). */
async function modulePath(parts: string[]) {
  if (parts.length > 2) return null;
  const def = await publicModule(parts[0]);
  if (!def) return null;
  if (parts.length === 1) return { def, record: null };
  const record = await getPublicRecord(def, parts[1]);
  return record ? { def, record } : null;
}

const VYAPAAR_PAGE_SEO: Record<string, { title: string; description: string; image: string }> = {
  "how-it-works": {
    title: "How It Works — 6-Step Setup & Custom Domain | Kodetri",
    description:
      "See the 6 guided steps to create your website on a free subdomain and connect your own GoDaddy, Hostinger, or Cloudflare domain.",
    image: "/images/vyapaar/cover-how-it-works.webp",
  },
  services: {
    title: "Services — Business Websites, Stores & Custom Apps | Kodetri",
    description:
      "Websites, online storefronts, industry themes, payment gateway integrations, and custom mobile apps built for local businesses.",
    image: "/images/vyapaar/cover-services.webp",
  },
  portfolio: {
    title: "Portfolio — Website & Online Store Examples | Kodetri",
    description:
      "Preview ready website and online store designs across fashion, healthcare, grocery, FMCG, and travel businesses.",
    image: "/images/vyapaar/cover-portfolio.webp",
  },
  pricing: {
    title: "Pricing — ₹399 Websites, ₹499 Online Stores & Custom | Kodetri",
    description:
      "Compare monthly and yearly plans (₹399/mo Informative, ₹499/mo E-Commerce with 17% yearly savings, 10-day free trial, and Custom plans).",
    image: "/images/vyapaar/cover-pricing.webp",
  },
  about: {
    title: "About Kodetri Technologies — Web Software for Small Businesses",
    description:
      "Kodetri Technologies in Indore builds self-serve websites, online stores, and custom web software for growing businesses.",
    image: "/images/vyapaar/cover-about.webp",
  },
  contact: {
    title: "Contact Kodetri Technologies — Support & Custom Quotes",
    description:
      "Reach Kodetri Technologies at info@kodetri.com or +91 62660 21949 for custom designs, Android apps, or website support.",
    image: "/images/vyapaar/cover-contact.webp",
  },
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const slug = await pathOf(params);
  const page = await getPublicPage(slug, requestNow());
  if (!page) {
    const found = await modulePath(slug.split("/"));
    if (found?.record)
      return pageMetadata({ title: found.record.title, description: found.record.excerpt, image: found.record.image, path: found.record.url, type: "article" });
    if (found) {
      const number = pageParam((await searchParams).page);
      return pageMetadata({ title: number > 1 ? `${found.def.name} — page ${number}` : found.def.name, path: number > 1 ? `/${found.def.slug}?page=${number}` : `/${found.def.slug}` });
    }
    return { title: { absolute: "Page not found" }, robots: { index: false } };
  }
  const seoPreset = VYAPAAR_PAGE_SEO[page.slug];
  return pageMetadata({
    title: page.name,
    metaTitle: page.metaTitle || seoPreset?.title,
    description: page.metaDescription || seoPreset?.description,
    keywords: page.metaKeywords,
    image: page.image || seoPreset?.image,
    robots: page.robots,
    path: `/${page.slug}`,
    canonical: page.canonical,
    excerpt: page.metaDescription || seoPreset?.description || page.content.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
  });
}

/** Any published page, by its slug. Nested slugs such as "company/about" work too. */
export default async function PublicPage({ params, searchParams }: Props) {
  const now = requestNow();
  const path = await pathOf(params);
  if ((await searchParams).preview === "draft") {
    const preview = await previewLayout({ slug: path });
    if (preview)
      return (
        <>
          <PreviewBar name={preview.name} isDraft={preview.isDraft} />
          <PageLayout sections={preview.sections} now={now} />
        </>
      );
  }
  const page = await getPublicPage(path, now);
  if (!page) {
    // Pages win; after them come the website pages of Module Builder modules.
    const found = await modulePath(path.split("/"));
    if (!found) notFound();
    const listHref = `/${found.def.slug}`;
    const [theme, base] = await Promise.all([resolveActiveTheme(), getWebsiteBaseUrl()]);
    const isFlyroots = theme?.info.id === "flyroots";
    if (found.record) {
      if (
        isFlyroots &&
        (found.def.slug === "tour-packages" || found.def.slug === "destinations")
      ) {
        const recordSlug = found.record.url.split("/").pop() ?? "";
        const [pkg, globals] = await Promise.all([
          getFlyrootsPackageDetail(found.def, recordSlug),
          getThemeGlobals("flyroots"),
        ]);
        if (pkg) {
          const firstBranch = Array.isArray(globals.branches)
            ? (globals.branches[0] as Record<string, unknown> | undefined)
            : undefined;
          const branchPhoneRaw = firstBranch?.phone;
          const branchPhoneHref =
            branchPhoneRaw && typeof branchPhoneRaw === "object" && "href" in branchPhoneRaw
              ? String((branchPhoneRaw as { href?: unknown }).href ?? "")
              : typeof branchPhoneRaw === "string"
                ? branchPhoneRaw
                : "";
          const branchPhoneText =
            branchPhoneRaw && typeof branchPhoneRaw === "object" && "text" in branchPhoneRaw
              ? String((branchPhoneRaw as { text?: unknown }).text ?? "")
              : branchPhoneHref.replace(/^tel:/i, "");
          const phoneDisplay = branchPhoneText.trim() || "98765 43210";
          return (
            <>
              <JsonLd
                data={breadcrumbList(base, [
                  { name: pkg.crumbListLabel, path: pkg.crumbListHref },
                  { name: pkg.title, path: pkg.url },
                ])}
              />
              <FlyrootsPackageDetail pkg={pkg} phoneDisplay={phoneDisplay} />
            </>
          );
        }
      }
      const bookingData =
        found.def.slug === "tours" ? await getTourBookingOptions() : null;
      return (
        <BuiltinScope>
          <>
            <JsonLd data={breadcrumbList(base, [{ name: found.def.name, path: listHref }, { name: found.record.title, path: found.record.url }])} />
            <PageTitle title={found.record.title} trail={[{ href: listHref, label: found.def.name }]} />
            <ModuleRecordView
              image={found.record.image}
              fields={found.record.fields}
              moduleSlug={found.def.slug}
              recordSlug={found.record.url.split("/").pop() ?? ""}
            />
            {bookingData ? (
              <section id="book-tour" className="container pb-5">
                <TourBookingForm
                  tours={bookingData.tours}
                  initialTourSlug={found.record.url.split("/").pop() ?? ""}
                  currencySymbol={bookingData.currencySymbol}
                  lockTour
                />
              </section>
            ) : null}
          </>
        </BuiltinScope>
      );
    }
    if (
      isFlyroots &&
      theme &&
      (found.def.slug === "tour-packages" || found.def.slug === "destinations")
    ) {
      const sectionTypes =
        found.def.slug === "tour-packages"
          ? ["theme:banner-packages", "theme:package-includes", "theme:package-list"]
          : [
              "theme:banner-destinations",
              "theme:destination-spotlight",
              "theme:destination-explorer",
              "theme:best-time-to-visit",
            ];
      const sections = sectionTypes
        .filter((type) => theme.sections.has(type))
        .map((type) => createThemeSection(type, {}));
      if (sections.length > 0) {
        return <PageLayout sections={sections} now={now} />;
      }
    }
    const listing = await listPublicRecords(found.def, { page: pageParam((await searchParams).page) });
    return (
      <BuiltinScope>
        <>
          <PageTitle title={found.def.name} />
          <ModuleListingView items={listing.items} page={listing.page} pages={listing.pages} basePath={listHref} />
        </>
      </BuiltinScope>
    );
  }

  // Parent paths of a nested slug become breadcrumbs.
  const parts = page.slug.split("/");
  const trail = parts.slice(0, -1).map((part, index) => ({
    href: `/${parts.slice(0, index + 1).join("/")}`,
    label: part.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
  }));

  const base = await getWebsiteBaseUrl();
  const schema = (
    <>
      <JsonLd data={breadcrumbList(base, [...trail.map((crumb) => ({ name: crumb.label, path: crumb.href })), { name: page.name, path: `/${page.slug}` }])} />
      <JsonLd data={customSchema(page.schema)} />
    </>
  );
  // A page from the visual editor brings its own design, so it gets no title band.
  if (page.builder) {
    const resolvedSearch = await searchParams;
    const planParam = typeof resolvedSearch.plan === "string" ? resolvedSearch.plan : undefined;
    return (
      <>
        {schema}
        <PageLayout sections={page.layout} now={now} contactSubject={planParam} />
      </>
    );
  }

  return (
    <BuiltinScope>
      <>
        {schema}
        <PageTitle title={page.name} trail={trail} />
        <div className="container py-5">
          {page.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
            <img src={page.image} srcSet={srcSetFor(page.image)} sizes={SIZES.content} alt="" className="img-fluid rounded mb-4 site-featured" fetchPriority="high" />
          ) : null}
          <RichContent html={page.content} now={now} fields={page.customFields} />
        </div>
      </>
    </BuiltinScope>
  );
}
