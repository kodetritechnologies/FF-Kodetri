import { isObjectId, preflight, v1 } from "@/lib/api-v1/handler";
import { regionChildren } from "@/lib/api-v1/regions";
import { fail, ok } from "@/lib/http/response";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/v1/regions/<id>/children: the states of a country, or the cities of a state. */
export const GET = v1(async (_request: Request, { params }: Ctx) => {
  const id = (await params).id;
  if (!isObjectId(id)) return fail("Region not found.", 404, "not_found");
  return ok(await regionChildren(id));
});

export const OPTIONS = preflight;
