"use client";

import { useState } from "react";
import { toast } from "@/lib/confirm";
import Swal from "sweetalert2";
import { setCategoryVisibilityAction } from "./actions";

/** Switch in a type card header: offers that type's categories in the menu builder. */
export function TypeVisibility({ type, initial, disabled }: { type: string; initial: boolean; disabled: boolean }) {
  const [on, setOn] = useState(initial);
  return (
    <div className="form-check form-switch mb-0" title="Show in navigation builder">
      <input
        type="checkbox"
        role="switch"
        className="form-check-input"
        aria-label={`Show ${type} categories in the navigation builder`}
        checked={on}
        disabled={disabled}
        onChange={async (event) => {
          const next = event.target.checked;
          setOn(next);
          const result = await setCategoryVisibilityAction(type, next).catch(() => ({ ok: false, message: "Could not update visibility settings." }));
          if (result.ok) toast("success", result.message);
          else {
            setOn(!next);
            void Swal.fire({ title: "Error", text: "Could not update visibility settings.", icon: "error", confirmButtonColor: "#1c4179" });
          }
        }}
      />
    </div>
  );
}
