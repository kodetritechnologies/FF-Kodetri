import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import type { Section } from "@/lib/builder/types";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { getSite } from "@/lib/site";
import { Page } from "@/models/Page";
import { SharedSection } from "@/models/SharedSection";
import { SharedRowActions } from "./row-actions";

export const metadata: Metadata = { title: "Shared Sections" };
export const dynamic = "force-dynamic";

export default async function SharedSectionsPage() {
  await requirePermission("Page", "update");
  await connectDb();
  const [docs, site] = await Promise.all([SharedSection.find().sort({ name: 1 }).lean(), getSite()]);
  const pages = await Page.find({ deleted_at: null, $or: [{ "layout.shared.id": { $in: docs.map((doc) => String(doc._id)) } }, { "draft_layout.shared.id": { $in: docs.map((doc) => String(doc._id)) } }] })
    .select("name layout.shared draft_layout.shared")
    .lean();
  const pagesOf = (id: string) =>
    pages.filter((page) => [...((page.layout ?? []) as Section[]), ...((page.draft_layout ?? []) as Section[])].some((section) => section?.shared?.id === id)).map((page) => ({ id: String(page._id), name: page.name }));
  return (
    <>
      <PageHeader title="Shared Sections" description="Sections designed once and used on several pages. Make one in the visual editor: select a section → Save as shared section." />
      <div className="card">
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th>Name</th>
                <th>Kind</th>
                <th>Used on</th>
                <th>Last changed</th>
                <th style={{ width: 160 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {docs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-body-secondary py-4">
                    No shared sections yet.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => {
                  const section = doc.section as Section;
                  const used = pagesOf(String(doc._id));
                  return (
                    <tr key={String(doc._id)}>
                      <td className="fw-semibold">
                        <i className="bi bi-link-45deg me-1 text-primary" aria-hidden="true" />
                        {doc.name}
                      </td>
                      <td className="small">{section.theme ? "Theme section" : `${section.columns?.length ?? 0} column(s)`}</td>
                      <td className="small">
                        {used.length === 0 ? (
                          <span className="text-body-secondary">No pages</span>
                        ) : (
                          used.map((page, index) => (
                            <span key={page.id}>
                              {index ? ", " : ""}
                              <a href={`/admin/builder/${page.id}`}>{page.name}</a>
                            </span>
                          ))
                        )}
                      </td>
                      <td className="small">
                        {formatDateTime(doc.updated_at, site?.timezone)}
                        {doc.updated_by ? <div className="text-body-secondary">by {doc.updated_by}</div> : null}
                      </td>
                      <td>
                        <SharedRowActions id={String(doc._id)} name={doc.name} pages={used.length} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
