import Link from "next/link";
import { DataTable, type Column } from "@/components/admin/data-table";
import { ModuleBar, RowIconAction, RowIconLink } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { RecordList } from "@/components/admin/record-list";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { formatDateTime, timeAgo } from "@/lib/format";
import { paginate, readListQuery, searchFilter } from "@/lib/paginate";
import { can } from "@/lib/permissions";
import { getSite, getSiteUrl } from "@/lib/site";
import { ProductChat } from "./product-chat";
import { requestNow } from "@/lib/site/now";
import { File as FileModel } from "@/models/File";
import { Product, type ProductDoc } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { duplicateProductAction } from "./actions";
import { PRODUCT_MENU } from "./menu";
import { QuickPrice } from "./quick-price";

type Row = ProductDoc & { _id: unknown; created_at: Date; updated_at: Date };

const FILTERS: Record<string, { label: string; filter: Record<string, unknown> }> = {
  "out-of-stock": { label: "Out of Stock", filter: { stock: { $lte: 0 } } },
  unlimited: { label: "Unlimited", filter: { stock: null } },
  "on-sale": { label: "On Sale", filter: { on_sale: true } },
};
const STATUS_BADGE: Record<string, [string, string]> = {
  draft: ["Draft", "bg-secondary"],
  published: ["Published", "bg-success"],
  coming_soon: ["Coming Soon", "bg-info text-dark"],
  archived: ["Archived", "bg-dark"],
};

