/**
 * Theme Runtime Hydrators, Icon Sync & Overlays
 * Keeps server-rendered DB partials/sections intact while hydrating
 * dynamic links, SVG icons, Product Buy Box details, Verified Disclosures,
 * Contact/Map info, Cart Drawer, Lightbox Modal & Toast.
 */
(function (global) {
  "use strict";

  var ICON_SVGS = {
    sparkles:
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 4.5L18.5 9l-4.6 1.5L12 15l-1.9-4.5L5.5 9l4.6-1.5L12 3z"/><path d="M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16z"/></svg>',
    wind:
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2"/></svg>',
    leaf:
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
    clock:
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    shield:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    bottle:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2h8l1 5H7l1-5z"/><path d="M6 7h12v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7z"/></svg>',
    whatsapp:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    truck:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13" rx="2"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>',
    tooth:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M7 3C4.8 3 3 5 3 7.8c0 3 1.4 7 3 11 .6 1.5 2 1.4 2.5-.1l1.8-5.3c.6-1.8 2.8-1.8 3.4 0l1.8 5.3c.5 1.5 1.9 1.6 2.5.1 1.6-4 3-8 3-11C21 5 19.2 3 17 3c-2 0-3.5 1.1-5 1.1S9 3 7 3z"/></svg>',
    herb:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 22c4.97 0 9-4.03 9-9-4.97 0-9 4.03-9 9z"/><path d="M3 13c0 4.97 4.03 9 9 9 0-4.97-4.03-9-9-9z"/><path d="M12 2a9 9 0 0 0-9 9c4.97 0 9-4.03 9-9z"/><path d="M12 2a9 9 0 0 1 9 9c-4.97 0-9-4.03-9-9z"/></svg>',
    label:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/></svg>',
    tag:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
    pack:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 12h8"/><path d="M12 8v8"/></svg>',
    phone:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>'
  };

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatINR(amount) {
    var cfg = global.SITE_CONFIG;
    return cfg.product.currencySymbol + Number(amount || 0).toLocaleString("en-IN");
  }

  function buildWhatsAppUrl(messageText) {
    var cfg = global.SITE_CONFIG;
    return "https://wa.me/" + cfg.contact.whatsappNumber + "?text=" + encodeURIComponent(messageText);
  }

  function syncIcons() {
    document.querySelectorAll("[data-icon-key]").forEach(function (el) {
      var key = String(el.getAttribute("data-icon-key") || "").trim().toLowerCase();
      if (key && ICON_SVGS[key]) {
        el.innerHTML = ICON_SVGS[key];
      }
    });
  }

  function normalizePath(href) {
    if (!href) return "/";
    try {
      var u = new URL(href, global.location.origin);
      var p = u.pathname.replace(/\/+$/, "") || "/";
      if (p === "/home") return "/";
      return p;
    } catch (e) {
      var raw = String(href).split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
      return raw === "/home" ? "/" : raw;
    }
  }

  function renderHeader() {
    var cfg = global.SITE_CONFIG;
    var currentPath = normalizePath(global.location.pathname);

    document.querySelectorAll(".nav-link, .mobile-nav__link").forEach(function (link) {
      var targetPath = normalizePath(link.getAttribute("href") || "");
      var isActive = targetPath === currentPath;
      link.classList.toggle("is-active", isActive);
      if (isActive) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });

    var waQuick = buildWhatsAppUrl(
      "Hello! I am interested in " + cfg.product.fullName + " (MRP " + formatINR(cfg.product.mrp) + ")."
    );

    var topWa = document.getElementById("top-wa-link");
    if (topWa) topWa.href = waQuick;

    var mobileWa = document.getElementById("mobile-wa-btn");
    if (mobileWa) mobileWa.href = waQuick;
  }

  function renderFooter() {
    var cfg = global.SITE_CONFIG;
    var footerWa = document.getElementById("footer-wa-link");
    if (footerWa) {
      footerWa.href = buildWhatsAppUrl("Hello! I have a question about " + cfg.product.fullName + ".");
    }
  }

  function renderOverlays() {
    if (document.getElementById("cart-drawer")) return;

    var container = document.createElement("div");
    container.id = "site-overlays";
    container.innerHTML =
      '<div class="drawer-backdrop" id="drawer-backdrop" aria-hidden="true"></div>' +
      '<aside class="cart-drawer" id="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-heading" aria-hidden="true">' +
      '  <div class="cart-drawer__header">' +
      '    <h2 class="cart-drawer__title" id="drawer-heading">Your Shopping Cart</h2>' +
      '    <button type="button" class="icon-close" id="close-cart-btn" aria-label="Close drawer">&times;</button>' +
      "  </div>" +
      '  <div class="cart-drawer__body" id="cart-drawer-body"></div>' +
      '  <div class="cart-drawer__footer" id="cart-drawer-footer"></div>' +
      "</aside>" +
      '<div class="lightbox" id="gallery-lightbox" role="dialog" aria-modal="true" aria-label="Product image preview" aria-hidden="true">' +
      '  <div class="lightbox__dialog">' +
      '    <div style="display:flex;justify-content:flex-end;margin-bottom:8px;">' +
      '      <button type="button" class="icon-close" id="lightbox-close-btn" aria-label="Close image preview">&times;</button>' +
      "    </div>" +
      '    <img id="lightbox-image" src="" alt="">' +
      '    <div class="lightbox__caption" id="lightbox-caption"></div>' +
      "  </div>" +
      "</div>" +
      '<div class="auth-backdrop" id="mtc-auth-backdrop" aria-hidden="true"></div>' +
      '<div class="auth-modal" id="mtc-auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-heading" aria-hidden="true">' +
      '  <div class="auth-modal__dialog">' +
      '    <div class="auth-modal__header">' +
      "      <div>" +
      '        <span class="eyebrow eyebrow--green" style="font-size:0.7rem;padding:4px 10px;">Customer Account</span>' +
      '        <h2 class="auth-modal__title" id="auth-modal-heading">Sign In or Create Account</h2>' +
      "      </div>" +
      '      <button type="button" class="icon-close" id="close-auth-btn" aria-label="Close account window">&times;</button>' +
      "    </div>" +
      '    <div class="auth-modal__tabs" role="tablist" aria-label="Sign in or Sign up">' +
      '      <button type="button" class="auth-tab is-active" id="auth-tab-login" data-auth-tab="login" role="tab" aria-selected="true">Sign In</button>' +
      '      <button type="button" class="auth-tab" id="auth-tab-register" data-auth-tab="register" role="tab" aria-selected="false">Create Account</button>' +
      "    </div>" +
      '    <div class="auth-modal__body" id="mtc-auth-body"></div>' +
      "  </div>" +
      "</div>" +
      '<div class="toast" id="site-toast" role="status" aria-live="polite"></div>';
    document.body.appendChild(container);
  }

  function buildPackOptionsHtml(selectedId) {
    var cfg = global.SITE_CONFIG;
    var items = Array.isArray(cfg.catalog) && cfg.catalog.length > 0 ? cfg.catalog : [cfg.product];
    return items
      .map(function (item) {
        var isActive = item.id === selectedId;
        var priceStr = formatINR(item.price);
        var hasMrp = Number(item.mrp) > Number(item.price);
        return (
          '<button type="button" class="pack-option' +
          (isActive ? " is-active" : "") +
          '" data-select-pack="' +
          escapeHtml(item.id) +
          '" aria-pressed="' +
          (isActive ? "true" : "false") +
          '">' +
          '  <img class="pack-option__thumb" src="' +
          escapeHtml(item.image || cfg.product.images.bottleMain) +
          '" alt="' +
          escapeHtml(item.fullName || item.name) +
          '">' +
          '  <div class="pack-option__body">' +
          '    <div class="pack-option__top">' +
          '      <span class="pack-option__name">' +
          escapeHtml(item.shortLabel || item.name) +
          "</span>" +
          (item.badge
            ? '<span class="pack-option__badge">' + escapeHtml(item.badge) + "</span>"
            : "") +
          "    </div>" +
          '    <div class="pack-option__sub">' +
          escapeHtml(item.subtitle || item.size || "") +
          "</div>" +
          '    <div class="pack-option__prices">' +
          '      <span class="pack-option__price">' +
          priceStr +
          "</span>" +
          (hasMrp
            ? '<span class="pack-option__mrp">' + formatINR(item.mrp) + "</span>"
            : "") +
          "    </div>" +
          "  </div>" +
          "</button>"
        );
      })
      .join("");
  }

  function applySelectedPackUi(packId) {
    var cfg = global.SITE_CONFIG;
    if (!cfg || typeof cfg.getPack !== "function") return;
    var pack = cfg.getPack(packId);
    if (!pack) return;
    cfg.activePackId = pack.id;

    var priceFormatted = formatINR(pack.price);
    var mrpFormatted = formatINR(pack.mrp);
    var savings = Math.max(0, Number(pack.mrp || 0) - Number(pack.price || 0));

    document.querySelectorAll("[data-select-pack]").forEach(function (btn) {
      var active = btn.getAttribute("data-select-pack") === pack.id;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });

    // Home Showcase
    var showcaseTitle = document.getElementById("home-showcase-title");
    if (showcaseTitle) showcaseTitle.textContent = pack.fullName;
    var showcaseTag = document.getElementById("home-showcase-tagline");
    if (showcaseTag && pack.tagline) showcaseTag.textContent = pack.tagline;
    var showcasePrice = document.getElementById("home-showcase-price");
    if (showcasePrice) showcasePrice.textContent = priceFormatted;
    var showcaseMeta = document.getElementById("home-showcase-meta");
    if (showcaseMeta) {
      showcaseMeta.textContent =
        savings > 0
          ? "MRP " + mrpFormatted + " • Save " + formatINR(savings)
          : "MRP " + mrpFormatted + " • " + (pack.netWtLabel || pack.size);
    }
    var showcaseDesc = document.getElementById("home-showcase-desc");
    if (showcaseDesc && pack.shortDescription) showcaseDesc.textContent = pack.shortDescription;
    var homeAddBtn = document.getElementById("home-add-cart-btn");
    if (homeAddBtn) homeAddBtn.textContent = "Add to Cart — " + priceFormatted;
    var homeWaBtn = document.getElementById("home-whatsapp-btn");
    if (homeWaBtn) {
      homeWaBtn.href = buildWhatsAppUrl(
        "Hello! I would like to order " + pack.fullName + " (" + priceFormatted + ")."
      );
    }
    var homeImg1 = document.getElementById("home-showcase-img-1");
    if (homeImg1 && pack.image) {
      homeImg1.src = pack.image;
      homeImg1.alt = pack.fullName;
    }

    // Product Detail Page
    var pdpTitle = document.getElementById("pdp-title");
    if (pdpTitle) pdpTitle.textContent = pack.fullName;
    var pdpCrumb = document.getElementById("pdp-breadcrumb-name");
    if (pdpCrumb) pdpCrumb.textContent = pack.fullName;
    var pdpTag = document.getElementById("pdp-tagline");
    if (pdpTag && pack.tagline) pdpTag.textContent = pack.tagline;
    var pdpPrice = document.getElementById("pdp-price-val");
    if (pdpPrice) pdpPrice.textContent = priceFormatted;
    var pdpCompare = document.getElementById("pdp-price-compare");
    if (pdpCompare) {
      if (savings > 0) {
        pdpCompare.innerHTML =
          '<span class="price-mrp">' +
          mrpFormatted +
          '</span><span class="price-save-pill">Save ' +
          formatINR(savings) +
          "</span>";
        pdpCompare.style.display = "inline-flex";
      } else {
        pdpCompare.innerHTML = "";
        pdpCompare.style.display = "none";
      }
    }
    var pdpSize = document.getElementById("pdp-size-pill");
    if (pdpSize) pdpSize.textContent = pack.netWtLabel || pack.size;
    var pdpDesc = document.getElementById("pdp-desc");
    if (pdpDesc && pack.description) pdpDesc.textContent = pack.description;
    var pdpWaLabel = document.getElementById("pdp-whatsapp-label");
    if (pdpWaLabel) pdpWaLabel.textContent = "Order on WhatsApp (" + cfg.contact.whatsappDisplay + ")";

    var qtyValEl = document.getElementById("pdp-qty-value");
    var qty = Math.max(1, parseInt((qtyValEl && qtyValEl.textContent) || "1", 10) || 1);
    var totalAmount = qty * pack.price;
    var totalEl = document.getElementById("pdp-calculated-total");
    if (totalEl) totalEl.textContent = formatINR(totalAmount);
    var pdpWaBtn = document.getElementById("pdp-whatsapp-btn");
    if (pdpWaBtn) {
      pdpWaBtn.href = buildWhatsAppUrl(
        "Hello! I want to order " +
          pack.fullName +
          ".\nQuantity: " +
          qty +
          "\nTotal: " +
          formatINR(totalAmount) +
          "\nPlease assist with order confirmation."
      );
    }

    var stickyName = document.getElementById("sticky-product-name");
    if (stickyName) stickyName.textContent = pack.shortLabel + " (" + pack.size + ")";
    var stickyPrice = document.getElementById("sticky-product-price");
    if (stickyPrice) stickyPrice.textContent = priceFormatted;

    var mainImg = document.getElementById("pdp-main-img");
    if (mainImg && pack.image) {
      mainImg.src = pack.image;
      mainImg.alt = pack.fullName;
      document.querySelectorAll(".pdp-thumb").forEach(function (thumb) {
        var tSrc = thumb.getAttribute("data-src") || "";
        var normalizedPack = pack.image.split("?")[0];
        var normalizedThumb = tSrc.split("?")[0];
        thumb.classList.toggle("is-active", normalizedThumb === normalizedPack);
      });
    }
  }

  function renderProductDbHydration() {
    var cfg = global.SITE_CONFIG;
    if (!cfg) return;

    var homePackGrid = document.getElementById("home-pack-grid");
    if (homePackGrid) {
      homePackGrid.innerHTML = buildPackOptionsHtml(cfg.activePackId);
    }
    var pdpPackGrid = document.getElementById("pdp-pack-grid");
    if (pdpPackGrid) {
      pdpPackGrid.innerHTML = buildPackOptionsHtml(cfg.activePackId);
    }

    // Support URL ?pack=<slug> deep link to pre-select a combo or brush
    try {
      var params = new URLSearchParams(global.location.search || "");
      var urlPack = params.get("pack");
      if (urlPack && Array.isArray(cfg.catalog) && cfg.catalog.some(function (p) { return p.id === urlPack; })) {
        cfg.activePackId = urlPack;
      }
    } catch (e) {}

    var thumbsWrap = document.getElementById("pdp-thumbs");
    if (thumbsWrap && Array.isArray(cfg.product.gallery) && cfg.product.gallery.length > 0) {
      var activePack = cfg.getPack(cfg.activePackId);
      thumbsWrap.innerHTML = cfg.product.gallery
        .map(function (item, idx) {
          var isMatch = activePack && activePack.image ? item.src === activePack.image : idx === 0;
          return (
            '<button type="button" class="pdp-thumb' +
            (isMatch ? " is-active" : "") +
            '" data-src="' +
            escapeHtml(item.src) +
            '" data-alt="' +
            escapeHtml(item.alt) +
            '">' +
            '<img src="' +
            escapeHtml(item.src) +
            '" alt="' +
            escapeHtml(item.alt) +
            '">' +
            "</button>"
          );
        })
        .join("");
    }

    var homeImg2 = document.getElementById("home-showcase-img-2");
    if (homeImg2 && cfg.product.images.boxPackaging) {
      homeImg2.src = cfg.product.images.boxPackaging;
    }

    applySelectedPackUi(cfg.activePackId);

    // If a pre-imported Home gallery still holds duplicate or 50ml placeholder rows, hydrate with 2ml + combo + brush photos
    var galleryGrid = document.querySelector(".gallery-grid");
    if (galleryGrid && Array.isArray(cfg.product.gallery) && cfg.product.gallery.length > 1) {
      var galImgs = Array.prototype.slice.call(galleryGrid.querySelectorAll(".gallery-item img"));
      var uniqueSrcs = {};
      var hasStale50ml = false;
      galImgs.forEach(function (im) {
        var s = im.getAttribute("src") || "";
        var a = im.getAttribute("alt") || "";
        if (/50\s*ml/i.test(a) || /50ml/i.test(s)) hasStale50ml = true;
        if (s) uniqueSrcs[s] = true;
      });
      if ((galImgs.length > 1 && Object.keys(uniqueSrcs).length <= 1) || hasStale50ml) {
        var defaultCaptions = [
          "Pack of 1 (2ml + Brush) — ₹999",
          "Combo of 2 (2 × 2ml + Brush) — ₹1,799",
          "Combo of 3 (3 × 2ml + Brush) — ₹2,499",
          "Bamboo Toothbrush Only — ₹199",
          "2ml Retail Box Packaging",
          "Front Label Close-up"
        ];
        galleryGrid.querySelectorAll(".gallery-item").forEach(function (btn, idx) {
          var gItem = cfg.product.gallery[idx];
          var imgEl = btn.querySelector("img");
          var capEl = btn.querySelector(".gallery-item__caption");
          if (gItem && imgEl) {
            imgEl.src = gItem.src;
            imgEl.alt = gItem.alt;
            if (capEl && defaultCaptions[idx]) {
              capEl.textContent = defaultCaptions[idx];
            }
          }
        });
      }
    }
  }

  function renderTestimonials() {
    var container = document.getElementById("testimonials-grid");
    var banner = document.getElementById("testimonials-sample-banner");
    if (!container) return;

    var tCfg = global.SITE_CONFIG.testimonials;
    var td = global.__THEME_DATA__;
    var hasSsrDbRows =
      td && td.modules && Array.isArray(td.modules["mtc-testimonials"]) && td.modules["mtc-testimonials"].length > 0;

    if (banner) {
      if (tCfg.isSampleData) {
        banner.style.display = "";
      } else {
        banner.style.display = "none";
      }
    }

    if (hasSsrDbRows) {
      var cards = container.querySelectorAll(".testimonial-card");
      cards.forEach(function (card, idx) {
        var rowData = tCfg.items[idx];
        var badge = card.querySelector(".testimonial-card__badge");
        if (badge && (!rowData || !rowData.badge)) {
          badge.style.display = "none";
        }
        var starsEl = card.querySelector(".testimonial-card__stars");
        if (starsEl && rowData && rowData.rating) {
          var count = Math.max(1, Math.min(5, Number(rowData.rating) || 5));
          starsEl.textContent = "★".repeat(count);
          starsEl.setAttribute("aria-label", count + " out of 5 stars");
        }
      });
      return;
    }

    if (container.getAttribute("data-mtc-rendered") === "true") return;
    container.setAttribute("data-mtc-rendered", "true");
    container.innerHTML = tCfg.items
      .map(function (item) {
        var stars = "★".repeat(Math.max(1, Math.min(5, Number(item.rating) || 5)));
        return (
          '<article class="card testimonial-card reveal is-visible">' +
          "  <div>" +
          (item.badge
            ? '<span class="testimonial-card__badge">' + escapeHtml(item.badge) + "</span>"
            : "") +
          '    <div class="testimonial-card__stars" aria-label="' +
          (item.rating || 5) +
          ' out of 5 stars" style="margin:10px 0 8px;">' +
          stars +
          "</div>" +
          '    <h3 class="card__title" style="font-size:1.05rem;">' +
          escapeHtml(item.title) +
          "</h3>" +
          '    <p class="testimonial-card__quote">' +
          escapeHtml(item.quote) +
          "</p>" +
          "  </div>" +
          '  <div class="testimonial-card__author">' +
          "    <strong>" +
          escapeHtml(item.name) +
          "</strong>" +
          "    <span>" +
          escapeHtml(item.location) +
          "</span>" +
          "  </div>" +
          "</article>"
        );
      })
      .join("");
  }

  function renderFaqs() {
    var container = document.getElementById("faq-accordion");
    if (!container) return;

    var existingItems = container.querySelectorAll(".faq-item");
    if (existingItems.length > 0) {
      var hasOpen = container.querySelector(".faq-item.is-open");
      if (!hasOpen) {
        existingItems[0].classList.add("is-open");
      }
      container.querySelectorAll(".faq-item").forEach(function (item) {
        var btn = item.querySelector(".faq-trigger");
        if (btn) {
          btn.setAttribute("aria-expanded", item.classList.contains("is-open") ? "true" : "false");
        }
      });
      return;
    }

    var faqs = global.SITE_CONFIG.faqs;
    container.innerHTML = faqs
      .map(function (faq, idx) {
        var isOpen = idx === 0;
        return (
          '<div class="faq-item' +
          (isOpen ? " is-open" : "") +
          '">' +
          '  <button type="button" class="faq-trigger" aria-expanded="' +
          (isOpen ? "true" : "false") +
          '" aria-controls="faq-panel-' +
          idx +
          '">' +
          "    <span>" +
          escapeHtml(faq.question) +
          "</span>" +
          '    <span class="faq-icon" aria-hidden="true">+</span>' +
          "  </button>" +
          '  <div class="faq-panel" id="faq-panel-' +
          idx +
          '">' +
          '    <div class="faq-panel__inner">' +
          '      <div class="faq-panel__content">' +
          escapeHtml(faq.answer) +
          "</div>" +
          "    </div>" +
          "  </div>" +
          "</div>"
        );
      })
      .join("");
  }

  function renderProductVerifiedSections() {
    var ingContainer = document.getElementById("verified-ingredients-box");
    var dirContainer = document.getElementById("verified-directions-box");
    var cfg = global.SITE_CONFIG;

    if (ingContainer) {
      var ing = cfg.product.verifiedIngredients;
      if (ing.isVerified && ing.items.length > 0) {
        ingContainer.innerHTML =
          '<span class="verified-box__badge">Manufacturer-Verified Ingredients</span>' +
          '<ul class="checklist" style="margin-bottom:0;">' +
          ing.items
            .map(function (item) {
              return (
                '<li><span class="checklist__icon" aria-hidden="true">✓</span><span>' +
                escapeHtml(item) +
                "</span></li>"
              );
            })
            .join("") +
          "</ul>";
      } else {
        ingContainer.innerHTML =
          '<span class="verified-box__badge">Verified Packaging Statement Only</span>' +
          '<h3 style="margin:0 0 8px;font-size:1.1rem;">Formulation Transparency</h3>' +
          '<p style="margin:0 0 10px;color:var(--color-muted);font-size:0.95rem;"><strong>On Product Label:</strong> ' +
          escapeHtml(cfg.product.labelFormulaStatement) +
          ".</p>" +
          '<p style="margin:0;color:var(--color-muted);font-size:0.9rem;">' +
          escapeHtml(ing.note) +
          "</p>";
      }
    }

    if (dirContainer) {
      var dir = cfg.product.verifiedDirections;
      if (dir.isVerified && dir.steps.length > 0) {
        dirContainer.innerHTML =
          '<span class="verified-box__badge">Verified Manufacturer Directions</span>' +
          '<ol style="margin:0;padding-left:20px;display:grid;gap:10px;color:var(--color-navy);font-weight:500;">' +
          dir.steps
            .map(function (step) {
              return "<li>" + escapeHtml(step) + "</li>";
            })
            .join("") +
          "</ol>";
      } else {
        dirContainer.innerHTML =
          '<span class="verified-box__badge">Manufacturer-Verified Label Guidance</span>' +
          '<h3 style="margin:0 0 8px;font-size:1.1rem;">Usage Guidance</h3>' +
          '<p style="margin:0 0 10px;color:var(--color-muted);font-size:0.95rem;"><strong>Printed on Box:</strong> ' +
          escapeHtml(dir.labelGuidance) +
          "</p>" +
          '<p style="margin:0 0 14px;color:var(--color-muted);font-size:0.9rem;">' +
          escapeHtml(dir.note) +
          "</p>" +
          '<a class="btn btn--outline btn--sm" href="' +
          buildWhatsAppUrl("Hello! Please share the manufacturer usage instructions for " + cfg.product.fullName + ".") +
          '" target="_blank" rel="noopener noreferrer">Ask Support on WhatsApp</a>';
      }
    }
  }

  function renderContactConfigDetails() {
    var cfg = global.SITE_CONFIG.contact;
    var personEl = document.getElementById("cfg-contact-person");
    var phoneEl = document.getElementById("cfg-phone-link");
    var waBtnEl = document.getElementById("cfg-whatsapp-btn");
    var emailEl = document.getElementById("cfg-email-link");
    var emailNoteEl = document.getElementById("cfg-email-note");
    var addressEl = document.getElementById("cfg-address-text");
    var hoursEl = document.getElementById("cfg-support-hours");
    var mapWrap = document.getElementById("cfg-map-container");

    var hasDbProduct =
      global.__THEME_DATA__ &&
      Array.isArray(global.__THEME_DATA__.products) &&
      global.__THEME_DATA__.products.length > 0;
    var cf = hasDbProduct ? global.__THEME_DATA__.products[0].customFields || {} : {};

    if (personEl && cf.contact_person) personEl.textContent = cfg.contactPerson;
    if (phoneEl && cf.support_phone) {
      phoneEl.textContent = cfg.phoneDisplay;
      phoneEl.href = "tel:+" + cfg.phoneRaw;
    }
    if (waBtnEl) {
      waBtnEl.href = buildWhatsAppUrl("Hello! I would like to connect with " + global.SITE_CONFIG.brand.name + " customer support.");
    }
    if (emailEl && cf.support_email) {
      emailEl.textContent = cfg.email;
      emailEl.href = "mailto:" + cfg.email;
    }
    if (emailNoteEl && cf.support_email) {
      emailNoteEl.textContent = cfg.emailIsPlaceholder
        ? "Configurable business email placeholder (update in Product Custom Fields)."
        : "Official customer support email.";
    }
    if (addressEl && cf.support_address) {
      addressEl.innerHTML = escapeHtml(cfg.addressLine1) + (cfg.addressLine2 ? "<br>" + escapeHtml(cfg.addressLine2) : "");
    }
    if (hoursEl && cf.support_hours) hoursEl.textContent = cfg.supportHours;

    if (mapWrap && (cf.google_maps_embed_url || cf.google_maps_link_url || cf.support_address)) {
      if (cfg.googleMapsEmbedUrl && cfg.googleMapsEmbedUrl.trim() !== "") {
        mapWrap.innerHTML =
          '<iframe title="Magic Teeth Cleaner Office Location Map" src="' +
          escapeHtml(cfg.googleMapsEmbedUrl) +
          '" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>' +
          '<div class="map-placeholder__bar">' +
          '  <div style="text-align:left;">' +
          '    <strong style="display:block;color:var(--color-navy);">' +
          escapeHtml(global.SITE_CONFIG.brand.companyName) +
          " — Office</strong>" +
          '    <span style="font-size:0.88rem;color:var(--color-muted);">' +
          escapeHtml(cfg.addressFull) +
          "</span>" +
          "  </div>" +
          '  <a class="btn btn--primary btn--sm" href="' +
          escapeHtml(cfg.googleMapsLinkUrl) +
          '" target="_blank" rel="noopener noreferrer">Open in Google Maps</a>' +
          "</div>";
        mapWrap.style.padding = "0";
      }
    }
  }

  global.MTCComponents = {
    escapeHtml: escapeHtml,
    formatINR: formatINR,
    buildWhatsAppUrl: buildWhatsAppUrl,
    syncIcons: syncIcons,
    renderHeader: renderHeader,
    renderFooter: renderFooter,
    renderOverlays: renderOverlays,
    applySelectedPackUi: applySelectedPackUi,
    renderProductDbHydration: renderProductDbHydration,
    renderTestimonials: renderTestimonials,
    renderFaqs: renderFaqs,
    renderProductVerifiedSections: renderProductVerifiedSections,
    renderContactConfigDetails: renderContactConfigDetails
  };
})(window);
