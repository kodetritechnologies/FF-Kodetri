"use client";

import { useRouter } from "next/navigation";
import Swal from "sweetalert2";
import { confirmDialog, toast } from "@/lib/confirm";
import { deleteSharedSectionAction, renameSharedSectionAction } from "./actions";

export function SharedRowActions({ id, name, pages }: { id: string; name: string; pages: number }) {
  const router = useRouter();
  async function rename() {
    const answer = await Swal.fire({ title: "Rename shared section", input: "text", inputValue: name, showCancelButton: true, confirmButtonText: "Save", confirmButtonColor: "#1c4179", inputValidator: (value) => (value.trim() ? null : "Enter a name") });
    if (!answer.isConfirmed) return;
    const result = await renameSharedSectionAction(id, String(answer.value));
    toast(result.ok ? "success" : "error", result.message);
    router.refresh();
  }
  async function remove() {
    const yes = await confirmDialog({
      title: "Delete shared section?",
      text: pages ? `It is used on ${pages} page(s). Each of them keeps its own copy, which no longer changes with the others.` : "It is not used on any page.",
      confirmText: "Yes, delete it",
      danger: true,
    });
    if (!yes) return;
    const result = await deleteSharedSectionAction(id);
    toast(result.ok ? "success" : "error", result.message);
    router.refresh();
  }
  return (
    <div className="d-flex gap-1">
      <button type="button" className="btn btn-sm btn-ghost-primary" title="Rename" aria-label={`Rename ${name}`} onClick={() => void rename()}>
        <i className="bi bi-pencil" aria-hidden="true" />
      </button>
      <button type="button" className="btn btn-sm btn-ghost-danger" title="Delete" aria-label={`Delete ${name}`} onClick={() => void remove()}>
        <i className="bi bi-trash" aria-hidden="true" />
      </button>
    </div>
  );
}
