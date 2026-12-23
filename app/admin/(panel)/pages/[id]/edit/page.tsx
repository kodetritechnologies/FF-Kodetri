import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { imageUrls, pageStatuses, toDateInput } from "@/lib/cms/pages";
import { countRevisions } from "@/lib/cms/revisions";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { customFieldView } from "@/lib/custom-fields/server";
import { can } from "@/lib/permissions";
import { getSite, getSiteUrl } from "@/lib/site";
import { Page } from "@/models/Page";
import { PageForm } from "./page-form";

export const metadata: Metadata = { title: "Edit Page" };

const MESSAGES: Record<string, string> = {
  created: "Page created successfully! Add the content and details below.",
  updated: "Page updated successfully!",
  revision_restored: "Revision restored successfully",
  grid_editor:
    "Page updated successfully! The website now shows the grid content. The visual design is kept; save it again in the Visual Editor to use it.",
};

/** Today's date in the site's timezone, as "YYYY-MM-DD". */
function todayIn(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export default async function EditPagePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePermission("Page", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const page = await Page.findOne({ _id: id, deleted_at: null }).lean();
  if (!page) notFound();

  const [statuses, images, revisions, site, siteUrl] = await Promise.all([
    pageStatuses(),
    imageUrls([page.featured_image]),
    countRevisions("Page", id),
    getSite(),
    getSiteUrl(),
  ]);
  const imageId = page.featured_image ? String(page.featured_image) : "";
  const imageUrl = images.get(imageId);

  return (
    <>
      <ModuleBar
        label="Edit Page"
        items={[
          ...(can(admin.access, "Page", "create")
            ? [{ href: "/admin/pages/create", label: "Create New Page", icon: "pencil" }]
            : []),
          { href: "/admin/pages", label: "All Pages", icon: "list" },
          { href: "/admin/pages/trash", label: "Trash Pages", icon: "trash" },
        ]}
        addHref={can(admin.access, "Page", "create") ? "/admin/pages/create" : undefined}
      />
      <Flash params={await searchParams} messages={MESSAGES} />
      <PageForm
        statuses={statuses.map((status) => ({ id: status.id, name: status.name }))}
        siteName={site?.name ?? "Website"}
        siteUrl={siteUrl}
        revisions={revisions}
        today={todayIn(site?.timezone ?? "UTC")}
        ckeditorLicense={getEnv().CKEDITOR_LICENSE_KEY}
        customFields={await customFieldView("pages", (page.custom_fields ?? {}) as Record<string, unknown>)}
        fileAccess={{
          canUpload: can(admin.access, "File", "create"),
          canDelete: can(admin.access, "File", "delete"),
          siteUrl,
        }}
        values={{
          id,
          name: page.name,
          slug: page.slug,
          content: page.content ?? "",
          metaTitle: page.meta_title ?? "",
          metaKeywords: page.meta_keywords ?? "",
          metaDescription: page.meta_description ?? "",
          focusKeyword: page.focus_keyword ?? "",
          robots: page.robots_meta || "index, follow",
          canonical: page.canonical_url ?? "",
          schema: page.schema_markup ?? "",
          publishedAt: toDateInput(page.published_at),
          template: page.template || "default",
          status: String(page.status),
          isHomepage: page.is_homepage,
          builder: page.builder === true,
          featuredImage: imageUrl ? { id: imageId, url: imageUrl } : null,
        }}
      />
    </>
  );
}
