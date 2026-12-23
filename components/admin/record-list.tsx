"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Swal from "sweetalert2";
import { recordAction, type RecordAction, type RecordActionResult } from "@/lib/cms/record-actions";
import { confirmDialog } from "@/lib/confirm";

type RowAction = "trash" | "restore" | "delete" | "duplicate";

const ROW_CONFIRM: Record<RowAction, { title: string; text: string; confirmText: string; danger?: boolean }> = {
  trash: { title: "Move to Trash?", text: "You can restore it later from the trash.", confirmText: "Yes, move to trash" },
  restore: { title: "Restore Item?", text: "It will go back to the main list.", confirmText: "Yes, restore it" },
  delete: { title: "Permanently Delete?", text: "This action cannot be undone!", confirmText: "Yes, delete permanently", danger: true },
  duplicate: { title: "Duplicate Item?", text: "A copy will be created as a draft.", confirmText: "Yes, duplicate it" },
};

const BULK_WORDS: Record<"trash" | "restore" | "delete", [string, string]> = {
  trash: ["Move to trash", "move to trash"],
  restore: ["Restore", "restore"],
  delete: ["Permanently delete", "permanently delete"],
};

/**
 * Wraps a list table and gives it the shared list behaviour: tick boxes with a floating
 * "N item(s) selected" panel, row icon buttons that confirm first, and "Empty Trash".
 *
 * The table itself is rendered on the server. Rows opt in with data attributes:
 *   data-select-all / data-select-row   tick boxes (DataTable adds these when `selectable`)
 *   data-row-action="trash|restore|delete|duplicate" + data-id   icon buttons
 *   data-empty-trash                                             the Empty Trash button
 */
export function RecordList({
  moduleKey,
  trash = false,
  onDuplicate,
  noRestore = false,
  children,
}: {
  moduleKey: string;
  /** True on the trash screen: bulk delete is permanent and restore is offered. */
  trash?: boolean;
  onDuplicate?: (id: string) => Promise<RecordActionResult>;
  /** Records without a trash (logs): selected rows can only be deleted. */
  noRestore?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string[]>([]);

  const boxes = useCallback(
    () => Array.from(root.current?.querySelectorAll<HTMLInputElement>("[data-select-row]") ?? []),
    [],
  );

  const sync = useCallback(() => {
    const all = boxes();
    const ticked = all.filter((box) => box.checked);
    for (const box of all) box.closest("tr")?.classList.toggle("table-active", box.checked);
    const master = root.current?.querySelector<HTMLInputElement>("[data-select-all]");
    if (master) {
      master.checked = all.length > 0 && ticked.length === all.length;
      master.indeterminate = ticked.length > 0 && ticked.length < all.length;
    }
    setSelected(ticked.map((box) => box.value));
  }, [boxes]);

  const clear = useCallback(() => {
    for (const box of boxes()) box.checked = false;
    sync();
  }, [boxes, sync]);

  const run = useCallback(
    async (work: () => Promise<RecordActionResult>) => {
      void Swal.fire({ title: "Processing...", text: "Please wait while we process your request.", allowOutsideClick: false, showConfirmButton: false, didOpen: () => Swal.showLoading() });
      let result: RecordActionResult;
      try {
        result = await work();
      } catch {
        result = { ok: false, message: "Something went wrong. Please try again." };
      }
      await Swal.fire({ icon: result.ok ? "success" : "error", title: result.ok ? "Success!" : "Failed", text: result.message, confirmButtonText: "OK", confirmButtonColor: "#1c4179" });
      if (result.ok) {
        clear();
        router.refresh();
      }
    },
    [clear, router],
  );

  useEffect(() => {
    const element = root.current;
    if (!element) return;

    const onChange = (event: Event) => {
      const target = event.target as HTMLInputElement;
      if (target.matches("[data-select-all]")) {
        for (const box of boxes()) box.checked = target.checked;
      }
      if (target.matches("[data-select-all], [data-select-row]")) sync();
    };

    const onClick = async (event: MouseEvent) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>("[data-row-action], [data-empty-trash]");
      if (!button || !element.contains(button)) return;
      event.preventDefault();

      if (button.hasAttribute("data-empty-trash")) {
        const yes = await confirmDialog({
          title: "Empty Trash?",
          text: "Are you sure you want to permanently delete all items in the trash? This action cannot be undone!",
          confirmText: "Yes, empty trash",
          danger: true,
        });
        if (yes) await run(() => recordAction(moduleKey, "empty-trash", []));
        return;
      }

      const action = button.dataset.rowAction as RowAction;
      const id = button.dataset.id ?? "";
      if (!(await confirmDialog(ROW_CONFIRM[action]))) return;
      if (action === "duplicate") {
        if (onDuplicate) await run(() => onDuplicate(id));
        return;
      }
      await run(() => recordAction(moduleKey, action, [id]));
    };

    element.addEventListener("change", onChange);
    element.addEventListener("click", onClick);
    return () => {
      element.removeEventListener("change", onChange);
      element.removeEventListener("click", onClick);
    };
  }, [boxes, moduleKey, onDuplicate, run, sync]);

  async function bulk(action: Exclude<RecordAction, "empty-trash">) {
    const [title, phrase] = BULK_WORDS[action];
    const count = selected.length;
    const yes = await confirmDialog({
      title: `${title} ${count} Item${count === 1 ? "" : "s"}?`,
      text: `Are you sure you want to ${phrase} ${count} selected item(s)?`,
      confirmText: `Yes, ${phrase}`,
      danger: action === "delete",
    });
    if (yes) await run(() => recordAction(moduleKey, action, selected));
  }

  return (
    <div ref={root}>
      {children}
      {selected.length > 0 ? (
        <div className="card shadow position-fixed" style={{ right: 24, bottom: 24, zIndex: 1040 }} role="region" aria-label="Bulk actions">
          <div className="card-body d-flex flex-wrap align-items-center gap-2 py-2">
            <span className="fw-semibold me-2">{selected.length} item(s) selected</span>
            <button type="button" className="btn btn-sm btn-danger text-white" onClick={() => bulk(trash ? "delete" : "trash")}>
              <i className="bi bi-trash me-1" aria-hidden="true" /> Delete Selected
            </button>
            {trash && !noRestore ? (
              <button type="button" className="btn btn-sm btn-success text-white" onClick={() => bulk("restore")}>
                <i className="bi bi-arrow-counterclockwise me-1" aria-hidden="true" /> Restore Selected
              </button>
            ) : null}
            <button type="button" className="btn btn-sm btn-secondary text-white" onClick={clear}>
              Clear Selection
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
