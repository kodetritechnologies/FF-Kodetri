import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBuilder } from "@/components/builder/editor";
import { requirePermission } from "@/lib/auth/current";
import type { Section } from "@/lib/builder/types";
import { layoutFromHtml } from "@/lib/builder/tree";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { getWebsiteBaseUrl } from "@/lib/tenant/context";
import { can } from "@/lib/permissions";
import { allFields, type FormRow } from "@/lib/forms/fields";
import { Faq } from "@/models/Faq";
import { Form } from "@/models/Form";
import { Page } from "@/models/Page";
import { Slider } from "@/models/Slider";
import { Status } from "@/models/Status";
import { getThemeGlobals } from "@/lib/theme/globals";
import { resolveActiveTheme } from "@/lib/theme/loader";
import { renderThemeLayout } from "@/lib/theme/render";
import { aiDesignAction, createSharedSectionAction, discardDraftAction, publishLayoutAction, renderThemeSectionAction, saveDraftAction } from "./actions";
import { aiReady } from "@/lib/ai";
import { expandShared, sharedUsage } from "@/lib/builder/shared";
import { formatDateTime } from "@/lib/format";
import { getSite } from "@/lib/site";
import { SharedSection } from "@/models/SharedSection";

export const metadata: Metadata = {
  title: "Visual Editor",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function BuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePermission("Page", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const page = await Page.findOne({ _id: id, deleted_at: null }).lean();
  if (!page) notFound();

  const [sliders, faqs, forms, published] = await Promise.all([
    Slider.find({ deleted_at: null }).sort({ name: 1 }).select("name slug content").lean(),
    Faq.find({ deleted_at: null }).sort({ title: 1 }).select("title slug question_answers").lean(),
    Form.find({ deleted_at: null }).sort({ name: 1 }).select("name slug content").lean(),
    Status.findOne({ group: "content", slug: "published" }).select("_id").lean(),
  ]);

  // A saved draft opens first; otherwise the published layout with the shared sections' current
  // content. A page written with the simple editor opens with its text in one section.
  const hasDraft = Array.isArray(page.draft_layout);
  const initial: Section[] = hasDraft
    ? (page.draft_layout as Section[])
    : page.builder && Array.isArray(page.layout)
      ? await expandShared(page.layout as Section[])
      : layoutFromHtml(page.content ?? "");
  const [sharedDocs, usage, site, base, theme] = await Promise.all([
    SharedSection.find().sort({ name: 1 }).lean(),
    sharedUsage(),
    getSite(),
    getWebsiteBaseUrl(),
    resolveActiveTheme(),
  ]);
  // Shown above the canvas, so it is clear why a page may not appear on the website.
  const hasHomepage =
    page.is_homepage || Boolean(await Page.exists({ is_homepage: true, deleted_at: null }));
  const frame = theme
    ? await renderThemeLayout(theme, await getThemeGlobals(theme.info.id), theme.globalFields, {
        now: new Date(),
      })
    : [];

  return (
    <PageBuilder
      page={{
        id,
        name: page.name,
        slug: page.slug,
        liveUrl: page.is_homepage ? `${base}/` : `${base}/${page.slug}`,
        isPublic: Boolean(published && String(page.status) === String(published._id)),
        isHomepage: Boolean(page.is_homepage),
        siteHasHomepage: hasHomepage,
        draftSavedAt: hasDraft && page.draft_saved_at ? `${formatDateTime(page.draft_saved_at, site?.timezone)}${page.draft_saved_by ? ` by ${page.draft_saved_by}` : ""}` : "",
        previewUrl: `${page.is_homepage ? `${base}/` : `${base}/${page.slug}`}?preview=draft`,
      }}
      initial={initial}
      saveDraft={saveDraftAction.bind(null, id)}
      publish={publishLayoutAction.bind(null, id)}
      discardDraft={discardDraftAction.bind(null, id)}
      data={{
        sliders: sliders.map((slider) => ({
          slug: slider.slug,
          name: slider.name,
          image: slider.content[0]?.file_path ? mediaUrl(slider.content[0].file_path) : "",
        })),
        forms: forms.map((form) => ({
          slug: form.slug,
          name: form.name,
          fields: allFields((form.content as FormRow[]) ?? []).length,
        })),
        faqs: faqs.map((faq) => ({
          slug: faq.slug,
          title: faq.title,
          count: faq.question_answers.length,
        })),
        fileAccess: {
          canUpload: can(admin.access, "File", "create"),
          canDelete: can(admin.access, "File", "delete"),
          siteUrl: base,
        },
        theme: theme
          ? {
              name: theme.info.name,
              sections: [...theme.sections.values()].map((entry) => entry.def),
              frame,
            }
          : null,
        renderTheme: renderThemeSectionAction,
        shared: sharedDocs.map((doc) => ({ id: String(doc._id), name: doc.name, section: JSON.parse(JSON.stringify(doc.section)) as Section, pages: usage.get(String(doc._id)) ?? 0 })),
        createShared: createSharedSectionAction,
        aiOn: await aiReady(),
        aiDesign: aiDesignAction,
      }}
    />
  );
}
