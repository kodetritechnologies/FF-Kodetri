import { preflight, v1 } from "@/lib/api-v1/handler";
import { jsonBody } from "@/lib/api-v1/store";
import { ok } from "@/lib/http/response";
import { hydrateScreen } from "@/lib/mobile-app/hydrate";
import { screenContent } from "@/lib/mobile-app/screens";
import { cleanColors } from "@/lib/mobile-app/widgets";
import { isStore } from "@/lib/store/site";

/** POST /api/v1/mobile/preview {sections, theme_color}: fills in unsaved sections, for the editor's live preview. */
export const POST = v1(
  async (request: Request) => {
    const body = await jsonBody(request);
    const content = await screenContent({ sections: body.sections });
    // The editor shows colours before they are saved.
    const preview = body.theme_color ? { ...content, theme_color: cleanColors(body.theme_color, content.theme_color) } : content;
    return ok(await hydrateScreen(preview, { store: await isStore() }));
  },
  { perMinute: 240 },
);

export const OPTIONS = preflight;