export async function ProductList({ searchParams, trash = false }: { searchParams: Promise<Record<string, string | string[] | undefined>>; trash?: boolean }) {
  const admin = await requirePermission("Product", "view");
  const params = await searchParams;
  const query = readListQuery(params, [], { sort: "", dir: "desc" });
  const filterKey = typeof params.filter === "string" && FILTERS[params.filter] ? params.filter : "";
  const basePath = trash ? "/admin/products/trash" : "/admin/products";
  await connectDb();
  const base = { deleted_at: trash ? { $ne: null } : null };
  // Search also finds products by a variant's SKU or barcode.
  const skuMatches = query.q ? (await ProductVariant.find(searchFilter(query.q, ["sku", "barcode"])).select("product").limit(200).lean()).map((row) => row.product) : [];
  const search = query.q ? { $or: [searchFilter(query.q, ["name", "slug"]), ...(skuMatches.length ? [{ _id: { $in: skuMatches } }] : [])] } : {};
  const [page, site, totals, siteUrl] = await Promise.all([
    paginate<Row>(Product, { ...base, ...search, ...(filterKey ? FILTERS[filterKey].filter : {}) }, { page: query.page, limit: query.count, sort: trash ? { deleted_at: -1 } : { created_at: -1 } }),
    getSite(),
    trash
      ? null
      : Promise.all([Product.countDocuments(base), ...Object.values(FILTERS).map((item) => Product.countDocuments({ ...base, ...item.filter }))]),
    getSiteUrl(),
  ]);
  const ids = page.items.map((row) => String(row._id));
  const [variants, files] = await Promise.all([
    ProductVariant.find({ product: { $in: ids } }).sort({ position: 1 }).select("product price sale_price sku is_default").lean(),
    FileModel.find({ _id: { $in: page.items.map((row) => row.featured_image).filter(Boolean) } }).select("path").lean(),
  ]);
  const images = new Map(files.map((file) => [String(file._id), mediaUrl(file.path)]));
  const now = requestNow().getTime();
  const currency = site?.currency?.symbol ?? "";
  const canUpdate = can(admin.access, "Product", "update");
  const canCreate = can(admin.access, "Product", "create");
  const canTrash = can(admin.access, "Product", "trash");
  const canDelete = can(admin.access, "Product", "delete");

  const columns: Column<Row>[] = [
    {
      key: "name",
      label: "Name",
      render: (row) => {
        const image = row.featured_image ? images.get(String(row.featured_image)) : undefined;
        const sku = variants.find((variant) => String(variant.product) === String(row._id) && variant.is_default)?.sku;
        return (
          <div className="d-flex align-items-center gap-2">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element -- a thumbnail from the media library
              <img src={image} alt="" width={40} height={40} className="rounded border" style={{ objectFit: "cover" }} />
            ) : (
              <span className="rounded border bg-body-tertiary d-inline-flex align-items-center justify-content-center" style={{ width: 40, height: 40 }}>
                <i className="bi bi-image text-body-secondary" aria-hidden="true" />
              </span>
            )}
            <div>
              {trash ? <span className="fw-semibold">{row.name}</span> : <Link href={`/admin/products/${row._id}/edit`} className="fw-semibold">{row.name}</Link>}
              <div className="small text-body-secondary">
                /{row.slug}
                {sku ? ` · SKU ${sku}` : ""}
                {row.is_digital ? " · Digital" : ""}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: "price",
      label: "Price (MRP / Sale)",
      width: "18%",
      render: (row) => {
        if (row.type === "simple") {
          const variant = variants.find((item) => String(item.product) === String(row._id));
          return variant ? <QuickPrice productId={String(row._id)} price={variant.price} sale={variant.sale_price ?? null} currency={currency} editable={canUpdate && !trash} /> : "—";
        }
        return row.price_min === row.price_max ? `${currency}${row.price_min}` : `${currency}${row.price_min} – ${currency}${row.price_max}`;
      },
    },
    {
      key: "stock",
      label: "Availability",
      width: "12%",
      render: (row) =>
        row.stock === null || row.stock === undefined ? <span className="badge bg-info-subtle text-info">Unlimited</span> : row.stock > 0 ? <span className="badge bg-success-subtle text-success">In stock ({row.stock})</span> : <span className="badge bg-danger-subtle text-danger">Out of stock</span>,
    },
    { key: "type", label: "Type", width: "8%", render: (row) => (row.type === "variable" ? `Variable (${variants.filter((item) => String(item.product) === String(row._id)).length})` : "Simple") },
    {
      key: "status",
      label: "Status",
      width: "12%",
      render: (row) => {
        const [label, badge] = STATUS_BADGE[row.status] ?? [row.status, "bg-secondary"];
        return (
          <>
            <span className={`badge ${badge}`}>{label}</span>
            {row.status === "coming_soon" && row.published_at ? <div className="small text-body-secondary">{formatDateTime(row.published_at, site?.timezone)}</div> : null}
          </>
        );
      },
    },
    { key: "created", label: trash ? "Deleted" : "Created", width: "10%", render: (row) => timeAgo(trash ? (row.deleted_at as Date) : row.created_at, now) },
    {
      key: "actions",
      label: "Actions",
      width: "12%",
      render: (row) => {
        const id = String(row._id);
        if (trash)
          return (
            <div className="d-flex gap-1">
              {canTrash ? <RowIconAction action="restore" id={id} icon="arrow-counterclockwise" title="Restore Product" tone="success" /> : null}
              {canDelete ? <RowIconAction action="delete" id={id} icon="trash" title="Permanent Delete" tone="danger" /> : null}
            </div>
          );
        return (
          <div className="d-flex gap-1">
            {canUpdate ? <RowIconLink href={`/admin/products/${id}/edit`} icon="pencil" title="Edit Product" /> : null}
            {canCreate ? <RowIconAction action="duplicate" id={id} icon="copy" title="Duplicate Product" /> : null}
            {row.status === "published" ? (
              <a href={`${siteUrl}/product/${row.slug}`} target="_blank" rel="noreferrer" className="btn btn-sm btn-ghost-secondary" title="View in the store">
                <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
              </a>
            ) : null}
            {canTrash ? <RowIconAction action="trash" id={id} icon="trash" title="Move to Trash" tone="danger" /> : null}
          </div>
        );
      },
    },
  ];

  const keep: Record<string, string> = filterKey ? { filter: filterKey } : {};
  return (
    <RecordList moduleKey="products" trash={trash} onDuplicate={duplicateProductAction}>
      <ModuleBar
        label={trash ? "Trash Products" : "All Products"}
        items={PRODUCT_MENU.filter((item) => (item.icon !== "pencil" || canCreate) && (item.icon !== "upload" || canCreate || canUpdate))}
        addHref={canCreate && !trash ? "/admin/products/create" : undefined}
        extra={
          trash && canDelete ? (
            <button type="button" className="btn btn-outline-danger" data-empty-trash>
              <i className="bi bi-trash-fill me-1" aria-hidden="true" /> Empty Trash
            </button>
          ) : !trash ? (
            <>
              <a className="btn btn-outline-secondary" href="/api/admin/products/export" download>
                <i className="bi bi-download me-1" aria-hidden="true" /> Export
              </a>
              {canCreate || canUpdate ? (
                <Link className="btn btn-outline-secondary" href="/admin/products/import">
                  <i className="bi bi-upload me-1" aria-hidden="true" /> Import
                </Link>
              ) : null}
              <ProductChat symbol={currency} canCreate={canCreate} canUpdate={canUpdate} />
            </>
          ) : null
        }
        search={{ basePath, query, placeholder: "Name, slug or SKU", keep }}
      />
      <Flash params={params} messages={{ created: "Product created successfully!", not_found: "That record no longer exists.", forbidden: "You do not have permission to do that." }} />
      {params.warning === "stock" ? <div className="alert alert-warning">Product saved, but the starting stock could not be added.</div> : null}
      {totals ? (
        <div className="row g-2 mb-3" data-testid="product-stats">
          {[
            { key: "", label: "Total Products", value: totals[0], icon: "box-seam", tone: "primary" },
            ...Object.entries(FILTERS).map(([key, item], index) => ({ key, label: item.label, value: totals[index + 1], icon: key === "out-of-stock" ? "exclamation-triangle" : key === "unlimited" ? "infinity" : "tag", tone: key === "out-of-stock" ? "danger" : key === "unlimited" ? "info" : "success" })),
          ].map((card) => (
            <div className="col-6 col-lg-3" key={card.label}>
              <Link href={card.key ? `/admin/products?filter=${card.key}` : "/admin/products"} className={`card text-decoration-none h-100 ${filterKey === card.key ? `border-${card.tone} border-2` : ""}`}>
                <div className="card-body d-flex align-items-center gap-3 py-2">
                  <i className={`bi bi-${card.icon} fs-3 text-${card.tone}`} aria-hidden="true" />
                  <div>
                    <div className="fs-5 fw-semibold text-body">{card.value}</div>
                    <div className="small text-body-secondary">{card.label}</div>
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>
      ) : null}
      <DataTable basePath={basePath} columns={columns} page={page} query={query} keep={keep} rowKey={(row) => String(row._id)} emptyText={trash ? "No Trash Product found" : "No Product found"} selectable={canTrash || canDelete} />
    </RecordList>
  );
}
