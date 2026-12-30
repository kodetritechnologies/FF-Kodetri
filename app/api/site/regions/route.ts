import { ok, route } from "@/lib/http/response";
import { regionChildren } from "@/lib/api-v1/regions";

export const dynamic = "force-dynamic";

const isObjectId = (value: string | null): value is string =>
  typeof value === "string" && /^[0-9a-f]{24}$/i.test(value);

/** Returns active countries (`?parent=` omitted) or child states/cities for `?parent=<id>`. */
export const GET = route(async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const rawParent = searchParams.get("parent");
  const parent = rawParent && isObjectId(rawParent) ? rawParent : rawParent ? null : null;
  if (rawParent && !isObjectId(rawParent)) {
    return ok({ items: [] }, { headers: { "Cache-Control": "no-store" } });
  }
  const rows = await regionChildren(parent);
  return ok(
    { items: rows.map((row) => ({ id: row.id, name: row.name })) },
    { headers: { "Cache-Control": "no-store" } },
  );
});
