import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { formChoices, formFiles, formRegions } from "@/lib/modules/form-data";
import type { ModuleInfo } from "@/lib/modules/load";
import { can } from "@/lib/permissions";
import { getSiteUrl } from "@/lib/site";
import { ModuleRecord } from "@/models/ModuleRecord";
import { RecordForm } from "./record-form";

/** The menu at the top of a module's record screens. */
export function recordMenu(def: ModuleInfo, canCreate: boolean) {
  return [
    ...(canCreate ? [{ href: `${def.basePath}/create`, label: `Create ${def.name}`, icon: "pencil" }] : []),
    { href: def.basePath, label: `All ${def.name}`, icon: "list" },
    ...(def.softDelete ? [{ href: `${def.basePath}/trash`, label: `Trash ${def.name}`, icon: "trash" }] : []),
  ];
}

/** Create or edit one record. For a single page module, the screen of its only record. */
export async function RecordFormPage({ def, recordId }: { def: ModuleInfo; recordId: string | null }) {
  const single = def.type === "single_page";
  await connectDb();
  let record = null;
  if (single) record = await ModuleRecord.findOne({ module: def.id, deleted_at: null }).lean();
  else if (recordId) {
    if (!/^[0-9a-f]{24}$/.test(recordId)) notFound();
    record = await ModuleRecord.findOne({ _id: recordId, module: def.id, deleted_at: null }).lean();
    if (!record) notFound();
  }
  const admin = await requirePermission(def.permission, single ? "view" : record ? "update" : "create");
  const canSave = can(admin.access, def.permission, record ? "update" : "create");

  const data = (record?.data ?? {}) as Record<string, unknown>;
  const passwords = def.fields.filter((field) => field.type === "input" && field.input_type === "password").map((field) => field.name);
  const values = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(data).filter(([key]) => !passwords.includes(key))))) as Record<string, unknown>;
  const [choices, files, regions, siteUrl] = await Promise.all([formChoices(def), formFiles(def, data), formRegions(def, data), getSiteUrl()]);

  const title = single ? def.name : record ? `Edit ${def.name}` : `Create ${def.name}`;
  const revision = def.manageRevision && record ? (
    <a href={`${def.basePath}/${record._id}/timeline`} className="btn btn-outline-primary">
      <i className="bi bi-clock-history me-1" aria-hidden="true" /> Revision
    </a>
  ) : null;

  return (
    <>
      {single ? (
        <div className="page-bar">
          <div className="d-flex align-items-center gap-2">
            <h1 className="h5 mb-0">{def.name}</h1>
            {revision}
          </div>
        </div>
      ) : (
        <ModuleBar label={title} items={recordMenu(def, can(admin.access, def.permission, "create"))} extra={revision} />
      )}
      <RecordForm
        key={record ? String(record.updated_at) : "new"}
        moduleSlug={def.slug}
        moduleName={def.name}
        type={def.type}
        layout={def.layout}
        statusColumn={def.statusColumn}
        record={
          record
            ? {
                id: String(record._id),
                slug: record.slug,
                status: record.status,
                values,
                savedPasswords: passwords.filter((name) => Boolean(data[name])),
              }
            : null
        }
        choices={choices}
        regions={regions}
        files={files}
        access={{ canUpload: can(admin.access, "File", "create"), canDelete: can(admin.access, "File", "delete"), siteUrl }}
        licenseKey={getEnv().CKEDITOR_LICENSE_KEY}
        listHref={def.basePath}
        canSave={canSave}
      />
    </>
  );
}
