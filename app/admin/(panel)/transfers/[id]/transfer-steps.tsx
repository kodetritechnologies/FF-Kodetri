"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmDialog, toast } from "@/lib/confirm";
import { moveTransferAction } from "../actions";

export function TransferSteps({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const go = async (to: "shipped" | "received" | "cancelled", question: string, text: string) => {
    if (!(await confirmDialog({ title: question, text, confirmText: "Yes", danger: to === "cancelled" }))) return;
    setBusy(true);
    const result = await moveTransferAction(id, to);
    setBusy(false);
    toast(result.ok ? "success" : "error", result.message);
    router.refresh();
  };
  return (
    <div className="d-flex flex-wrap gap-2">
      {status === "pending" ? (
        <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => void go("shipped", "Mark as shipped?", "The stock leaves the source warehouse now.")}>
          <i className="bi bi-truck me-1" aria-hidden="true" />
          Mark Shipped
        </button>
      ) : null}
      {status === "shipped" ? (
        <button type="button" className="btn btn-sm btn-success" disabled={busy} onClick={() => void go("received", "Mark as received?", "The stock is added to the destination warehouse.")}>
          <i className="bi bi-box-arrow-in-down me-1" aria-hidden="true" />
          Mark Received
        </button>
      ) : null}
      {status === "pending" || status === "shipped" ? (
        <button type="button" className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => void go("cancelled", "Cancel this transfer?", status === "shipped" ? "The shipped stock goes back to the source warehouse." : "Nothing has moved yet.")}>
          Cancel Transfer
        </button>
      ) : null}
    </div>
  );
}
