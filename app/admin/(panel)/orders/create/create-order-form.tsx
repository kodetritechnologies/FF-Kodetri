"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { regionsAction } from "@/app/(site)/store-actions";
import { toast } from "@/lib/confirm";
import { createOrderAction, quickCustomerAction, quickProductAction, searchCustomersAction, searchVariantsAction, updateOrderAction } from "./actions";

type Customer = Awaited<ReturnType<typeof searchCustomersAction>>[number];
type Variant = Awaited<ReturnType<typeof searchVariantsAction>>[number];
export interface Line {
  key: number;
  variant?: string;
  name: string;
  sku: string;
  price: string;
  quantity: string;
  taxRate: string;
  stock: number | null;
}
const BLANK_ADDRESS = { name: "", company: "", phone: "", line1: "", landmark: "", city: "", pincode: "", country_id: "", state_id: "" };
export type OrderAddress = typeof BLANK_ADDRESS;
export type OrderCustomer = Customer;

/** What Edit Order starts from. */
export interface OrderStart {
  orderId: string;
  number: string;
  customer: Customer;
  address: OrderAddress;
  billing: OrderAddress | null;
  lines: Line[];
  shipping: string;
  discount: string;
  method: string;
  warehouse: string;
  notes: string;
}

function Regions({ id, label, parent, value, onChange }: { id: string; label: string; parent: string | null | undefined; value: string; onChange: (value: string) => void }) {
  const [options, setOptions] = useState<Array<{ id: string; name: string }>>([]);
  useEffect(() => {
    let live = true;
    if (parent === undefined) return;
    void regionsAction(parent).then((rows) => live && setOptions(rows));
    return () => {
      live = false;
    };
  }, [parent]);
  return (
    <div>
      <label htmlFor={id} className="form-label small">
        {label}
      </label>
      <select id={id} className="form-select form-select-sm" value={value} disabled={parent === undefined} onChange={(event) => onChange(event.target.value)}>
        <option value="">Select</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The address boxes of one address (delivery or billing). */
function AddressFields({ prefix, value, onChange }: { prefix: string; value: OrderAddress; onChange: (value: OrderAddress) => void }) {
  const box = (name: keyof OrderAddress, label: string) => (
    <div>
      <label htmlFor={`${prefix}-${name}`} className="form-label small">
        {label}
      </label>
      <input id={`${prefix}-${name}`} className="form-control form-control-sm" value={value[name]} onChange={(event) => onChange({ ...value, [name]: event.target.value })} />
    </div>
  );
  return (
    <>
      <div className="col-md-6">{box("name", "Name")}</div>
      <div className="col-md-6">{box("company", "Company (optional)")}</div>
      <div className="col-md-6">{box("phone", "Phone")}</div>
      <div className="col-md-6">{box("city", "City")}</div>
      <div className="col-12">{box("line1", "Address")}</div>
      <div className="col-md-6">{box("landmark", "Landmark")}</div>
      <div className="col-md-6">{box("pincode", "Postal")}</div>
      <div className="col-md-6">
        <Regions id={`${prefix}-country`} label="Country" parent={null} value={value.country_id} onChange={(country) => onChange({ ...value, country_id: country, state_id: "" })} />
      </div>
      <div className="col-md-6">
        <Regions id={`${prefix}-state`} label="State" parent={value.country_id || undefined} value={value.state_id} onChange={(state) => onChange({ ...value, state_id: state })} />
      </div>
    </>
  );
}

export function CreateOrderForm({ symbol, warehouses, start }: { symbol: string; warehouses: Array<{ id: string; name: string; isDefault: boolean }>; start?: OrderStart }) {
  const router = useRouter();
  const editing = Boolean(start);
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(start?.customer ?? null);
  const [creating, setCreating] = useState(false);
  const [quick, setQuick] = useState({ name: "", email: "", phone: "", company: "" });
  const [address, setAddress] = useState<OrderAddress>(start?.address ?? BLANK_ADDRESS);
  const [sameBilling, setSameBilling] = useState(!start?.billing);
  const [billing, setBilling] = useState<OrderAddress>(start?.billing ?? BLANK_ADDRESS);
  const [productQuery, setProductQuery] = useState("");
  const [variants, setVariants] = useState<Variant[]>([]);
  const [lines, setLines] = useState<Line[]>(start?.lines ?? []);
  const [nextKey, setNextKey] = useState((start?.lines.length ?? 0) + 1);
  const [newProduct, setNewProduct] = useState<{ name: string; price: string; salePrice: string; sku: string; taxable: boolean; requiresShipping: boolean; publish: boolean } | null>(null);
  const [shipping, setShipping] = useState(start?.shipping ?? "0");
  const [discount, setDiscount] = useState(start?.discount ?? "0");
  const [method, setMethod] = useState(start?.method ?? "cod");
  const [markPaid, setMarkPaid] = useState(false);
  const [warehouse, setWarehouse] = useState(start?.warehouse ?? "");
  const [notify, setNotify] = useState(false);
  const [notes, setNotes] = useState(start?.notes ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (customer) return;
    const timer = setTimeout(() => void searchCustomersAction(query).then(setCustomers), 250);
    return () => clearTimeout(timer);
  }, [query, customer]);
  useEffect(() => {
    const timer = setTimeout(() => void searchVariantsAction(productQuery).then(setVariants), 250);
    return () => clearTimeout(timer);
  }, [productQuery]);

  const pick = (row: Customer) => {
    setCustomer(row);
    const saved = row.addresses.find((item) => item.is_default) ?? row.addresses[0];
    setAddress(saved ? { name: saved.name, company: row.company, phone: saved.phone, line1: saved.line1, landmark: saved.landmark, city: saved.city, pincode: saved.pincode, country_id: saved.country_id, state_id: saved.state_id } : { ...BLANK_ADDRESS, name: row.name, company: row.company, phone: row.phone });
  };
  const add = (line: Omit<Line, "key">) => {
    setLines((list) => [...list, { ...line, key: nextKey }]);
    setNextKey((value) => value + 1);
  };
  const patch = (key: number, change: Partial<Line>) => setLines((list) => list.map((line) => (line.key === key ? { ...line, ...change } : line)));
  const subtotal = lines.reduce((sum, line) => sum + (Number(line.price) || 0) * (Number(line.quantity) || 0), 0);
  const estimate = Math.max(0, subtotal - (Number(discount) || 0)) + (Number(shipping) || 0);

  return (
    <div className="row g-3">
      <div className="col-lg-8 u-stack">
        <div className="card">
          <div className="card-header card-header-dark">Customer</div>
          <div className="card-body u-stack">
            {customer ? (
              <div className="d-flex justify-content-between align-items-center" data-testid="chosen-customer">
                <div>
                  <strong>{customer.name}</strong> <span className="small text-body-secondary">{customer.email || customer.phone}</span>
                </div>
                {!editing ? (
                  <button type="button" className="btn btn-sm btn-link" onClick={() => setCustomer(null)}>
                    Change
                  </button>
                ) : null}
              </div>
            ) : creating ? (
              <div className="row g-2">
                <div className="col-md-4">
                  <input className="form-control form-control-sm" placeholder="Customer Full Name" aria-label="Customer Full Name" value={quick.name} onChange={(event) => setQuick({ ...quick, name: event.target.value })} />
                </div>
                <div className="col-md-4">
                  <input className="form-control form-control-sm" placeholder="Customer Email" aria-label="Customer Email" value={quick.email} onChange={(event) => setQuick({ ...quick, email: event.target.value })} />
                </div>
                <div className="col-md-4">
                  <input className="form-control form-control-sm" placeholder="Customer Phone (+91…)" aria-label="Customer Phone" value={quick.phone} onChange={(event) => setQuick({ ...quick, phone: event.target.value })} />
                </div>
                <div className="col-md-4">
                  <input className="form-control form-control-sm" placeholder="Company Name (optional)" aria-label="Company Name" value={quick.company} onChange={(event) => setQuick({ ...quick, company: event.target.value })} />
                </div>
                <div className="col-12 d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={async () => {
                      const result = await quickCustomerAction(quick);
                      if (!result.ok) return toast("error", result.message);
                      pick({ id: result.id, name: result.name, company: result.company, email: result.email, phone: result.phone, addresses: [] });
                      setCreating(false);
                    }}
                  >
                    Add Customer
                  </button>
                  <button type="button" className="btn btn-sm btn-light border" onClick={() => setCreating(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="d-flex gap-2">
                  <input className="form-control" placeholder="Search customer by name, email or phone" aria-label="Search customer" value={query} onChange={(event) => setQuery(event.target.value)} />
                  <button type="button" className="btn btn-outline-primary text-nowrap" onClick={() => setCreating(true)}>
                    New Customer
                  </button>
                </div>
                <div className="list-group" style={{ maxHeight: 200, overflowY: "auto" }}>
                  {customers.map((row) => (
                    <button key={row.id} type="button" className="list-group-item list-group-item-action small" onClick={() => pick(row)} data-testid="customer-option">
                      <strong>{row.name}</strong> · {row.email || row.phone}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-header card-header-dark">Items</div>
          <div className="card-body u-stack">
            <input className="form-control" placeholder="Search or select a product..." aria-label="Search products" value={productQuery} onChange={(event) => setProductQuery(event.target.value)} />
            <div className="list-group" style={{ maxHeight: 180, overflowY: "auto" }}>
              {variants.map((variant) => (
                <button key={variant.id} type="button" className="list-group-item list-group-item-action small d-flex justify-content-between" data-testid="variant-option" onClick={() => add({ variant: variant.id, name: variant.label, sku: variant.sku, price: String(variant.price), quantity: "1", taxRate: "", stock: variant.stock })}>
                  <span>
                    {variant.label} {variant.sku ? <code>{variant.sku}</code> : null}
                  </span>
                  <span>
                    {symbol}
                    {variant.price} · {variant.stock === null ? "unlimited" : `${variant.stock} in stock`}
                  </span>
                </button>
              ))}
            </div>
            <div className="d-flex gap-2">
              <button type="button" className="btn btn-sm btn-light border" onClick={() => add({ name: "", sku: "", price: "", quantity: "1", taxRate: "", stock: null })}>
                Add custom item
              </button>
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setNewProduct({ name: "", price: "", salePrice: "", sku: "", taxable: true, requiresShipping: true, publish: true })}>
                <i className="bi bi-plus-lg me-1" aria-hidden="true" />
                Add New Product
              </button>
            </div>
            {newProduct ? (
              <div className="border rounded p-2 row g-2" data-testid="new-product">
                <div className="col-md-6">
                  <input className="form-control form-control-sm" placeholder="Product name" aria-label="New product name" value={newProduct.name} onChange={(event) => setNewProduct({ ...newProduct, name: event.target.value })} />
                </div>
                <div className="col-md-2">
                  <input type="number" min={0} step="0.01" className="form-control form-control-sm" placeholder="Price (MRP)" aria-label="New product price" value={newProduct.price} onChange={(event) => setNewProduct({ ...newProduct, price: event.target.value })} />
                </div>
                <div className="col-md-2">
                  <input type="number" min={0} step="0.01" className="form-control form-control-sm" placeholder="Sale price" aria-label="New product sale price" value={newProduct.salePrice} onChange={(event) => setNewProduct({ ...newProduct, salePrice: event.target.value })} />
                </div>
                <div className="col-md-2">
                  <input className="form-control form-control-sm" placeholder="SKU" aria-label="New product SKU" value={newProduct.sku} onChange={(event) => setNewProduct({ ...newProduct, sku: event.target.value })} />
                </div>
                <div className="col-12 d-flex flex-wrap gap-3 small">
                  {(
                    [
                      ["taxable", "Taxable"],
                      ["requiresShipping", "Needs shipping"],
                      ["publish", "Publish in the store"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="form-check-label">
                      <input type="checkbox" className="form-check-input me-1" checked={newProduct[key]} onChange={(event) => setNewProduct({ ...newProduct, [key]: event.target.checked })} />
                      {label}
                    </label>
                  ))}
                </div>
                <div className="col-12 d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={async () => {
                      const result = await quickProductAction(newProduct);
                      if (!result.ok) return toast("error", result.message);
                      add({ variant: result.variant.id, name: result.variant.label, sku: result.variant.sku, price: String(result.variant.price), quantity: "1", taxRate: "", stock: result.variant.stock });
                      setNewProduct(null);
                      toast("success", "Product created and added.");
                    }}
                  >
                    Create &amp; Add
                  </button>
                  <button type="button" className="btn btn-sm btn-light border" onClick={() => setNewProduct(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}
            <table className="table table-sm align-middle mb-0">
              <thead>
                <tr>
                  <th>Item</th>
                  <th style={{ width: 110 }}>Rate</th>
                  <th style={{ width: 90 }}>Qty</th>
                  <th style={{ width: 90 }}>Tax %</th>
                  <th className="text-end">Amount</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.key} data-testid="order-line">
                    <td>
                      {line.variant ? (
                        <span className="small">
                          {line.name}
                          {line.stock !== null ? <div className="text-body-secondary">{line.stock} in stock</div> : null}
                        </span>
                      ) : (
                        <input className="form-control form-control-sm" placeholder="Item name" aria-label="Custom item name" value={line.name} onChange={(event) => patch(line.key, { name: event.target.value })} />
                      )}
                    </td>
                    <td>
                      <input type="number" min={0} step="0.01" className="form-control form-control-sm" aria-label="Rate" value={line.price} onChange={(event) => patch(line.key, { price: event.target.value })} />
                    </td>
                    <td>
                      <input type="number" min={1} className="form-control form-control-sm" aria-label="Quantity" value={line.quantity} onChange={(event) => patch(line.key, { quantity: event.target.value })} />
                    </td>
                    <td>{line.variant ? <span className="small text-body-secondary">auto</span> : <input type="number" min={0} max={100} className="form-control form-control-sm" aria-label="Tax %" value={line.taxRate} onChange={(event) => patch(line.key, { taxRate: event.target.value })} />}</td>
                    <td className="text-end small">
                      {symbol}
                      {((Number(line.price) || 0) * (Number(line.quantity) || 0)).toFixed(2)}
                    </td>
                    <td>
                      <button type="button" className="btn btn-sm btn-ghost-danger" aria-label="Remove line" onClick={() => setLines((list) => list.filter((item) => item.key !== line.key))}>
                        <i className="bi bi-x-lg" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <div className="card-header card-header-dark">Delivery Address</div>
          <div className="card-body row g-2">
            {customer?.addresses.length ? (
              <div className="col-12">
                <select
                  className="form-select form-select-sm"
                  aria-label="Saved address"
                  onChange={(event) => {
                    const saved = customer.addresses.find((item) => item.id === event.target.value);
                    if (saved) setAddress({ name: saved.name, company: address.company, phone: saved.phone, line1: saved.line1, landmark: saved.landmark, city: saved.city, pincode: saved.pincode, country_id: saved.country_id, state_id: saved.state_id });
                  }}
                >
                  {customer.addresses.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <AddressFields prefix="oa" value={address} onChange={setAddress} />
          </div>
        </div>
        <div className="card">
          <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
            <span>Billing Address</span>
            <div className="form-check form-switch mb-0">
              <input id="co-same-billing" className="form-check-input" type="checkbox" checked={sameBilling} onChange={(event) => setSameBilling(event.target.checked)} />
              <label htmlFor="co-same-billing" className="form-check-label small">
                Same as delivery
              </label>
            </div>
          </div>
          {!sameBilling ? (
            <div className="card-body row g-2" data-testid="billing-address">
              <div className="col-12">
                <button type="button" className="btn btn-sm btn-light border" onClick={() => setBilling({ ...address })}>
                  <i className="bi bi-files me-1" aria-hidden="true" />
                  Copy from delivery address
                </button>
              </div>
              <AddressFields prefix="ob" value={billing} onChange={setBilling} />
            </div>
          ) : null}
        </div>
      </div>
      <div className="col-lg-4">
        <div className="card store-summary">
          <div className="card-header card-header-dark">Totals &amp; Payment</div>
          <div className="card-body u-stack">
            <div className="d-flex justify-content-between small">
              <span>Sub Total</span>
              <span>
                {symbol}
                {subtotal.toFixed(2)}
              </span>
            </div>
            <div className="row g-2">
              <div className="col-6">
                <label htmlFor="co-discount" className="form-label small">
                  Discount ({symbol})
                </label>
                <input id="co-discount" type="number" min={0} step="0.01" className="form-control form-control-sm" value={discount} onChange={(event) => setDiscount(event.target.value)} />
              </div>
              <div className="col-6">
                <label htmlFor="co-shipping" className="form-label small">
                  Shipping Charges
                </label>
                <input id="co-shipping" type="number" min={0} step="0.01" className="form-control form-control-sm" value={shipping} onChange={(event) => setShipping(event.target.value)} />
              </div>
            </div>
            <div className="small text-body-secondary">
              Before tax: {symbol}
              {estimate.toFixed(2)}. Tax is added from the products and the address.
            </div>
            <div>
              <label htmlFor="co-method" className="form-label small">
                Payment Method
              </label>
              <select id="co-method" className="form-select form-select-sm" value={method} onChange={(event) => setMethod(event.target.value)}>
                <option value="cod">Cash on Delivery</option>
                <option value="cash">Cash</option>
                <option value="bank transfer">Bank transfer</option>
                <option value="upi">UPI</option>
                {start && !["cod", "cash", "bank transfer", "upi"].includes(start.method) ? <option value={start.method}>{start.method}</option> : null}
              </select>
            </div>
            <div>
              <label htmlFor="co-warehouse" className="form-label small">
                Ship from Warehouse
              </label>
              <select id="co-warehouse" className="form-select form-select-sm" value={warehouse} onChange={(event) => setWarehouse(event.target.value)}>
                <option value="">Automatic (default warehouse first)</option>
                {warehouses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.isDefault ? " (default)" : ""}
                  </option>
                ))}
                <option value="none">None (no stock deduction)</option>
              </select>
            </div>
            {(editing
              ? []
              : ([
                  ["co-paid", "Payment received (mark as paid)", markPaid, setMarkPaid],
                  ["co-notify", "Email the order to the customer", notify, setNotify],
                ] as const)
            ).map(([id, label, value, set]) => (
              <div className="form-check" key={id}>
                <input id={id} className="form-check-input" type="checkbox" checked={value} onChange={(event) => set(event.target.checked)} />
                <label htmlFor={id} className="form-check-label small">
                  {label}
                </label>
              </div>
            ))}
            <textarea className="form-control form-control-sm" rows={2} placeholder="Notes (will be displayed on the invoice)" aria-label="Order notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !customer || !lines.length}
              onClick={async () => {
                setBusy(true);
                const payload = {
                  customerId: customer!.id,
                  address,
                  billing: sameBilling ? null : billing,
                  items: lines.map((line) => ({ variant: line.variant, name: line.name, price: line.price, quantity: Number(line.quantity), taxRate: line.taxRate })),
                  shipping: Number(shipping),
                  discount: Number(discount),
                  method,
                  markPaid,
                  warehouse,
                  notes,
                  notifyCustomer: notify,
                };
                const result = start ? await updateOrderAction(start.orderId, payload) : await createOrderAction(payload);
                setBusy(false);
                if (!result.ok) return toast("error", result.message);
                toast("success", start ? "Order updated successfully!" : "Order created successfully!");
                router.push(`/admin/orders/${result.id}`);
                router.refresh();
              }}
            >
              {start ? "Save Changes" : "Create Order"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
