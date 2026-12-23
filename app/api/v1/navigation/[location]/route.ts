import { preflight, v1 } from "@/lib/api-v1/handler";
import { menuItems } from "@/lib/api-v1/serialize";
import { menuLocation } from "@/lib/cms/menu-locations";
import { fail, ok } from "@/lib/http/response";
import { getMenu } from "@/lib/site/content";

type Ctx = { params: Promise<{ location: string }> };

/** GET /api/v1/navigation/<location>: header-menu, footer-menu, mobile-menu or sidebar-menu. */
export const GET = v1(async (_request: Request, { params }: Ctx) => {
  const location = menuLocation((await params).location);
  if (!location) return fail("Menu location not found. Use header-menu, footer-menu, mobile-menu or sidebar-menu.", 404, "not_found");
  return ok({ location: location.id, name: location.name, items: menuItems(await getMenu(location.id)) });
});

export const OPTIONS = preflight;
