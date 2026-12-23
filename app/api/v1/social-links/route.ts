import { absolute, preflight, v1 } from "@/lib/api-v1/handler";
import { ok } from "@/lib/http/response";
import { getSocialLinks } from "@/lib/site-settings";

/** GET /api/v1/social-links */
export const GET = v1(async () => ok((await getSocialLinks()).map((link) => ({ ...link, icon: absolute(link.icon) ?? "" }))));

export const OPTIONS = preflight;
