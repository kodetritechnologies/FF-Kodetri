"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { regionsAction } from "@/app/(site)/store-actions";
import { Modal } from "@/components/admin/modal";
import { confirmDialog, toast } from "@/lib/confirm";
import { clearViewedPagesAction, customerWishlistAction, saveCustomerAddressAction, setCustomerCartItemAction, setDefaultAddressAction } from "../actions";

export interface AddressValues {
  id?: string;
  name: string;
  phone: string;
  line1: string;
  landmark: string;
  city: string;
  pincode: string;
  country_id: string;
  state_id: string;
  type: string;
  is_default: boolean;
}

const BLANK: AddressValues = { name: "", phone: "", line1: "", landmark: "", city: "", pincode: "", country_id: "", state_id: "", type: "both", is_default: false };

function RegionSelect({ id, label, parent, value, onChange }: { id: string; label: string; parent: string | null | undefined; value: string; onChange: (value: string) => void }) {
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

/** "Add Address" / "Edit" on Customer → Address Book. */
export function AddressEditor({ customerId, initial, label }: { customerId: string; initial?: AddressValues; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<AddressValues>(initial ?? BLANK);
  const [busy, setBusy] = useState(false);
  const box = (name: "name" | "phone" | "line1" | "landmark" | "city" | "pincode", text: string, wide = false) => (
    <div className={wide ? "col-12" : "col-md-6"}>
      <label htmlFor={`ca-${name}`} className="form-label small">
        {text}
      </label>
      <input id={`ca-${name}`} className="form-control form-control-sm" value={value[name]} onChange={(event) => setValue({ ...value, [name]: event.target.value })} />
    </div>
  );
  return (
    <>
      <button type="button" className={initial ? "btn btn-link btn-sm p-0" : "btn btn-sm btn-outline-primary"} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open ? (
        <Modal
          title={initial ? "Edit Address" : "Add Address"}
          maxWidth={640}
          onClose={() => !busy && setOpen(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary text-white" disabled={busy} onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const result = await saveCustomerAddressAction(customerId, value).catch(() => ({ ok: false, message: "Could not save the address." }));
                  setBusy(false);
                  toast(result.ok ? "success" : "error", result.message);
                  if (result.ok) {
                    setOpen(false);
                    router.refresh();
                  }
                }}
              >
                Save Address
              </button>
            </>
          }
        >
          <div className="row g-2" data-testid="address-editor">
            {box("name", "Name")}
            {box("phone", "Phone")}
            {box("line1", "Address", true)}
            {box("landmark", "Landmark")}
            {box("city", "City")}
            <div className="col-md-4">
              <RegionSelect id="ca-country" label="Country" parent={null} value={value.country_id} onChange={(country) => setValue({ ...value, country_id: country, state_id: "" })} />
            </div>
            <div className="col-md-4">
              <RegionSelect id="ca-state" label="State" parent={value.country_id || undefined} value={value.state_id} onChange={(state) => setValue({ ...value, state_id: state })} />
            </div>
            <div className="col-md-4">{box("pincode", "PIN / Postal code")}</div>
            <div className="col-md-6">
              <label htmlFor="ca-type" className="form-label small">
                Use for
              </label>
              <select id="ca-type" className="form-select form-select-sm" value={value.type} onChange={(event) => setValue({ ...value, type: event.target.value })}>
                <option value="both">Shipping and billing</option>
                <option value="shipping">Shipping</option>
                <option value="billing">Billing</option>
              </select>
            </div>
            <div className="col-md-6 d-flex align-items-end">
              <div className="form-check">
                <input id="ca-default" type="checkbox" className="form-check-input" checked={value.is_default} onChange={(event) => setValue({ ...value, is_default: event.target.checked })} />
                <label htmlFor="ca-default" className="form-check-label small">
                  Default address
                </label>
              </div>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

/** Small action buttons that call a server action, show the answer and refresh the page. */
function ActionButton({ label, className, confirm, run, ariaLabel }: { label: string; className: string; confirm?: string; run: () => Promise<{ ok: boolean; message: string }>; ariaLabel?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      aria-label={ariaLabel}
      onClick={async () => {
        if (confirm && !(await confirmDialog({ title: confirm, confirmText: "Yes" }))) return;
        setBusy(true);
        const result = await run().catch(() => ({ ok: false, message: "Something went wrong." }));
        setBusy(false);
        toast(result.ok ? "success" : "error", result.message);
        if (result.ok) router.refresh();
      }}
    >
      {label}
    </button>
  );
}

export function SetDefaultAddress({ customerId, addressId }: { customerId: string; addressId: string }) {
  return <ActionButton label="Set as default" className="btn btn-link btn-sm p-0" run={() => setDefaultAddressAction(customerId, addressId)} />;
}

/** Quantity box and remove button of one cart line. */
export function CartLineControls({ customerId, variantId, quantity }: { customerId: string; variantId: string; quantity: number }) {
  const [value, setValue] = useState(String(quantity));
  return (
    <div className="d-flex align-items-center gap-2">
      <input type="number" min={1} max={999} className="form-control form-control-sm" style={{ width: 80 }} aria-label="Cart quantity" value={value} onChange={(event) => setValue(event.target.value)} />
      <ActionButton label="Update" className="btn btn-sm btn-outline-primary" run={() => setCustomerCartItemAction(customerId, variantId, Number(value))} />
      <ActionButton label="Remove" className="btn btn-sm btn-outline-danger" confirm="Remove this item from the cart?" run={() => setCustomerCartItemAction(customerId, variantId, 0)} />
    </div>
  );
}

export function WishlistControls({ customerId, productId, canBuy }: { customerId: string; productId: string; canBuy: boolean }) {
  return (
    <div className="d-flex gap-2">
      {canBuy ? <ActionButton label="Move to cart" className="btn btn-sm btn-outline-primary" run={() => customerWishlistAction(customerId, productId, "to_cart")} /> : null}
      <ActionButton label="Remove" className="btn btn-sm btn-outline-danger" confirm="Remove this product from the wishlist?" run={() => customerWishlistAction(customerId, productId, "remove")} />
    </div>
  );
}

export function ClearViewedPages({ customerId }: { customerId: string }) {
  return <ActionButton label="Clear Viewed Pages" className="btn btn-sm btn-outline-danger" confirm="Clear this customer's viewed pages?" run={() => clearViewedPagesAction(customerId)} />;
}
