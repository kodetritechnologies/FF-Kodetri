"use client";

import { useRouter } from "next/navigation";
import { confirmDialog } from "@/lib/confirm";

/** "Cancel" on a form: asks before throwing the changes away, then goes back to the list. */
export function CancelButton({ href, tone = "secondary" }: { href: string; tone?: "secondary" | "danger" }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={`btn btn-${tone} text-white`}
      onClick={async () => {
        const yes = await confirmDialog({
          title: "Discard Changes?",
          text: "Any unsaved changes will be lost.",
          confirmText: "Yes, discard",
          danger: true,
        });
        if (yes) router.push(href);
      }}
    >
      Cancel
    </button>
  );
}
