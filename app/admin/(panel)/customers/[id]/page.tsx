import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { readAgent } from "@/lib/analytics/ua";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { getRegisterFields } from "@/lib/store/register-form";
import { extraText } from "@/lib/store/register-form-def";
import { Cart } from "@/models/Cart";
import { Customer } from "@/models/Customer";
import { LoginLog } from "@/models/LoginLog";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { WalletEntry } from "@/models/WalletEntry";
import { Wishlist } from "@/models/Wishlist";
import { WalletMove } from "../../wallet/wallet-move";
import { walletColumns, type WalletRow } from "../../wallet/wallet-table";
import { CUSTOMER_MENU } from "../menu";
import { CustomerTools } from "./customer-tools";
import { AddressEditor, CartLineControls, ClearViewedPages, SetDefaultAddress, WishlistControls } from "./customer-editors";
import { applyCoupons } from "@/lib/store/coupons";
import { shippingFor, type CartLine } from "@/lib/store/cart";
import { effectivePrice } from "@/lib/store/stock";
import { ActivityLog } from "@/models/ActivityLog";
import { Form } from "@/models/Form";
import { FormSubmission } from "@/models/FormSubmission";
import { PageView } from "@/models/PageView";
import { SupportTicket } from "@/models/SupportTicket";

export const metadata: Metadata = { title: "Customer" };
export const dynamic = "force-dynamic";

