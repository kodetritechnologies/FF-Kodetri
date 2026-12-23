"use client";

import { useRouter } from "next/navigation";

const SIZES = [20, 25, 50, 100, 200];

export function PerPageSelect({
  basePath,
  current,
  value,
}: {
  basePath: string;
  current: Record<string, string>;
  value: number;
}) {
  const router = useRouter();
  return (
    <select
      className="form-select form-select-sm"
      style={{ width: "auto" }}
      aria-label="Rows per page"
      value={value}
      onChange={(event) => {
        const params = new URLSearchParams(current);
        params.delete("page");
        if (event.target.value === "20") params.delete("count");
        else params.set("count", event.target.value);
        const query = params.toString();
        router.push(query ? `${basePath}?${query}` : basePath);
      }}
    >
      {SIZES.map((size) => (
        <option key={size} value={size}>
          {size}
        </option>
      ))}
    </select>
  );
}
