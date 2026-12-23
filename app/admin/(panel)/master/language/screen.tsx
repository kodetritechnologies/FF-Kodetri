import { notFound } from "next/navigation";
import { DeleteIcon, EditIcon } from "@/components/admin/master-ui";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { isId } from "@/lib/master/common";
import { can } from "@/lib/permissions";
import { Language } from "@/models/Language";
import { deleteLanguageAction } from "./actions";
import { LanguageForm } from "./language-form";

const MESSAGES = { created: "Language created successfully!", updated: "Language updated successfully!" };

export async function LanguageScreen({ id, searchParams }: { id?: string; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Language", id ? "update" : "view");
  if (id && !isId(id)) notFound();
  await connectDb();
  const [record, languages] = await Promise.all([id ? Language.findById(id).lean() : null, Language.find({}).sort({ name: 1 }).lean()]);
  if (id && !record) notFound();

  const canUpdate = can(admin.access, "Language", "update");
  const canDelete = can(admin.access, "Language", "delete");
  const showForm = id ? canUpdate : can(admin.access, "Language", "create");

  return (
    <div className="mt-3">
      <h1 className="h4 mb-3">Manage Languages</h1>
      <Flash params={await searchParams} messages={MESSAGES} />
      <div className="row g-3">
        {showForm ? (
          <div className="col-md-4">
            <LanguageForm key={id ?? "new"} record={record ? { id: String(record._id), name: record.name, code: record.code, direction: record.direction } : null} />
          </div>
        ) : null}
        <div className={showForm ? "col-md-8" : "col-12"}>
          <div className="card">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span>Existing Languages</span>
              <span className="badge bg-light text-dark">{languages.length}</span>
            </div>
            <div className="table-responsive">
              <table className="table table-hover mb-0">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Code</th>
                    <th>Direction</th>
                    <th style={{ width: "12%" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {languages.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center text-body-secondary py-4">
                        No languages found.
                      </td>
                    </tr>
                  ) : (
                    languages.map((language) => (
                      <tr key={String(language._id)} className={String(language._id) === id ? "table-active" : undefined}>
                        <td>
                          {language.name} {language.is_default ? <span className="badge bg-primary ms-1">Default</span> : null}
                        </td>
                        <td>
                          <code>{language.code}</code>
                        </td>
                        <td>
                          <span className={`badge ${language.direction === "rtl" ? "bg-info" : "bg-secondary"}`}>{language.direction.toUpperCase()}</span>
                        </td>
                        <td>
                          <div className="d-flex gap-1">
                            {canUpdate ? <EditIcon href={`/admin/master/language/${String(language._id)}/edit`} title="Edit" /> : null}
                            {canDelete && !language.is_default ? (
                              <DeleteIcon
                                name={language.name}
                                title="Delete"
                                html={`You are about to delete <strong>"${language.name.replace(/[<>&"]/g, "")}"</strong>. This action cannot be undone.`}
                                run={deleteLanguageAction.bind(null, String(language._id))}
                                listHref="/admin/master/language"
                                editingThis={String(language._id) === id}
                              />
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
