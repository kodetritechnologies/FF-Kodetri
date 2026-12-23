import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";
import { InlineDeleteButton } from "@/components/platform/inline-delete-button";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { listPlatformTimezones } from "@/lib/platform/masters";
import {
  superDeleteTimezoneAction,
  superSetDefaultTimezoneAction,
  superToggleTimezoneAction,
} from "../masters-actions";
import { PlatformTimezoneEditorCard } from "./timezone-editor";

export const metadata: Metadata = { title: "Timezones" };
export const dynamic = "force-dynamic";

export default async function SuperAdminTimezonesPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; saved?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const timezones = await listPlatformTimezones();

  const editingRaw = params.edit ? timezones.find((t) => t.id === params.edit) ?? null : null;
  const editing = editingRaw
    ? { id: editingRaw.id, name: editingRaw.name, label: editingRaw.label, isDefault: editingRaw.isDefault }
    : null;

  return (
    <>
      <PageHeader
        title="Timezones"
        description="Manage which timezones and default timezone appear during website registration."
      />

      {params.saved === "updated" || params.saved === "created" ? (
        <AutoDismissAlert
          className="alert alert-success py-2 px-3 small"
          durationMs={2000}
          clearUrlParams
          resetKey={params.saved}
        >
          {params.saved === "updated"
            ? "Timezone updated successfully."
            : "Timezone created successfully."}
        </AutoDismissAlert>
      ) : null}

      <div className="row g-4 align-items-start">
        <div className="col-lg-4">
          <PlatformTimezoneEditorCard key={editing?.id ?? "new"} editing={editing} />
        </div>

        <div className="col-lg-8">
          <div className="card">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span>Configured Timezones</span>
              <span className="badge bg-light text-dark">{timezones.length}</span>
            </div>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>Timezone</th>
                    <th>Display Label</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {timezones.map((tz) => (
                    <tr key={tz.id} className={tz.id === params.edit ? "table-active" : undefined}>
                      <td>
                        <code>{tz.name}</code>
                        {tz.isDefault ? <span className="badge bg-primary ms-2">Default</span> : null}
                      </td>
                      <td className="small">{tz.label}</td>
                      <td>
                        <span className={`badge bg-${tz.isActive ? "success" : "secondary"}`}>
                          {tz.isActive ? "Active" : "Hidden"}
                        </span>
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                          <Link
                            href={`/super-admin/timezones?edit=${tz.id}`}
                            className="btn btn-outline-primary btn-sm"
                          >
                            Edit
                          </Link>
                          {!tz.isDefault ? (
                            <>
                              <form action={superSetDefaultTimezoneAction}>
                                <input type="hidden" name="id" value={tz.id} />
                                <button type="submit" className="btn btn-outline-success btn-sm">
                                  Set Default
                                </button>
                              </form>
                              <form action={superToggleTimezoneAction}>
                                <input type="hidden" name="id" value={tz.id} />
                                <button type="submit" className="btn btn-outline-secondary btn-sm">
                                  {tz.isActive ? "Hide" : "Show"}
                                </button>
                              </form>
                              <InlineDeleteButton id={tz.id} onDelete={superDeleteTimezoneAction} />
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
