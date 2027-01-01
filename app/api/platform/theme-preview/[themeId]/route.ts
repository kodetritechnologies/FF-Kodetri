import { themeSample } from "@/lib/theme/choice";
import { catalogThemes, loadTheme } from "@/lib/theme/loader";
import { renderThemePreviewHtml } from "@/lib/theme/render";

function escHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderBuiltinPreviewHtml(siteName: string, siteType: string, hideScrollbar = false): string {
  const safeName = escHtml(siteName.trim().slice(0, 80) || "Your Website");
  const isStore = siteType === "ecommerce";
  const heroLead = isStore
    ? "Modern storefront layout with featured products, collections, cart, and checkout."
    : "Clean responsive starter layout with full visual page builder and blog.";
  const cards = isStore
    ? [
        ["Featured Collection", "Curated hero banners and category highlights."],
        ["Product Catalog", "Responsive product cards, filters, and quick add-to-cart."],
        ["Smooth Checkout", "Built-in payments, shipping zones, and order tracking."],
      ]
    : [
        ["Visual Page Builder", "Drag-and-drop content blocks with responsive typography."],
        ["Blog & Articles", "Publish posts, categories, tags, and SEO metadata."],
        ["Lead Forms & Menus", "Customizable header navigation, footer links, and contact forms."],
      ];

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeName} — Built-in Preview</title>
<link rel="stylesheet" href="/vendor/coreui/coreui.min.css">
<link rel="stylesheet" href="/site/site.css">
<style>
.site-hero { background: linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%); color: #fff; padding: 4.5rem 1.5rem; }
${
  hideScrollbar
    ? `html, body, * { scrollbar-width: none !important; -ms-overflow-style: none !important; }
html::-webkit-scrollbar, body::-webkit-scrollbar, *::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }`
    : ""
}
</style>
</head>
<body class="bg-white">
<header class="border-bottom bg-white py-3">
  <div class="container d-flex justify-content-between align-items-center">
    <span class="fw-bold fs-5 text-dark">${safeName}</span>
    <nav class="d-flex gap-4 small fw-medium text-secondary">
      <span>Home</span>
      <span>${isStore ? "Shop" : "About"}</span>
      <span>Blog</span>
      <span>Contact</span>
    </nav>
  </div>
</header>
<section class="site-hero text-center">
  <div class="container" style="max-width: 720px;">
    <span class="badge bg-light text-primary mb-3">${isStore ? "E-commerce Starter" : "Informative Starter"}</span>
    <h1 class="display-5 fw-bold mb-3">Welcome to ${safeName}</h1>
    <p class="lead opacity-75 mb-4">${heroLead}</p>
    <span class="btn btn-light btn-lg px-4 fw-semibold text-primary">Get Started</span>
  </div>
</section>
<section class="container py-5">
  <h2 class="h4 fw-bold mb-4 text-center">Included Starter Layout</h2>
  <div class="row g-4">
    ${cards
      .map(
        ([title, desc]) => `<div class="col-md-4">
          <div class="card h-100 border shadow-sm">
            <div class="card-body">
              <h3 class="h6 fw-semibold">${escHtml(title)}</h3>
              <p class="small text-body-secondary mb-0">${escHtml(desc)}</p>
            </div>
          </div>
        </div>`,
      )
      .join("")}
  </div>
</section>
<footer class="border-top py-4 text-center small text-body-secondary">
  &copy; ${new Date().getFullYear()} ${safeName}. Built-in design.
</footer>
</body>
</html>`;
}

/**
 * GET /api/platform/theme-preview/[themeId]
 * Returns self-contained HTML preview for Built-in design (`builtin`) or any theme in `catalogThemes()`.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ themeId: string }> },
) {
  const { themeId } = await params;
  const url = new URL(request.url);
  const siteName = url.searchParams.get("siteName") ?? "";
  const siteType = url.searchParams.get("type") ?? "informative";
  const hideScrollbar = url.searchParams.get("hideScrollbar") === "1";

  let html: string;
  if (themeId === "builtin") {
    html = renderBuiltinPreviewHtml(siteName, siteType, hideScrollbar);
  } else {
    const entry = catalogThemes().find((item) => item.id === themeId);
    if (!entry) return new Response("Theme not found", { status: 404 });
    const loaded = loadTheme(entry.id, entry.siteId, entry.adminId);
    if (!loaded) return new Response("Theme could not be loaded", { status: 404 });
    const sample = themeSample(entry.id, entry.siteId, entry.adminId);
    html = renderThemePreviewHtml(loaded, sample, entry.id, { hideScrollbar });
  }

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
