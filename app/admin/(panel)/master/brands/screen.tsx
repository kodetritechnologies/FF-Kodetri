import { notFound } from "next/navigation";
import { DeleteIcon, EditIcon } from "@/components/admin/master-ui";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { timeAgo } from "@/lib/format";
import { isId } from "@/lib/master/common";
import { can } from "@/lib/permissions";
import { getSiteUrl } from "@/lib/site";
import { requestNow } from "@/lib/site/now";
import { Brand } from "@/models/Brand";
import { File as FileModel } from "@/models/File";
import { Product } from "@/models/Product";
import { deleteBrandAction } from "./actions";
import { BrandForm } from "./brand-form";

const MESSAGES = { created: "Brand created successfully!", updated: "Brand updated successfully!" };

export async function BrandScreen({ id, searchParams }: { id?: string; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Brand", id ? "update" : "view");
  if (id && !isId(id)) notFound();
  await connectDb();
  const [record, brands, counts, siteUrl] = await Promise.all([
    id ? Brand.findById(id).lean() : null,
    Brand.find({}).sort({ name: 1 }).lean(),
    Product.aggregate<{ _id: unknown; n: number }>([{ $match: { deleted_at: null, brand: { $ne: null } } }, { $group: { _id: "$brand", n: { $sum: 1 } } }]),
    getSiteUrl(),
  ]);
  if (id && !record) notFound();
  const files = await FileModel.find({ _id: { $in: brands.map((brand) => brand.featured_image).filter(Boolean) } }).select("path").lean();
  const logos = new Map(files.map((file) => [String(file._id), mediaUrl(file.path)]));
  const productCount = new Map(counts.map((row) => [String(row._id), row.n]));
  const canUpdate = can(admin.access, "Brand", "update");
  const canDelete = can(admin.access, "Brand", "delete");
  const showForm = id ? canUpdate : can(admin.access, "Brand", "create");
  const now = requestNow().getTime();
  const logoOf = (value: unknown) => (value && logos.get(String(value)) ? { id: String(value), url: logos.get(String(value))! } : null);

  return (
    <div className="mt-3">
      <h1 className="h4 mb-3">Manage Brands</h1>
      <Flash params={await searchParams} messages={MESSAGES} />
      <div className="row g-3">
        {showForm ? (
          <div className="col-md-4">
            <BrandForm
              key={id ?? "new"}
              record={record ? { id: String(record._id), name: record.name, slug: record.slug, logo: logoOf(record.featured_image) } : null}
              fileAccess={{ canUpload: can(admin.access, "File", "create"), canDelete: can(admin.access, "File", "delete"), siteUrl }}
            />
          </div>
        ) : null}
        <div className={showForm ? "col-md-8" : "col-12"}>
          <div className="card">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span>Existing Brands</span>
              <span className="badge bg-light text-dark">{brands.length}</span>
            </div>
            <div className="table-responsive">
              <table className="table table-hover mb-0 align-middle">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Image</th>
                    <th>Products</th>
                    <th>Created</th>
                    <th style={{ width: "12%" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {brands.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center text-body-secondary py-4">
                        No brands found.
                      </td>
                    </tr>
                  ) : (
                    brands.map((brand) => (
                      <tr key={String(brand._id)} className={String(brand._id) === id ? "table-active" : undefined} data-testid="brand-row">
                        <td>
                          <div className="fw-semibold">{brand.name}</div>
                          <div className="small text-body-secondary">/{brand.slug}</div>
                        </td>
                        <td>
                          {logoOf(brand.featured_image) ? (
                            // eslint-disable-next-line @next/next/no-img-element -- a small logo from the media library
                            <img src={logoOf(brand.featured_image)!.url} alt="" style={{ height: 32, maxWidth: 80, objectFit: "contain" }} />
                          ) : (
                            <span className="text-body-secondary">—</span>
                          )}
                        </td>
                        <td>{productCount.get(String(brand._id)) ?? 0}</td>
                        <td>{timeAgo(brand.created_at, now)}</td>
                        <td>
                          <div className="d-flex gap-1">
                            {canUpdate ? <EditIcon href={`/admin/master/brands/${String(brand._id)}/edit`} title="Edit" /> : null}
                            {canDelete ? (
                              <DeleteIcon
                                name={brand.name}
                                html={`You are about to delete <strong>"${brand.name.replace(/[<>&"]/g, "")}"</strong>. Its products stay, without a brand.`}
                                run={deleteBrandAction.bind(null, String(brand._id))}
                                listHref="/admin/master/brands"
                                editingThis={String(brand._id) === id}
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
