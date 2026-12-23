import { listOf, paging, preflight, v1 } from "@/lib/api-v1/handler";
import { pageCard } from "@/lib/api-v1/serialize";
import { listPublicPages } from "@/lib/site/content";

/** GET /api/v1/pages: published pages. ?page=&limit= */
export const GET = v1(async (request: Request) => {
  const { page, limit } = paging(request);
  const { items, total } = await listPublicPages(new Date(), { page, limit });
  return listOf(items.map(pageCard), page, limit, total);
});

export const OPTIONS = preflight;
