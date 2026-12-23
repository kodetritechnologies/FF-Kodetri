import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";
import { InlineDeleteButton } from "@/components/platform/inline-delete-button";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { listPlatformLanguages } from "@/lib/platform/masters";
import {
  superDeleteLanguageAction,
  superSetDefaultLanguageAction,
  superToggleLanguageAction,
} from "../masters-actions";
import { PlatformLanguageEditorCard } from "./language-editor";

export const metadata: Metadata = { title: "Languages" };
export const dynamic = "force-dynamic";

export default async function SuperAdminLanguagesPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; saved?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const languages = await listPlatformLanguages();

  const editingRaw = params.edit ? languages.find((l) => l.id === params.edit) ?? null : null;
  const editing = editingRaw
    ? {
        id: editingRaw.id,
        name: editingRaw.name,
        code: editingRaw.code,
        isDefault: editingRaw.isDefault,
      }
    : null;

  return (
    <>
      <PageHeader
        title="Languages"
        description="Manage platform languages and default locale available on the admin registration page."
      />

      {params.saved === "updated" || params.saved === "created" ? (
        <AutoDismissAlert
          className="alert alert-success py-2 px-3 small"
          durationMs={2000}
          clearUrlParams
          resetKey={params.saved}
        >
          {params.saved === "updated"
            ? "Language updated successfully."
            : "Language created successfully."}
        </AutoDismissAlert>
      ) : null}

      <div className="row g-4 align-items-start">
        <div className="col-lg-4">
          <PlatformLanguageEditorCard key={editing?.id ?? "new"} editing={editing} />
        </div>

        <div className="col-lg-8">
          <div className="card">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span>Configured Languages</span>
              <span className="badge bg-light text-dark">{languages.length}</span>
            </div>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Code</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {languages.map((lang) => (
                    <tr key={lang.id} className={lang.id === params.edit ? "table-active" : undefined}>
                      <td>
                        <span className="fw-semibold">{lang.name}</span>
                        {lang.isDefault ? <span className="badge bg-primary ms-2">Default</span> : null}
                      </td>
                      <td>
                        <code>{lang.code}</code>
                      </td>
                      <td>
                        <span className={`badge bg-${lang.isActive ? "success" : "secondary"}`}>
                          {lang.isActive ? "Active" : "Hidden"}
                        </span>
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                          <Link
                            href={`/super-admin/languages?edit=${lang.id}`}
                            className="btn btn-outline-primary btn-sm"
                          >
                            Edit
                          </Link>
                          {!lang.isDefault ? (
                            <>
                              <form action={superSetDefaultLanguageAction}>
                                <input type="hidden" name="id" value={lang.id} />
                                <button type="submit" className="btn btn-outline-success btn-sm">
                                  Set Default
                                </button>
                              </form>
                              <form action={superToggleLanguageAction}>
                                <input type="hidden" name="id" value={lang.id} />
                                <button type="submit" className="btn btn-outline-secondary btn-sm">
                                  {lang.isActive ? "Hide" : "Show"}
                                </button>
                              </form>
                              <InlineDeleteButton id={lang.id} onDelete={superDeleteLanguageAction} />
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
