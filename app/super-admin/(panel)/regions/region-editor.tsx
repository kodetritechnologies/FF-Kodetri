"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  superSaveRegionAction,
} from "@/app/super-admin/(panel)/masters-actions";
import {
  FieldNote,
  FormMessage,
  SubmitButton,
  keptChecked,
  keptValue,
  useFormAction,
} from "@/components/admin/form";
import { TypeSelect } from "@/components/admin/master-ui";
import type { PlatformCurrencyItem } from "@/lib/platform/masters";

export interface RegionTreeOption {
  id: string;
  name: string;
  type: string;
  parent: string | null;
}

export interface EditableRegion {
  id: string;
  name: string;
  type: string;
  parent: string | null;
  currencyId: string | null;
  isFeatured: boolean;
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function buildParentChoices(
  regions: RegionTreeOption[],
  skipId?: string,
): Array<{ id: string; label: string }> {
  const skipSet = new Set<string>();
  if (skipId) {
    skipSet.add(skipId);
    const queue = [skipId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const item of regions) {
        if (item.parent === cur && !skipSet.has(item.id)) {
          skipSet.add(item.id);
          queue.push(item.id);
        }
      }
    }
  }

  const byParent = new Map<string | null, RegionTreeOption[]>();
  const validIds = new Set(regions.map((r) => r.id));
  for (const r of regions) {
    if (skipSet.has(r.id) || r.type === "city") continue;
    const key = r.parent && validIds.has(r.parent) ? r.parent : null;
    const list = byParent.get(key) ?? [];
    list.push(r);
    byParent.set(key, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name));
  }

  const out: Array<{ id: string; label: string }> = [];
  const walk = (parent: string | null, depth: number) => {
    for (const item of byParent.get(parent) ?? []) {
      const indent = "\u00A0\u00A0\u00A0".repeat(depth);
      const arrow = depth > 0 ? "↳ " : "";
      out.push({ id: item.id, label: `${indent}${arrow}${item.name} (${cap(item.type)})` });
      if (depth < 6) walk(item.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export function PlatformRegionEditorCard({
  editing,
  types,
  regions,
  currencies,
}: {
  editing: EditableRegion | null;
  types: string[];
  regions: RegionTreeOption[];
  currencies: PlatformCurrencyItem[];
}) {
  const [state, action, fieldsKey] = useFormAction(superSaveRegionAction);
  const [type, setType] = useState(editing?.type ?? "");
  const errors = state.fieldErrors ?? {};
  const parentChoices = useMemo(
    () => buildParentChoices(regions, editing?.id),
    [regions, editing?.id],
  );
  const defaultCurrencyId = currencies.find((c) => c.isDefault)?.id ?? currencies[0]?.id ?? "";

  return (
    <div className="card">
      <div className="card-header d-flex justify-content-between align-items-center">
        <span className="fw-semibold">
          {editing ? `Edit Region: ${editing.name}` : "Add Region"}
        </span>
        {editing ? (
          <Link href="/super-admin/regions" className="btn btn-outline-secondary btn-sm">
            Cancel Edit
          </Link>
        ) : null}
      </div>
      <div className="card-body">
        <form action={action} noValidate>
          <FormMessage state={state} />
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <div key={`${editing?.id ?? "new"}:${fieldsKey}`} className="u-stack">
            <div>
              <label htmlFor="reg-master-name" className="form-label">
                Region Name <span className="text-danger">*</span>{" "}
                {editing ? null : (
                  <span className="text-body-secondary small">(one per line)</span>
                )}
              </label>
              <textarea
                id="reg-master-name"
                name="name"
                rows={editing ? 1 : 3}
                style={editing ? { resize: "none" } : undefined}
                className={`form-control ${errors.name ? "is-invalid" : ""}`}
                defaultValue={keptValue(state, "name", editing?.name ?? "")}
                placeholder={editing ? "India" : "India\nUnited States\nUnited Kingdom"}
                onKeyDown={(e) => {
                  if (editing && e.key === "Enter") e.preventDefault();
                }}
              />
              <FieldNote state={state} name="name" />
            </div>

            <TypeSelect
              id="reg-master-type"
              label="Region Type"
              types={types.map((t) => ({ value: t, label: cap(t) }))}
              value={type}
              otherBoxLabel="Specify New Type Name"
              otherPlaceholder="e.g., continent, territory, zone"
              error={errors.type}
              onChange={setType}
            />

            <div>
              <label htmlFor="reg-master-parent" className="form-label">
                Parent Region
              </label>
              <select
                id="reg-master-parent"
                name="parent"
                className={`form-select ${errors.parent ? "is-invalid" : ""}`}
                defaultValue={keptValue(state, "parent", editing?.parent ?? "")}
              >
                <option value="">None (Top Level)</option>
                {parentChoices.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <FieldNote state={state} name="parent" />
            </div>

            {type === "country" ? (
              <div>
                <label htmlFor="reg-master-currency" className="form-label">
                  Country Currency
                </label>
                <select
                  id="reg-master-currency"
                  name="currency"
                  className={`form-select ${errors.currency ? "is-invalid" : ""}`}
                  defaultValue={keptValue(
                    state,
                    "currency",
                    editing?.currencyId ?? defaultCurrencyId,
                  )}
                >
                  <option value="">-- Select Currency (optional) --</option>
                  {currencies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code} {c.symbol})
                    </option>
                  ))}
                </select>
                <FieldNote state={state} name="currency" />
              </div>
            ) : null}

            <div className="form-check">
              <input
                type="checkbox"
                className="form-check-input"
                id="reg-master-featured"
                name="is_featured"
                defaultChecked={keptChecked(state, "is_featured", editing?.isFeatured ?? false)}
              />
              <label className="form-check-label" htmlFor="reg-master-featured">
                Featured Region
              </label>
            </div>
          </div>

          <div className="mt-3 d-flex gap-2">
            <SubmitButton>{editing ? "Update Region" : "Save Region"}</SubmitButton>
            {editing ? (
              <Link href="/super-admin/regions" className="btn btn-outline-secondary">
                Cancel
              </Link>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
