import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";
import { requireSuperAdmin } from "@/lib/platform/auth";
import {
  distinctPlatformCategoryTypes,
  listThemeCategories,
  type ThemeCategorySummary,
} from "@/lib/theme/categories";
import { superToggleThemeCategoryAction } from "../actions";
import {
  DeleteCategoryButton,
  PlatformCategoryEditorCard,
} from "./category-editor";

export const metadata: Metadata = { title: "Categories" };
export const dynamic = "force-dynamic";

function orderedByHierarchy(cats: ThemeCategorySummary[]): Array<{ cat: ThemeCategorySummary; depth: number }> {
  const ids = new Set(cats.map((c) => c.id));
  const out: Array<{ cat: ThemeCategorySummary; depth: number }> = [];
  const walk = (parent: string | null, depth: number) => {
    for (const item of cats.filter((c) => (parent === null ? !c.parent || !ids.has(c.parent) : c.parent === parent))) {
      out.push({ cat: item, depth });
      if (depth < 10) walk(item.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export default async function SuperAdminCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; saved?: string; count?: string; type?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;

  const [categories, types] = await Promise.all([
    listThemeCategories(),
    distinctPlatformCategoryTypes(),
  ]);

  const editingRaw = params.edit ? categories.find((cat) => cat.id === params.edit) ?? null : null;
  const editing = editingRaw
    ? { id: editingRaw.id, name: editingRaw.name, type: editingRaw.type, parent: editingRaw.parent }
    : null;
  const defaultType = params.type && types.includes(params.type.toLowerCase()) ? params.type.toLowerCase() : "theme";
  const parentOptions = categories.map((c) => ({ id: c.id, name: c.name, type: c.type, parent: c.parent }));
  const typesInUse = [...new Set(categories.map((c) => c.type))].sort();

  return (
    <>
      <PageHeader
        title="Categories"
        description="Create categories and choose a module (Theme, Website, Industry, Module, or a custom module)."
        action={
          <Link href="/super-admin/themes" className="btn btn-outline-primary btn-sm">
            Go to Themes
          </Link>
        }
      />

      {params.saved === "updated" || params.saved === "created" ? (
        <AutoDismissAlert
          className="alert alert-success py-2 px-3 small"
          durationMs={2000}
          clearUrlParams
          resetKey={`${params.saved}:${params.count ?? ""}`}
        >
          {params.saved === "updated"
            ? "Category updated successfully."
            : params.count
              ? `Created ${params.count} category item(s).`
              : "Category created successfully."}
        </AutoDismissAlert>
      ) : null}

      <div className="row g-4 align-items-start">
        <div className="col-lg-5">
          <PlatformCategoryEditorCard
            key={editing?.id ?? `new:${defaultType}`}
            editing={editing}
            types={types}
            defaultType={defaultType}
            options={parentOptions}
          />
        </div>

        <div className="col-lg-7 u-stack">
          {typesInUse.length === 0 ? (
            <div className="card">
              <div className="card-body text-body-secondary">
                No categories found yet. Create your first category using the form.
              </div>
            </div>
          ) : (
            typesInUse.map((groupType) => {
              const groupCats = orderedByHierarchy(categories.filter((c) => c.type === groupType));
              const title = groupType[0].toUpperCase() + groupType.slice(1);
              return (
                <div key={groupType} className="card">
                  <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
                    <span>{title}</span>
                    <span className="badge bg-light text-dark">{groupCats.length}</span>
                  </div>
                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead>
                        <tr>
                          <th>Category</th>
                          <th>Status</th>
                          <th className="text-end">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {groupCats.map(({ cat, depth }) => (
                          <tr key={cat.id}>
                            <td>
                              <div className="fw-semibold" style={{ paddingLeft: depth * 18 }}>
                                {depth > 0 ? <span className="text-body-secondary me-1">↳</span> : null}
                                {cat.name}
                              </div>
                            </td>
                            <td>
                              <span className={`badge bg-${cat.isActive ? "success" : "secondary"}`}>
                                {cat.isActive ? "Active" : "Hidden"}
                              </span>
                            </td>
                            <td className="text-end">
                              <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                                <Link
                                  href={`/super-admin/categories?edit=${cat.id}`}
                                  className="btn btn-outline-primary btn-sm"
                                >
                                  Edit
                                </Link>
                                <form action={superToggleThemeCategoryAction}>
                                  <input type="hidden" name="id" value={cat.id} />
                                  <button type="submit" className="btn btn-outline-secondary btn-sm">
                                    {cat.isActive ? "Hide" : "Show"}
                                  </button>
                                </form>
                                <DeleteCategoryButton id={cat.id} />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}
