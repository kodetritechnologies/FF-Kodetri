import { notFound } from "next/navigation";
import { DeleteIcon, EditIcon } from "@/components/admin/master-ui";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { isId } from "@/lib/master/common";
import { can } from "@/lib/permissions";
import { Currency } from "@/models/Currency";
import { deleteCurrencyAction } from "./actions";
import { CurrencyForm } from "./currency-form";

const MESSAGES = { created: "Currency created successfully!", updated: "Currency updated successfully!" };

/** Bootstrap Icons class names only; anything else (old Font Awesome names) shows as text. */
const iconClass = (icon: string) => (/^bi-[a-z0-9-]+$/.test(icon) ? `bi ${icon}` : "");

export async function CurrencyScreen({ id, searchParams }: { id?: string; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Currency", id ? "update" : "view");
  if (id && !isId(id)) notFound();
  await connectDb();
  const [record, currencies] = await Promise.all([id ? Currency.findById(id).lean() : null, Currency.find({}).sort({ is_default: -1, name: 1 }).lean()]);
  if (id && !record) notFound();

  const canUpdate = can(admin.access, "Currency", "update");
  const canDelete = can(admin.access, "Currency", "delete");
  const showForm = id ? canUpdate : can(admin.access, "Currency", "create");

  return (
    <div className="mt-3">
      <h1 className="h4 mb-3">Manage Currencies</h1>
      <Flash params={await searchParams} messages={MESSAGES} />
      <div className="row g-3">
        {showForm ? (
          <div className="col-md-4">
            <CurrencyForm
              key={id ?? "new"}
              record={record ? { id: String(record._id), name: record.name, code: record.code, symbol: record.symbol, icon: record.icon ?? "", isDefault: record.is_default } : null}
            />
          </div>
        ) : null}
        <div className={showForm ? "col-md-8" : "col-12"}>
          <div className="card">
            <div className="card-header card-header-dark">Existing Currencies</div>
            <div className="table-responsive">
              <table className="table table-striped table-hover mb-0 text-center">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Code</th>
                    <th>Symbol</th>
                    <th>Icon</th>
                    <th>Default</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {currencies.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-body-secondary py-4">
                        No currencies found.
                      </td>
                    </tr>
                  ) : (
                    currencies.map((currency) => (
                      <tr key={String(currency._id)} className={String(currency._id) === id ? "table-active" : undefined}>
                        <td>{currency.name}</td>
                        <td>{currency.code}</td>
                        <td className="fw-bold">{currency.symbol}</td>
                        <td>{currency.icon ? iconClass(currency.icon) ? <i className={iconClass(currency.icon)} aria-label={currency.icon} /> : currency.icon : "-"}</td>
                        <td>
                          {currency.is_default ? (
                            <span className="badge bg-success">
                              <i className="bi bi-check-lg" aria-hidden="true" /> Default
                            </span>
                          ) : null}
                        </td>
                        <td>
                          <div className="d-flex justify-content-center gap-1">
                            {canUpdate ? <EditIcon href={`/admin/master/currency/${String(currency._id)}/edit`} title="Edit Currency" /> : null}
                            {canDelete && !currency.is_default ? (
                              <DeleteIcon name={currency.name} run={deleteCurrencyAction.bind(null, String(currency._id))} listHref="/admin/master/currency" editingThis={String(currency._id) === id} />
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
