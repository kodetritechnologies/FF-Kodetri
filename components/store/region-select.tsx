"use client";

import { useEffect, useState } from "react";

export type RegionOption = { id: string; name: string };

/** Cascading Country / State dropdown backed by `/api/site/regions` with optional SSR preloaded countries. */
export function RegionSelect({
  id,
  label,
  parent,
  value,
  onChange,
  initialOptions,
}: {
  id: string;
  label: string;
  parent: string | null | undefined;
  value: string;
  onChange: (value: string) => void;
  initialOptions?: RegionOption[];
}) {
  const [fetched, setFetched] = useState<{ parentKey: string; rows: RegionOption[] } | null>(null);
  const parentKey = parent === undefined ? "__none__" : parent ?? "__root__";
  const usingInitial = parent === null && Boolean(initialOptions?.length);

  useEffect(() => {
    if (parent === undefined || usingInitial) return;
    let live = true;
    const url = parent
      ? `/api/site/regions?parent=${encodeURIComponent(parent)}`
      : "/api/site/regions";
    void fetch(url, { credentials: "same-origin", cache: "no-store" })
      .then((res) => res.json().catch(() => null))
      .then((body) => {
        if (!live) return;
        const rows = Array.isArray(body?.data?.items)
          ? (body.data.items as RegionOption[])
          : [];
        setFetched({ parentKey, rows });
      })
      .catch(() => {
        if (live) setFetched({ parentKey, rows: [] });
      });
    return () => {
      live = false;
    };
  }, [parent, parentKey, usingInitial]);

  const options =
    parent === undefined
      ? []
      : usingInitial
        ? (initialOptions ?? [])
        : fetched?.parentKey === parentKey
          ? fetched.rows
          : [];

  const loading = parent !== undefined && !usingInitial && fetched?.parentKey !== parentKey;
  const placeholder = loading
    ? `Loading ${label.toLowerCase()}...`
    : parent && fetched?.parentKey === parentKey && options.length === 0
      ? `No ${label.toLowerCase()}s listed`
      : `Select ${label.toLowerCase()}`;

  return (
    <div>
      <label htmlFor={id} className="form-label small">
        {label}
      </label>
      <select
        id={id}
        className="form-select"
        value={value}
        disabled={parent === undefined || loading}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  );
}
