"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import { ThemeFields, type FileAccess } from "@/components/builder/theme-fields";
import type { PropValue } from "@/lib/builder/types";
import { toast } from "@/lib/confirm";
import type { ThemeField } from "@/lib/theme/types";
import { saveThemeGlobalsAction } from "./actions";

export function ThemeGlobalsForm({
  fields,
  initial,
  access,
  readOnly,
}: {
  fields: ThemeField[];
  initial: Record<string, PropValue>;
  access: FileAccess;
  readOnly: boolean;
}) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    const result = await saveThemeGlobalsAction(values).catch(() => ({
      ok: false,
      message: "The server could not be reached. Try again.",
    }));
    setSaving(false);
    if (result.ok) toast("success", result.message);
    else
      void Swal.fire({
        title: "Not saved",
        text: result.message,
        icon: "error",
        confirmButtonColor: "#1c4179",
      });
  }

  return (
    <div className="card">
      <div className="card-header card-header-dark fw-semibold">
        Header &amp; footer of the theme
      </div>
      <div className="card-body u-stack">
        <ThemeFields
          fields={fields}
          values={values}
          idPrefix="globals"
          access={access}
          readOnly={readOnly}
          onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))}
        />
      </div>
      {!readOnly ? (
        <div className="card-footer bg-white text-end">
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? (
              <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
            ) : null}
            Save
          </button>
        </div>
      ) : null}
    </div>
  );
}
