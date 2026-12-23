import { absolute, preflight, v1 } from "@/lib/api-v1/handler";
import { ok } from "@/lib/http/response";
import { listScreens } from "@/lib/mobile-app/screens";
import { getMobileSettings } from "@/lib/mobile-app/settings";
import { getSite } from "@/lib/site";
import { isStore } from "@/lib/store/site";

/** GET /api/v1/mobile/app: what the app needs to start: name, colours, whether the store is on, and its screens. */
export const GET = v1(async () => {
  const [settings, site, store, screens] = await Promise.all([getMobileSettings(), getSite(), isStore(), listScreens()]);
  return ok({
    name: settings.app_name || site?.name || "",
    colors: settings.colors,
    store,
    currency: { code: site?.currency?.code ?? "", symbol: site?.currency?.symbol ?? "" },
    icon: settings.icon ? absolute(`/media/${settings.icon.path}`) : null,
    screens,
  });
});

export const OPTIONS = preflight;
