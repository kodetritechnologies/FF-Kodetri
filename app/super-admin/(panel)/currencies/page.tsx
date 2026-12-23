import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";
import { InlineDeleteButton } from "@/components/platform/inline-delete-button";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { listPlatformCurrencies } from "@/lib/platform/masters";
import {
  superDeleteCurrencyAction,
  superSetDefaultCurrencyAction,
  superToggleCurrencyAction,
} from "../masters-actions";
import { PlatformCurrencyEditorCard } from "./currency-editor";

export const metadata: Metadata = { title: "Currencies" };
export const dynamic = "force-dynamic";

const iconClass = (icon: string) => (/^bi-[a-z0-9-]+$/.test(icon) ? `bi ${icon}` : "");

export default async function SuperAdminCurrenciesPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; saved?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const currencies = await listPlatformCurrencies();

  const editingRaw = params.edit ? currencies.find((c) => c.id === params.edit) ?? null : null;
  const editing = editingRaw
    ? {
        id: editingRaw.id,
        name: editingRaw.name,
        code: editingRaw.code,
        symbol: editingRaw.symbol,
        icon: editingRaw.icon,
        isDefault: editingRaw.isDefault,
      }
    : null;

  return (
    <>
      <PageHeader
        title="Currencies"
        description="Manage platform currencies selectable for countries and new website registrations."
      />

      {params.saved === "updated" || params.saved === "created" ? (
        <AutoDismissAlert
          className="alert alert-success py-2 px-3 small"
          durationMs={2000}
          clearUrlParams
          resetKey={params.saved}
        >
          {params.saved === "updated"
            ? "Currency updated successfully."
            : "Currency created successfully."}
        </AutoDismissAlert>
      ) : null}

      <div className="row g-4 align-items-start">
        <div className="col-lg-4">
          <PlatformCurrencyEditorCard key={editing?.id ?? "new"} editing={editing} />
        </div>

        <div className="col-lg-8">
          <div className="card">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span>Configured Currencies</span>
              <span className="badge bg-light text-dark">{currencies.length}</span>
            </div>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Code</th>
                    <th>Symbol</th>
                    <th>Icon</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {currencies.map((cur) => (
                    <tr key={cur.id} className={cur.id === params.edit ? "table-active" : undefined}>
                      <td>
                        <span className="fw-semibold">{cur.name}</span>
                        {cur.isDefault ? <span className="badge bg-primary ms-2">Default</span> : null}
                      </td>
                      <td>
                        <code>{cur.code}</code>
                      </td>
                      <td className="fw-bold">{cur.symbol}</td>
                      <td>
                        {cur.icon ? (
                          iconClass(cur.icon) ? (
                            <i className={iconClass(cur.icon)} aria-label={cur.icon} />
                          ) : (
                            cur.icon
                          )
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <span className={`badge bg-${cur.isActive ? "success" : "secondary"}`}>
                          {cur.isActive ? "Active" : "Hidden"}
                        </span>
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                          <Link
                            href={`/super-admin/currencies?edit=${cur.id}`}
                            className="btn btn-outline-primary btn-sm"
                          >
                            Edit
                          </Link>
                          {!cur.isDefault ? (
                            <>
                              <form action={superSetDefaultCurrencyAction}>
                                <input type="hidden" name="id" value={cur.id} />
                                <button type="submit" className="btn btn-outline-success btn-sm">
                                  Set Default
                                </button>
                              </form>
                              <form action={superToggleCurrencyAction}>
                                <input type="hidden" name="id" value={cur.id} />
                                <button type="submit" className="btn btn-outline-secondary btn-sm">
                                  {cur.isActive ? "Hide" : "Show"}
                                </button>
                              </form>
                              <InlineDeleteButton id={cur.id} onDelete={superDeleteCurrencyAction} />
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
