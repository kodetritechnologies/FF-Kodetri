import { absolute, origin, preflight, v1 } from "@/lib/api-v1/handler";
import { ok } from "@/lib/http/response";
import { getSeoSettings } from "@/lib/settings";
import { getSite } from "@/lib/site";
import { getFooterSections, getSocialLinks } from "@/lib/site-settings";
import { getWebsiteSettings } from "@/lib/website-settings";

/** GET /api/v1/settings: what an app needs to look like the website. Never secrets. */
export const GET = v1(async () => {
  const [site, website, seo, social, footer] = await Promise.all([getSite(), getWebsiteSettings(), getSeoSettings(), getSocialLinks(), getFooterSections()]);
  const logos = Object.fromEntries(Object.entries(website.store_logo ?? {}).map(([key, value]) => [key, absolute(value) ?? ""]));
  return ok({
    name: site?.name ?? "",
    url: origin(),
    type: site?.type ?? "informative",
    timezone: site?.timezone ?? "UTC",
    default_language: site?.defaultLanguage ?? "en",
    languages: site?.languages ?? [],
    currency: site?.currency ?? null,
    logos,
    whatsapp_number: website.contact?.whatsapp_number ?? "",
    seo: { title_template: seo.titleTemplate, default_description: seo.defaultDescription },
    social_links: social.map((link) => ({ ...link, icon: absolute(link.icon) ?? "" })),
    footer_sections: footer,
  });
});

export const OPTIONS = preflight;
