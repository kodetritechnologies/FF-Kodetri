import { notFound } from "next/navigation";
import { DeleteIcon, EditIcon } from "@/components/admin/master-ui";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { distinctValues, isId } from "@/lib/master/common";
import { can } from "@/lib/permissions";
import { Unit } from "@/models/Unit";
import { deleteUnitAction } from "./actions";
import { UnitForm } from "./unit-form";

const MESSAGES = { created: "Unit created successfully!", updated: "Unit updated successfully!" };
const BASE_TYPES = ["weight", "length", "volume", "quantity", "area", "time"];

export async function UnitScreen({ id, searchParams }: { id?: string; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Unit", id ? "update" : "view");
  if (id && !isId(id)) notFound();
  await connectDb();
  const [record, units, types] = await Promise.all([
    id ? Unit.findById(id).lean() : null,
    Unit.find({}).sort({ type: 1, conversion_factor: 1, name: 1 }).lean(),
    distinctValues(Unit, "type", BASE_TYPES),
  ]);
  if (id && !record) notFound();

  const canUpdate = can(admin.access, "Unit", "update");
  const canDelete = can(admin.access, "Unit", "delete");
  const showForm = id ? canUpdate : can(admin.access, "Unit", "create");
  const symbolOf = (unit: { symbol?: string | null; short_name?: string | null }) => unit.symbol || unit.short_name || "";

  return (
    <div className="mt-3">
      <h1 className="h4 mb-3">Manage Units</h1>
      <Flash params={await searchParams} messages={MESSAGES} />
      <div className="row g-3">
        {showForm ? (
          <div className="col-md-4">
            <UnitForm
              key={id ?? "new"}
              types={types}
              record={record ? { id: String(record._id), name: record.name, symbol: symbolOf(record), type: record.type ?? "", conversionFactor: record.conversion_factor ?? 1, isDefault: record.is_default ?? false } : null}
            />
          </div>
        ) : null}
        <div className={showForm ? "col-md-8" : "col-12"}>
          <div className="card">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span>Existing Units</span>
              <span className="badge bg-light text-dark">{units.length}</span>
            </div>
            <div className="table-responsive">
              <table className="table table-hover mb-0">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Symbol</th>
                    <th>Type</th>
                    <th>Conversion Factor</th>
                    <th>Default</th>
                    <th style={{ width: "12%" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {units.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center text-body-secondary py-4">
                        No units found.
                      </td>
                    </tr>
                  ) : (
                    units.map((unit) => (
                      <tr key={String(unit._id)} className={String(unit._id) === id ? "table-active" : undefined}>
                        <td>{unit.name}</td>
                        <td className="fw-bold">{symbolOf(unit)}</td>
                        <td>{unit.type ? <span className="badge bg-primary">{unit.type}</span> : "—"}</td>
                        <td>{unit.conversion_factor ?? 1}</td>
                        <td>{unit.is_default ? <i className="bi bi-check-circle-fill text-success" aria-label="Default" /> : null}</td>
                        <td>
                          <div className="d-flex gap-1">
                            {canUpdate ? <EditIcon href={`/admin/master/unit/${String(unit._id)}/edit`} title="Edit" /> : null}
                            {canDelete ? (
                              <DeleteIcon
                                name={unit.name}
                                html={`You are about to delete <strong>"${unit.name.replace(/[<>&"]/g, "")}"</strong>. This won't be recoverable!`}
                                run={deleteUnitAction.bind(null, String(unit._id))}
                                listHref="/admin/master/unit"
                                editingThis={String(unit._id) === id}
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
