import { headers } from "next/headers";
import { getHomePage } from "@/lib/site/content";
import { requestNow } from "@/lib/site/now";
import { getPopup } from "@/lib/site-settings";

const CSS = `[data-site-popup]{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:1rem;background:rgba(0,0,0,.55)}
[data-site-popup][hidden]{display:none}
.site-popup-box{position:relative;max-width:92vw;max-height:85vh;overflow:auto;padding:1.75rem 1.5rem 1.5rem;border-radius:10px;background:#fff;color:#1d2433;box-shadow:0 20px 60px rgba(0,0,0,.35)}
.site-popup-box img{max-width:100%;height:auto}
.site-popup-close{position:absolute;top:.35rem;right:.5rem;width:2rem;height:2rem;border:0;background:none;font-size:1.6rem;line-height:1;color:#555;cursor:pointer}`;

const escapeAttr = (value: string) =>
  value.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);

/** The popup from Website Settings → Popup, when it is on and meant for this page. */
export async function SitePopup() {
  const popup = await getPopup();
  if (!popup.isActive || !popup.content || !popup.page) return null;
  const path = ((await headers()).get("x-site-path") ?? "/").replace(/\/+$/, "") || "/";
  if (popup.page !== "*") {
    const onPage = path === `/${popup.page}`;
    const onHome = path === "/" && (await getHomePage(requestNow()))?.slug === popup.page;
    if (!onPage && !onHome) return null;
  }
  // Plain HTML that the browser script opens and closes; React never touches it again.
  const html =
    `<div data-site-popup hidden role="dialog" aria-modal="true" aria-label="Message" data-delay="${popup.duration}" data-every="${popup.showEveryTime}" data-version="${escapeAttr(popup.version)}">` +
    `<div class="site-popup-box" style="width:${popup.width}px;min-height:min(${popup.height}px,85vh)">` +
    `<button type="button" class="site-popup-close" data-site-popup-close aria-label="Close">&times;</button>` +
    `<div class="site-popup-content">${popup.content}</div></div></div>`;
  return (
    <>
      <style href="site-popup" precedence="custom">
        {CSS}
      </style>
      <div dangerouslySetInnerHTML={{ __html: html }} />
      <script src="/site/popup.js" async />
    </>
  );
}
