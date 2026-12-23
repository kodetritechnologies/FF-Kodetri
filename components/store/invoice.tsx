import { formatDateTime } from "@/lib/format";
import type { OrderDoc } from "@/models/Order";

type Address = OrderDoc["billing"];

/** A printable invoice (the browser's Print / Save as PDF makes the PDF). */
export function Invoice({ order, store, timeZone }: { order: OrderDoc & { created_at: Date }; store: { name: string; url: string; logo: string; address: string }; timeZone: string }) {
  const symbol = order.currency?.symbol ?? "";
  const money = (value: number) => `${symbol}${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const block = (title: string, row: Address) => (
    <div>
      <div className="invoice-label">{title}</div>
      <strong>{row?.name}</strong>
      <br />
      {row?.line1}
      {row?.landmark ? `, ${row.landmark}` : ""}
      <br />
      {[row?.city, row?.state, row?.pincode].filter(Boolean).join(", ")}, {row?.country}
      <br />
      {row?.phone}
      {row?.email ? <> · {row.email}</> : null}
    </div>
  );
  return (
    <div className="invoice">
      <style>{`
        body { background: #f3f4f6; }
        .invoice { max-width: 820px; margin: 24px auto; background: #fff; padding: 40px; font: 14px/1.5 system-ui, sans-serif; color: #111; border-radius: 8px; }
        .invoice table { width: 100%; border-collapse: collapse; margin-top: 24px; }
        .invoice th, .invoice td { padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: left; }
        .invoice td.num, .invoice th.num { text-align: right; }
        .invoice-label { font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; margin-bottom: 4px; }
        .invoice-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; }
        .invoice-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 32px; }
        .invoice-print { position: fixed; top: 16px; right: 16px; padding: 8px 16px; border: 0; border-radius: 6px; background: #1c4179; color: #fff; cursor: pointer; }
        @media print { body { background: #fff; } body * { visibility: hidden; } .invoice, .invoice * { visibility: visible; } .invoice { position: absolute; left: 0; top: 0; width: 100%; margin: 0; padding: 0; border-radius: 0; } .invoice-print { display: none; } }
      `}</style>
      <button type="button" className="invoice-print" data-print>
        Print / Save as PDF
      </button>
      <script dangerouslySetInnerHTML={{ __html: "document.querySelector('[data-print]').addEventListener('click',function(){window.print()})" }} />
      <div className="invoice-head">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element -- the store's own logo */}
          {store.logo ? <img src={store.logo} alt={store.name} style={{ maxHeight: 56, maxWidth: 220 }} /> : <strong style={{ fontSize: 22 }}>{store.name}</strong>}
          <div style={{ color: "#6b7280", marginTop: 8 }}>{store.url}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: ".05em" }}>INVOICE</div>
          <div>#{order.number}</div>
          <div>{formatDateTime(order.created_at, timeZone)}</div>
        </div>
      </div>
      <div className="invoice-grid">
        <div>
          <div className="invoice-label">Bill From</div>
          <strong>{store.name}</strong>
          <br />
          {store.address}
        </div>
        {block("Bill To", order.billing)}
        {block("Ship To", order.shipping_address)}
      </div>
      <table>
        <thead>
          <tr>
            <th>Description</th>
            <th className="num">Qty</th>
            <th className="num">Rate</th>
            <th className="num">Tax</th>
            <th className="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item, index) => (
            <tr key={index}>
              <td>
                {item.name}
                {item.variant_name ? ` (${item.variant_name})` : ""}
                {item.sku ? <div style={{ color: "#6b7280", fontSize: 12 }}>SKU {item.sku}</div> : null}
              </td>
              <td className="num">{item.quantity}</td>
              <td className="num">{money(item.unit_price)}</td>
              <td className="num">{item.tax_rate ? `${item.tax_rate}%` : "—"}</td>
              <td className="num">{money(item.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {[["Subtotal", money(order.subtotal)], ...(order.discount ? [[`Discount${order.coupon ? ` (${order.coupon})` : ""}`, `−${money(order.discount)}`]] : []), ["Shipping Charges", money(order.shipping)], ["Tax", money(order.tax)], ...(order.donation ? [["Donation", money(order.donation)]] : []), ["Total", money(order.total)], ...(order.due > 0 ? [["Amount Due", money(order.due)]] : [])].map(([label, value]) => (
            <tr key={label}>
              <td colSpan={4} className="num" style={{ fontWeight: label === "Total" ? 700 : 400 }}>
                {label}
              </td>
              <td className="num" style={{ fontWeight: label === "Total" ? 700 : 400 }}>
                {value}
              </td>
            </tr>
          ))}
        </tfoot>
      </table>
      <div style={{ marginTop: 24, color: "#6b7280" }}>Payment method: {order.payment_method === "cod" ? "Cash on Delivery" : order.payment_method}. Thank you for your order.</div>
    </div>
  );
}

/** Store details for the invoice header. */
export async function invoiceStore() {
  const [{ getSite, getSiteUrl }, { getWebsiteSettings }] = await Promise.all([import("@/lib/site"), import("@/lib/website-settings")]);
  const [site, settings, base] = await Promise.all([getSite(), getWebsiteSettings(), getSiteUrl()]);
  const logos = settings.store_logo as Record<string, string | undefined>;
  const logo = logos.primary_logo || logos.header_logo_light || "";
  return { store: { name: site?.name ?? "Store", url: base, logo: logo && logo.startsWith("/") ? `${base}${logo}` : logo, address: "" }, timeZone: site?.timezone ?? "UTC" };
}
