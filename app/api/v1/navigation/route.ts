import { preflight, v1 } from "@/lib/api-v1/handler";
import { menuItems } from "@/lib/api-v1/serialize";
import { MENU_LOCATIONS } from "@/lib/cms/menu-locations";
import { ok } from "@/lib/http/response";
import { getMenu } from "@/lib/site/content";

/** GET /api/v1/navigation: every menu location with its menu. */
export const GET = v1(async () => {
  const menus = await Promise.all(
    MENU_LOCATIONS.map(async (location) => ({ location: location.id, name: location.name, items: menuItems(await getMenu(location.id)) })),
  );
  return ok(menus);
});

export const OPTIONS = preflight;
