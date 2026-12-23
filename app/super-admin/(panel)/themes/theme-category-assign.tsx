"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { superSaveThemeCategoriesAction } from "@/app/super-admin/(panel)/actions";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";
import { emptyFormState, type FormState } from "@/lib/form-state";

export interface SimpleThemeCategory {
  id: string;
  name: string;
  isActive?: boolean;
}

function ThemeCategorySelectForm({
  themeId,
  allCategories,
  initialId,
}: {
  themeId: string;
  allCategories: SimpleThemeCategory[];
  initialId: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(initialId);
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const res = await superSaveThemeCategoriesAction(prev, fd);
    if (res.ok) router.refresh();
    return { ...res, attempt: (prev.attempt ?? 0) + 1 };
  }, emptyFormState);

  return (
    <form action={action} className="mt-2 pt-2 border-top">
      <input type="hidden" name="themeId" value={themeId} />
      <label className="small fw-semibold d-block mb-1" htmlFor={`theme-cat-${themeId}`}>
        Category
      </label>
      <div className="input-group input-group-sm">
        <span className="input-group-text bg-white text-body-secondary">
          <i className="bi bi-tag" aria-hidden="true" />
        </span>
        <select
          id={`theme-cat-${themeId}`}
          name="categoryIds"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          disabled={pending}
          className="form-select form-select-sm"
        >
          <option value="">Select Category</option>
          {allCategories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-outline-primary text-nowrap" disabled={pending}>
          {pending ? "Saving..." : "Save"}
        </button>
      </div>
      {state.ok ? (
        <AutoDismissAlert
          className="small text-success mt-1"
          durationMs={2000}
          resetKey={state.attempt ?? 0}
        >
          Saved
        </AutoDismissAlert>
      ) : null}
      {state.error ? <div className="small text-danger mt-1">{state.error}</div> : null}
    </form>
  );
}

export function ThemeCategoryAssignForm({
  themeId,
  allCategories,
  selectedIds,
}: {
  themeId: string;
  allCategories: SimpleThemeCategory[];
  selectedIds: string[];
}) {
  const currentId = selectedIds[0] ?? "";

  if (allCategories.length === 0) {
    return (
      <div className="small text-body-secondary mt-2 pt-2 border-top">
        No categories yet.{" "}
        <Link href="/super-admin/categories?type=theme">Create a category</Link>
      </div>
    );
  }

  return (
    <ThemeCategorySelectForm
      key={`${themeId}:${currentId}`}
      themeId={themeId}
      allCategories={allCategories}
      initialId={currentId}
    />
  );
}
