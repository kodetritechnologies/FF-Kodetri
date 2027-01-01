import { getSite, getSiteUrl } from "@/lib/site";
import { getSocialLinks } from "@/lib/site-settings";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import { getWebsiteSettings } from "@/lib/website-settings";
import { JsonLd } from "./json-ld";

/**
 * From Website Setting: Google Analytics, the Facebook Pixel and the WhatsApp button.
 * The scripts are plain tags in the page so they run as Google and Meta describe; they load
 * asynchronously and do not hold up the page.
 */
export async function SiteExtras() {
  const settings = await getWebsiteSettings();
  const ga = settings.google_analytics.view_id;
  const pixel = settings.facebook_pixel_id.pixel_id;
  const whatsapp = settings.contact.whatsapp_number.replace(/[^\d]/g, "");
  const contactPhone = whatsapp ? `+${whatsapp}` : "";
  // Values were checked when saved (letters, digits and - only), so they are safe inside the scripts.
  const safeGa = /^[A-Z0-9-]{4,40}$/.test(ga) ? ga : "";
  const safePixel = /^\d{5,20}$/.test(pixel) ? pixel : "";
  const html = [
    // Website Analytics and Live Traffic (this site's own counter, no third party).
    `<script src="/site/track.js" defer></script>`,
    safeGa
      ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${safeGa}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","${safeGa}");</script>`
      : "",
    safePixel
      ? `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");fbq("init","${safePixel}");fbq("track","PageView");</script>`
      : "",
  ].join("");
  // Who runs the website, for search engines (Organization + WebSite structured data).
  const [site, ctx, social, base] = await Promise.all([
    getSite(),
    resolveWebsiteContext(),
    getSocialLinks().catch(() => []),
    getSiteUrl(),
  ]);
  const logos = settings.store_logo as Record<string, string | undefined>;
  const logo = logos.primary_logo || logos.header_logo_light || "";
  const isKodetri = ctx?.slug === "vyapaar";
  const organization = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${base}/#organization`,
        name: site?.name ?? "Website",
        url: `${base}/`,
        ...(logo ? { logo: logo.startsWith("http") ? logo : `${base}${logo}` } : {}),
        ...(isKodetri ? { email: "info@kodetri.com" } : {}),
        ...(contactPhone || isKodetri ? { telephone: contactPhone || "+91 62660 21949" } : {}),
        ...(isKodetri
          ? {
              address: {
                "@type": "PostalAddress",
                addressLocality: "Indore",
                addressRegion: "Madhya Pradesh",
                addressCountry: "IN",
              },
            }
          : {}),
        ...(social.length ? { sameAs: social.map((item) => item.link).filter((link) => /^https?:\/\//.test(link)) } : {}),
      },
      { "@type": "WebSite", "@id": `${base}/#website`, url: `${base}/`, name: site?.name ?? "Website", publisher: { "@id": `${base}/#organization` } },
    ],
  };
  return (
    <>
      <JsonLd data={organization} />
      {html ? <div hidden dangerouslySetInnerHTML={{ __html: html }} /> : null}
      {whatsapp.length >= 7 ? (
        <>
          <style href="site-whatsapp" precedence="custom">
            {`.site-whatsapp{position:fixed;right:18px;bottom:18px;z-index:2147482000;display:flex;align-items:center;justify-content:center;width:56px;height:56px;border-radius:50%;background:#25d366;box-shadow:0 6px 18px rgba(0,0,0,.25);transition:transform .2s}.site-whatsapp:hover{transform:scale(1.08)}.site-whatsapp svg{width:30px;height:30px;fill:#fff}`}
          </style>
          <a
            className="site-whatsapp"
            href={`https://wa.me/${whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat with us on WhatsApp"
            title="Chat with us on WhatsApp"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
            </svg>
          </a>
        </>
      ) : null}
    </>
  );
}
