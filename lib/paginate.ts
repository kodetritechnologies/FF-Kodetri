import type { Model, SortOrder } from "mongoose";

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface ListQuery {
  q: string;
  page: number;
  /** Rows per page, from ?count= (20, 25, 50, 100 or 200). */
  count: number;
  sort: string;
  dir: "asc" | "desc";
}

type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

/** Reads ?q=&page=&sort=&dir= from the URL. `sortable` is the whitelist of sort fields. */
export function readListQuery(
  params: SearchParams,
  sortable: readonly string[],
  fallback: { sort: string; dir: "asc" | "desc" },
): ListQuery {
  const sort = first(params.sort);
  const page = Number.parseInt(first(params.page), 10);
  const count = Number.parseInt(first(params.count), 10);
  return {
    count: [20, 25, 50, 100, 200].includes(count) ? count : 20,
    q: first(params.q).trim().slice(0, 100),
    page: Number.isFinite(page) && page > 0 ? page : 1,
    sort: sortable.includes(sort) ? sort : fallback.sort,
    dir: sortable.includes(sort) ? (first(params.dir) === "desc" ? "desc" : "asc") : fallback.dir,
  };
}

/** A case-insensitive "contains" filter over the given fields, safe against regex input. */
export function searchFilter(q: string, fields: readonly string[]): Record<string, unknown> {
  if (!q || fields.length === 0) return {};
  const pattern = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return { $or: fields.map((field) => ({ [field]: { $regex: pattern, $options: "i" } })) };
}

export async function paginate<T>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- works with every model
  model: Model<any>,
  filter: Record<string, unknown>,
  options: { page: number; limit?: number; sort: Record<string, SortOrder> },
): Promise<Page<T>> {
  const limit = Math.min(200, Math.max(1, options.limit ?? 20));
  const total = await model.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(1, options.page), pages);
  const items = (await model
    .find(filter)
    .sort(options.sort)
    .skip((page - 1) * limit)
    .limit(limit)
    .lean()) as T[];
  return { items, total, page, limit, pages };
}
