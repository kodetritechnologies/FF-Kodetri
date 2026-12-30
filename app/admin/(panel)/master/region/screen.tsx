import { notFound } from "next/navigation";
import { TreeView } from "@/components/admin/master-ui";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { isId } from "@/lib/master/common";
import { can } from "@/lib/permissions";
import { getSiteUrl } from "@/lib/site";
import { ensureWebsiteRegions } from "@/lib/store/regions-seed";
import { Currency } from "@/models/Currency";
import { File } from "@/models/File";
import { Region } from "@/models/Region";
import { deleteRegionAction } from "./actions";
import { RegionForm } from "./region-form";

const MESSAGES = { created: "Region(s) created successfully!", updated: "Region updated successfully!" };

export async function RegionScreen({ id, searchParams }: { id?: string; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Region", id ? "update" : "view");
  if (id && !isId(id)) notFound();
  const params = await searchParams;

  await connectDb();
  await ensureWebsiteRegions();
  const [record, regions, currencies, siteUrl] = await Promise.all([
    id ? Region.findById(id).lean() : null,
    Region.find({}).sort({ name: 1 }).limit(5000).lean(),
    Currency.find({}).sort({ name: 1 }).lean(),
    getSiteUrl(),
  ]);
  if (id && !record) notFound();
  const image = record?.featured_image ? await File.findById(record.featured_image).select("path").lean() : null;

  const showForm = id ? can(admin.access, "Region", "update") : can(admin.access, "Region", "create");
  const options = regions.map((region) => ({ id: String(region._id), name: region.name, type: region.type, parent: region.parent ? String(region.parent) : null }));
  const flash = typeof params.count === "string" && params.notice === "created" ? { created: `${params.count} region(s) created successfully!` } : {};

  return (
    <div className="mt-3">
      <Flash params={params} messages={{ ...MESSAGES, ...flash }} />
      <div className="row g-3">
        {showForm ? (
          <div className="col-md-6">
            <RegionForm
              key={id ?? "new"}
              options={options}
              extraTypes={[...new Set(regions.map((region) => region.type))]}
              currencies={currencies.map((currency) => ({ id: String(currency._id), label: `${currency.name} (${currency.code})` }))}
              fileAccess={{ canUpload: can(admin.access, "File", "create"), canDelete: can(admin.access, "File", "delete"), siteUrl }}
              record={
                record
                  ? {
                      id: String(record._id),
                      name: record.name,
                      type: record.type,
                      parent: record.parent ? String(record.parent) : "",
                      currency: record.currency ? String(record.currency) : "",
                      isFeatured: record.is_featured ?? false,
                      image: image ? { id: String(image._id), url: mediaUrl(image.path) } : null,
                    }
                  : null
              }
            />
          </div>
        ) : null}
        <div className={showForm ? "col-md-6" : "col-12"}>
          <div className="card">
            <div className="card-header card-header-dark">Region Hierarchy</div>
            <div className="card-body">
              <TreeView
                nodes={options.map((option) => ({ id: option.id, label: `${option.name} (${option.type})`, parent: option.parent }))}
                listHref="/admin/master/region"
                remove={deleteRegionAction}
                canDelete={can(admin.access, "Region", "delete")}
                deleteHtml="This will permanently delete <strong>{name}</strong> and any child regions. This action cannot be undone."
                icon="geo-alt-fill"
                activeId={id}
                empty="No regions found."
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
