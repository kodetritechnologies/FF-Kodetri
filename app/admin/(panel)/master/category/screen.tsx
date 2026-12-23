import { notFound } from "next/navigation";
import { TreeView } from "@/components/admin/master-ui";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { visibleCategoryTypes } from "@/lib/master/category-visibility";
import { distinctValues, isId } from "@/lib/master/common";
import { can } from "@/lib/permissions";
import { getSiteUrl } from "@/lib/site";
import { Category } from "@/models/Category";
import { File } from "@/models/File";
import { deleteCategoryAction } from "./actions";
import { CategoryForm } from "./category-form";
import { TypeVisibility } from "./type-visibility";

const MESSAGES = { created: "New categories created successfully!", updated: "Category updated successfully!" };

export async function CategoryScreen({ id, searchParams }: { id?: string; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Category", id ? "update" : "view");
  if (id && !isId(id)) notFound();
  const params = await searchParams;

  await connectDb();
  const [record, categories, types, visible, siteUrl] = await Promise.all([
    id ? Category.findById(id).lean() : null,
    Category.find({}).sort({ name: 1 }).limit(2000).lean(),
    distinctValues(Category, "type", ["tour", "product", "blog"]),
    visibleCategoryTypes(),
    getSiteUrl(),
  ]);
  if (id && !record) notFound();
  const image = record?.featured_image ? await File.findById(record.featured_image).select("path").lean() : null;

  const canUpdate = can(admin.access, "Category", "update");
  const canDelete = can(admin.access, "Category", "delete");
  const showForm = id ? canUpdate : can(admin.access, "Category", "create");
  const options = categories.map((category) => ({ id: String(category._id), name: category.name, type: category.type, parent: category.parent ? String(category.parent) : null }));
  const typesInUse = [...new Set(categories.map((category) => category.type))].sort();
  const flash = typeof params.count === "string" && params.notice === "created" ? { created: `"${params.count}" New Categories created successfully!` } : {};

  return (
    <div className="mt-3">
      <Flash params={params} messages={{ ...MESSAGES, ...flash }} />
      <div className="row g-3">
        {showForm ? (
          <div className="col-md-6">
            <CategoryForm
              key={id ?? "new"}
              types={types}
              options={options}
              fileAccess={{ canUpload: can(admin.access, "File", "create"), canDelete: can(admin.access, "File", "delete"), siteUrl }}
              record={
                record
                  ? {
                      id: String(record._id),
                      name: record.name,
                      type: record.type,
                      parent: record.parent ? String(record.parent) : "",
                      isFeatured: record.is_featured,
                      image: image ? { id: String(image._id), url: mediaUrl(image.path) } : null,
                    }
                  : null
              }
            />
          </div>
        ) : null}
        <div className={showForm ? "col-md-6" : "col-12"}>
          {typesInUse.length === 0 ? (
            <div className="card">
              <div className="card-body text-body-secondary">No categories found. Create your first category using the form.</div>
            </div>
          ) : (
            typesInUse.map((type) => (
              <div key={type} className="card mb-3">
                <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
                  <span>
                    {type[0].toUpperCase() + type.slice(1)} <span className="fw-normal opacity-75">(type: {type})</span>
                  </span>
                  <TypeVisibility type={type} initial={visible ? visible.includes(type) : true} disabled={!canUpdate} />
                </div>
                <div className="card-body">
                  <TreeView
                    nodes={options.filter((option) => option.type === type).map((option) => ({ id: option.id, label: option.name, parent: option.parent }))}
                    listHref="/admin/master/category"
                    remove={deleteCategoryAction}
                    canDelete={canDelete}
                    deleteHtml={'Are you sure you want to delete <strong>"{name}"</strong> and every category under it? Blog posts lose these categories. This action cannot be undone.'}
                    activeId={id}
                    empty="No categories found."
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
