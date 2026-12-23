"use client";

import { useRouter } from "next/navigation";
import { confirmDialog, toast } from "@/lib/confirm";
import { deleteCustomerAddressAction, signOutCustomerAction } from "../actions";

/** Small buttons on the customer page: sign out everywhere, delete an address. */
export function CustomerTools({ customerId, addressId, signOut }: { customerId: string; addressId?: string; signOut?: boolean }) {
  const router = useRouter();
  if (signOut)
    return (
      <button
        type="button"
        className="btn btn-outline-secondary"
        onClick={async () => {
          if (!(await confirmDialog({ title: "Sign this customer out everywhere?", confirmText: "Yes, sign out" }))) return;
          const result = await signOutCustomerAction(customerId);
          toast(result.ok ? "success" : "error", result.message);
        }}
      >
        <i className="bi bi-box-arrow-right me-1" aria-hidden="true" />
        Sign out everywhere
      </button>
    );
  return (
    <div className="mt-1">
      <button
        type="button"
        className="btn btn-link btn-sm text-danger p-0"
        onClick={async () => {
          if (!(await confirmDialog({ title: "Delete this address?", confirmText: "Yes, delete", danger: true }))) return;
          const result = await deleteCustomerAddressAction(customerId, addressId!);
          toast(result.ok ? "success" : "error", result.message);
          router.refresh();
        }}
      >
        Delete
      </button>
    </div>
  );
}