const TABS = [
  { key: "orders", label: "Orders", icon: "bag-check" },
  { key: "addresses", label: "Address Book", icon: "geo-alt" },
  { key: "cart", label: "Cart", icon: "cart" },
  { key: "wishlist", label: "Wishlist", icon: "heart" },
  { key: "wallet", label: "Wallet", icon: "wallet2" },
  { key: "logins", label: "Login History", icon: "clock-history" },
  { key: "tickets", label: "Support Tickets", icon: "life-preserver" },
  { key: "forms", label: "Forms", icon: "ui-checks" },
  { key: "viewed", label: "Viewed Pages", icon: "eye" },
  { key: "activity", label: "Activity Log", icon: "list-check" },
];

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const admin = await requirePermission("Customer", "view");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const customer = await Customer.findOne({ _id: id }).lean();
  if (!customer) notFound();
  const query = await searchParams;
  const tab = TABS.some((item) => item.key === query.tab) ? query.tab! : "orders";
  const site = await getSite();
  const symbol = site?.currency?.symbol ?? "";
  const [orders, totals] = await Promise.all([
    Order.find({ customer: id, deleted_at: null }).sort({ created_at: -1 }).limit(100).select("number total status payment_status created_at").lean(),
    Order.aggregate<{ spent: number; count: number }>([{ $match: { customer: customer._id, deleted_at: null, status: { $ne: "cancelled" } } }, { $group: { _id: null, count: { $sum: 1 }, spent: { $sum: { $cond: [{ $in: ["$payment_status", ["paid", "partially_paid"]] }, "$total", 0] } } } }]),
  ]);
  const canUpdate = can(admin.access, "Customer", "update");
  // Answers to Settings → Customer Register Form; keys no longer in the form are still shown.
  const extra = (customer.extra && typeof customer.extra === "object" ? customer.extra : {}) as Record<string, unknown>;
  const registerFields = await getRegisterFields();
  const extraRows = [
    ...registerFields.map((field) => ({ key: field.key, label: field.label, value: extraText(field, extra[field.key]) })),
    ...Object.keys(extra)
      .filter((key) => !registerFields.some((field) => field.key === key))
      .map((key) => ({ key, label: key, value: extraText(undefined, extra[key]) })),
  ].filter((row) => row.value || registerFields.some((field) => field.key === row.key));
  const money = (value: number) => `${symbol}${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

  let body: React.ReactNode = null;
  if (tab === "orders")
    body = orders.length ? (
      <table className="table align-middle mb-0">
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Total</th>
            <th>Payment</th>
            <th>Status</th>
            <th>Date</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.number}>
              <td>{can(admin.access, "Order", "view") ? <Link href={`/admin/orders/${order._id}`}>#{order.number}</Link> : `#${order.number}`}</td>
              <td>{money(order.total)}</td>
              <td className="text-capitalize">{order.payment_status.replace("_", " ")}</td>
              <td className="text-capitalize">{order.status}</td>
              <td className="small">{formatDateTime(order.created_at, site?.timezone)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ) : (
      <p className="text-body-secondary p-3 mb-0">No orders yet.</p>
    );
  if (tab === "addresses")
    body = customer.addresses.length ? (
      <div className="row g-3 p-3">
        {canUpdate ? (
          <div className="col-12">
            <AddressEditor customerId={id} label="Add Address" />
          </div>
        ) : null}
        {customer.addresses.map((row) => (
          <div key={String(row._id)} className="col-md-6">
            <div className="border rounded p-2 small h-100" data-testid="admin-address">
              <div className="fw-semibold">
                {row.name} {row.is_default ? <span className="badge bg-primary">Default</span> : null} <span className="badge bg-light text-dark text-capitalize">{row.type}</span>
              </div>
              {row.line1}
              {row.landmark ? `, ${row.landmark}` : ""}
              <br />
              {[row.city, row.state, row.pincode].filter(Boolean).join(", ")}, {row.country}
              <br />
              {row.phone}
              {canUpdate ? (
                <div className="d-flex flex-wrap gap-3 align-items-center mt-1">
                  <AddressEditor customerId={id} label="Edit" initial={{ id: String(row._id), name: row.name, phone: row.phone ?? "", line1: row.line1, landmark: row.landmark ?? "", city: row.city, pincode: row.pincode, country_id: row.country_id ?? "", state_id: row.state_id ?? "", type: row.type ?? "both", is_default: row.is_default === true }} />
                  {!row.is_default ? <SetDefaultAddress customerId={id} addressId={String(row._id)} /> : null}
                  <CustomerTools customerId={id} addressId={String(row._id)} />
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    ) : (
      <div className="p-3">
        <p className="text-body-secondary">No saved addresses.</p>
        {canUpdate ? <AddressEditor customerId={id} label="Add Address" /> : null}
      </div>
    );
  if (tab === "cart" || tab === "wishlist") {
    const cart = tab === "cart" ? await Cart.findOne({ customer: id }).lean() : null;
    const wishlist = tab === "wishlist" ? await Wishlist.findOne({ customer: id }).lean() : null;
    const productIds = [...(cart?.items ?? []).map((item) => item.product), ...(wishlist?.items ?? []).map((item) => item.product)];
    const [products, variants] = await Promise.all([
      Product.find({ _id: { $in: productIds } }).select("name slug status deleted_at taxable tax_rate is_digital requires_shipping").lean(),
      ProductVariant.find({ $or: [{ _id: { $in: (cart?.items ?? []).map((item) => item.variant) } }, { product: { $in: (wishlist?.items ?? []).map((item) => item.product) } }] }).select("product name sku price sale_price track_stock stock").lean(),
    ]);
    const productOf = (value: unknown) => products.find((row) => String(row._id) === String(value));
    const name = (value: unknown) => productOf(value)?.name ?? "Deleted product";
    if (tab === "cart") {
      const lines = (cart?.items ?? []).map((item) => {
        const variant = variants.find((row) => String(row._id) === String(item.variant));
        const product = productOf(item.product);
        const unitPrice = variant ? effectivePrice(variant) : 0;
        return {
          product: String(item.product),
          variant: String(item.variant),
          slug: product?.slug ?? "",
          name: product?.name ?? "Deleted product",
          variantName: variant?.name ?? "",
          sku: variant?.sku ?? "",
          image: null,
          quantity: item.quantity,
          unitPrice,
          mrp: variant?.price ?? 0,
          total: Math.round(unitPrice * item.quantity * 100) / 100,
          taxable: product?.taxable !== false,
          taxRate: product?.tax_rate ?? null,
          digital: product?.is_digital === true,
          requiresShipping: product ? product.requires_shipping !== false && !product.is_digital : false,
          stock: variant?.track_stock ? (variant.stock ?? 0) : null,
        } satisfies CartLine;
      });
      const subtotal = Math.round(lines.reduce((sum, line) => sum + line.total, 0) * 100) / 100;
      const coupons = lines.length ? await applyCoupons(cart?.coupon ?? "", lines, id) : null;
      const discount = coupons?.discount ?? 0;
      const shipping = lines.length && !coupons?.freeShipping ? await shippingFor(subtotal - discount, lines.some((line) => line.requiresShipping)) : 0;
      body = lines.length ? (
        <>
          <table className="table align-middle mb-0" data-testid="customer-cart">
            <thead>
              <tr>
                <th>Product</th>
                <th>Price</th>
                <th>Quantity</th>
                <th className="text-end">Total</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.variant}>
                  <td>
                    {line.name} {line.variantName ? <span className="text-body-secondary small">{line.variantName}</span> : null}
                    {line.stock !== null ? <div className={`small ${line.stock < line.quantity ? "text-danger" : "text-body-secondary"}`}>{line.stock} in stock</div> : null}
                  </td>
                  <td>{money(line.unitPrice)}</td>
                  <td>{canUpdate ? <CartLineControls customerId={id} variantId={line.variant} quantity={line.quantity} /> : line.quantity}</td>
                  <td className="text-end">{money(line.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="row small m-3 ms-auto" style={{ maxWidth: 360 }} data-testid="customer-cart-totals">
            <dt className="col-7 fw-normal">Subtotal</dt>
            <dd className="col-5 text-end mb-1">{money(subtotal)}</dd>
            <dt className="col-7 fw-normal">Discount {coupons && (coupons.typed || coupons.automatic.length) ? `(${[...(coupons.typed ? [coupons.typed.code] : []), ...coupons.automatic.map((item) => item.code)].join(", ")})` : ""}</dt>
            <dd className="col-5 text-end mb-1">−{money(discount)}</dd>
            <dt className="col-7 fw-normal">Shipping</dt>
            <dd className="col-5 text-end mb-1">{shipping ? money(shipping) : "Free"}</dd>
            <dt className="col-7">Grand Total</dt>
            <dd className="col-5 text-end fw-semibold mb-0">{money(Math.max(0, subtotal - discount) + shipping)}</dd>
            <dd className="col-12 text-body-secondary mt-1 mb-0">Tax is added at checkout from the delivery address.{coupons?.message && cart?.coupon ? ` Coupon ${cart.coupon}: ${coupons.message}` : ""}</dd>
          </dl>
        </>
      ) : (
        <p className="text-body-secondary p-3 mb-0">The cart is empty.</p>
      );
    } else
      body = wishlist?.items.length ? (
        <ul className="list-group list-group-flush" data-testid="customer-wishlist">
          {wishlist.items.map((item) => {
            const product = productOf(item.product);
            const own = variants.filter((row) => String(row.product) === String(item.product));
            const onSale = !!product && product.status === "published" && !product.deleted_at;
            const inStock = own.some((row) => !row.track_stock || (row.stock ?? 0) > 0);
            return (
              <li key={String(item.product)} className="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2">
                <span>
                  {name(item.product)}{" "}
                  {!onSale ? <span className="badge bg-secondary">Not on sale</span> : inStock ? <span className="badge bg-success-subtle text-success">In Stock</span> : <span className="badge bg-danger-subtle text-danger">Out of Stock</span>}
                  <span className="small text-body-secondary"> · {formatDateTime(item.added_at, site?.timezone)}</span>
                </span>
                {canUpdate ? <WishlistControls customerId={id} productId={String(item.product)} canBuy={onSale && inStock} /> : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-body-secondary p-3 mb-0">Nothing saved.</p>
      );
  }
  if (tab === "tickets") {
    const tickets = customer.email ? await SupportTicket.find({ email: customer.email, deleted_at: null }).sort({ created_at: -1 }).limit(100).lean() : [];
    body = tickets.length ? (
      <table className="table small mb-0" data-testid="customer-tickets">
        <thead>
          <tr>
            <th>Subject</th>
            <th>Status</th>
            <th>Created</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr key={String(ticket._id)}>
              <td>{can(admin.access, "SupportTicket", "view") ? <Link href={`/admin/support-tickets/${ticket._id}/edit`}>{ticket.subject || ticket.name}</Link> : ticket.subject || ticket.name}</td>
              <td className="text-capitalize">{String(ticket.status).replace(/_/g, " ")}</td>
              <td>{formatDateTime(ticket.created_at, site?.timezone)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ) : (
      <p className="text-body-secondary p-3 mb-0">No support tickets from {customer.email || "this customer"}.</p>
    );
  }
  if (tab === "forms") {
    const submissions = customer.email ? await FormSubmission.find({ email: customer.email }).sort({ created_at: -1 }).limit(100).lean() : [];
    const forms = new Map((await Form.find({ _id: { $in: submissions.map((row) => row.form) } }).select("name").lean()).map((row) => [String(row._id), row.name]));
    body = submissions.length ? (
      <table className="table small mb-0" data-testid="customer-forms">
        <thead>
          <tr>
            <th>Form</th>
            <th>Sent</th>
          </tr>
        </thead>
        <tbody>
          {submissions.map((row) => (
            <tr key={String(row._id)}>
              <td>{can(admin.access, "FormSubmission", "view") ? <Link href={`/admin/forms/${row.form}/submissions/${row._id}`}>{forms.get(String(row.form)) ?? "Form"}</Link> : (forms.get(String(row.form)) ?? "Form")}</td>
              <td>{formatDateTime(row.created_at, site?.timezone)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ) : (
      <p className="text-body-secondary p-3 mb-0">No form submissions from {customer.email || "this customer"}.</p>
    );
  }
  if (tab === "viewed") {
    const views = await PageView.find({ customer: id }).sort({ created_at: -1 }).limit(200).select("path title created_at duration").lean();
    body = (
      <>
        {views.length && canUpdate ? (
          <div className="p-2 text-end">
            <ClearViewedPages customerId={id} />
          </div>
        ) : null}
        {views.length ? (
          <table className="table small mb-0" data-testid="customer-viewed">
            <thead>
              <tr>
                <th>Page</th>
                <th>Time on page</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {views.map((row) => (
                <tr key={String(row._id)}>
                  <td>
                    <div>{row.title || row.path}</div>
                    <code className="text-body-secondary">{row.path}</code>
                  </td>
                  <td>{row.duration ? `${row.duration} s` : "—"}</td>
                  <td>{formatDateTime(row.created_at, site?.timezone)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-body-secondary p-3 mb-0">No pages viewed while signed in.</p>
        )}
      </>
    );
  }
  if (tab === "activity") {
    const rows = await ActivityLog.find({ module: "Customer", target_id: id }).sort({ created_at: -1 }).limit(100).lean();
    body = rows.length ? (
      <ul className="list-group list-group-flush" data-testid="customer-activity">
        {rows.map((row) => (
          <li key={String(row._id)} className="list-group-item small d-flex justify-content-between gap-3">
            <span>
              {row.snapshot && can(admin.access, "ActivityLog", "view") ? <Link href={`/admin/activity/${row._id}`}>{row.summary || row.action}</Link> : row.summary || row.action}
              <span className="text-body-secondary"> · {row.actor_name}</span>
            </span>
            <span className="text-nowrap text-body-secondary">{formatDateTime(row.created_at, site?.timezone)}</span>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-body-secondary p-3 mb-0">No activity yet.</p>
    );
  }
  if (tab === "wallet") {
    const lines = await WalletEntry.find({ customer: id }).sort({ created_at: -1, _id: -1 }).limit(200).lean();
    const columns = walletColumns({ symbol, timezone: site?.timezone });
    body = (
      <>
        {can(admin.access, "Wallet", "create") && !customer.deleted_at ? (
          <div className="p-2 border-bottom text-end">
            <WalletMove symbol={symbol} customer={{ id, name: customer.name, balance: Math.round((customer.wallet_balance ?? 0) * 100) / 100 }} label="Credit / Debit Wallet" />
          </div>
        ) : null}
        {lines.length ? (
          <table className="table align-middle mb-0" data-testid="wallet-lines">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column.key}>{column.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={String(line._id)}>
                  {columns.map((column) => (
                    <td key={column.key}>{column.render(line as unknown as WalletRow)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-body-secondary p-3 mb-0">No wallet transactions yet.</p>
        )}
      </>
    );
  }

  if (tab === "logins") {
    const logs = await LoginLog.find({ customer: id }).sort({ created_at: -1 }).limit(100).lean();
    body = logs.length ? (
      <table className="table small mb-0">
        <thead>
          <tr>
            <th>When</th>
            <th>Result</th>
            <th>IP</th>
            <th>Device</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => {
            const agent = readAgent(log.user_agent ?? "");
            return (
              <tr key={String(log._id)} data-testid="customer-login">
                <td>{formatDateTime(log.created_at, site?.timezone)}</td>
                <td>{log.success ? <span className="badge bg-success">Login Success</span> : <span className="badge bg-danger">Login Failure</span>}</td>
                <td>{log.ip}</td>
                <td>
                  {agent.browser} · {agent.os} · {agent.device}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    ) : (
      <p className="text-body-secondary p-3 mb-0">No sign-ins yet.</p>
    );
  }

  return (
    <>
      <ModuleBar
        label={customer.name}
        items={CUSTOMER_MENU}
        extra={
          canUpdate && !customer.deleted_at ? (
            <div className="d-flex gap-2">
              <CustomerTools customerId={id} signOut />
              <Link href={`/admin/customers/${id}/edit`} className="btn btn-outline-primary">
                <i className="bi bi-pencil me-1" aria-hidden="true" />
                Edit
              </Link>
            </div>
          ) : null
        }
      />
      <Flash params={query} messages={{ created: "Customer created successfully!", updated: "Customer updated successfully!" }} />
      <div className="row g-3 mb-3">
        {[
          { label: "Total Orders", value: String(totals[0]?.count ?? 0) },
          { label: "Total Spent", value: money(totals[0]?.spent ?? 0) },
          { label: "Wallet Balance", value: money(customer.wallet_balance ?? 0) },
          { label: "Status", value: customer.status === "blocked" ? "Blacklist" : customer.status },
        ].map((card) => (
          <div key={card.label} className="col-6 col-lg-3">
            <div className="card h-100">
              <div className="card-body">
                <div className="small text-body-secondary">{card.label}</div>
                <div className="fs-5 fw-semibold text-capitalize" data-testid={`card-${card.label}`}>
                  {card.value}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="row g-3">
        <div className="col-lg-4">
          <div className="card">
            <div className="card-header card-header-dark">Overview</div>
            <div className="card-body small u-stack">
              <div>
                <strong>Email:</strong> {customer.email || "—"} {customer.email_verified_at ? <span className="badge bg-success-subtle text-success">Verified</span> : null}
              </div>
              <div>
                <strong>Mobile:</strong> {customer.phone || "—"}
              </div>
              <div>
                <strong>Gender:</strong> {customer.gender ? customer.gender.replace(/_/g, " ") : "—"}
              </div>
              <div>
                <strong>Date of Birth:</strong> {customer.date_of_birth || "—"}
              </div>
              <div>
                <strong>Member Since:</strong> {formatDateTime(customer.created_at, site?.timezone)}
              </div>
              <div>
                <strong>Last sign-in:</strong> {customer.last_login_at ? formatDateTime(customer.last_login_at, site?.timezone) : "—"}
              </div>
              <div>
                <strong>Offers and news:</strong> {customer.marketing_opt_in ? "Yes" : "No"}
              </div>
            </div>
          </div>
          {extraRows.length ? (
            <div className="card mt-3">
              <div className="card-header card-header-dark">Sign-up Answers</div>
              <div className="card-body small u-stack">
                {extraRows.map((row) => (
                  <div key={row.key}>
                    <strong>{row.label}:</strong> <span className="text-break">{row.value || "—"}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        <div className="col-lg-8">
          <div className="card">
            <div className="card-header bg-white p-0">
              <ul className="nav nav-tabs card-header-tabs m-0 px-2 pt-2">
                {TABS.map((item) => (
                  <li key={item.key} className="nav-item">
                    <Link href={`/admin/customers/${id}?tab=${item.key}`} className={`nav-link ${tab === item.key ? "active" : ""}`}>
                      <i className={`bi bi-${item.icon} me-1`} aria-hidden="true" />
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="table-responsive">{body}</div>
          </div>
        </div>
      </div>
    </>
  );
}
