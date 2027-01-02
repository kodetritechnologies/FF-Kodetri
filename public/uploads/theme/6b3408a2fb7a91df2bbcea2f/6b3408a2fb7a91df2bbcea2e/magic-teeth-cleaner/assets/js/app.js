/**
 * Magic Teeth Cleaner – Core Application Logic
 * Shopping Cart (localStorage), Checkout & Razorpay Hook, WhatsApp Order Flow,
 * FAQ Accordion, Before/After Comparison Slider, Product Gallery, DB Inquiry Form
 */
(function (global) {
  "use strict";

  var CART_STORAGE_KEY = "mtc_cart_v1";
  var drawerMode = "cart"; // 'cart' | 'checkout' | 'confirmation'
  var lastOrderRecord = null;
  var toastTimer = null;
  var globalEventsBound = false;
  var storeState = {
    loaded: false,
    isStore: false,
    signedIn: false,
    customer: null,
    cart: null,
    paymentMethods: null
  };

  function isPreviewMode() {
    return Boolean(global.__THEME_DATA__ && global.__THEME_DATA__.preview === true);
  }

  function isRealStore(packId) {
    if (isPreviewMode()) return false;
    var cfg = getCfg();
    var targetPack = cfg && typeof cfg.getPack === "function" ? cfg.getPack(packId) : cfg && cfg.product;
    if (!targetPack || !targetPack.variantId) return false;
    if (storeState.loaded) return Boolean(storeState.isStore);
    return Boolean(cfg.store && cfg.store.enabled);
  }

  function getCfg() {
    return global.SITE_CONFIG;
  }

  function getUI() {
    return global.MTCComponents;
  }

  function getCurrentPage() {
    var pageMarker = document.querySelector("[data-mtc-page]");
    if (pageMarker) {
      var val = String(pageMarker.getAttribute("data-mtc-page") || "").trim();
      if (val) return val;
    }
    var bodyPage = document.body.getAttribute("data-page");
    if (bodyPage) return bodyPage;
    var path = (global.location.pathname || "/").replace(/\/+$/, "").toLowerCase() || "/";
    if (path === "/" || path === "/home") return "home";
    if (path.indexOf("/about") === 0) return "about";
    if (path.indexOf("/product") === 0) return "product";
    if (path.indexOf("/contact") === 0) return "contact";
    if (path.indexOf("/checkout") === 0) return "checkout";
    if (path.indexOf("/cart") === 0) return "cart";
    if (path.indexOf("/account") === 0) return "account";
    return "home";
  }

  /* ------------------ Cart Storage & Store API Sync ------------------ */

  function syncAccountNavUI() {
    var cfg = getCfg();
    var showStoreUi = !isPreviewMode() && (storeState.loaded ? storeState.isStore : Boolean(cfg && cfg.store && cfg.store.enabled));
    var headerLink = document.getElementById("header-account-link");
    var headerLabel = document.getElementById("header-account-label");
    var mobileLink = document.getElementById("mobile-account-link");
    var footerLink = document.getElementById("footer-account-link");

    [headerLink, mobileLink, footerLink].forEach(function (el) {
      if (el) el.hidden = !showStoreUi;
    });

    if (!showStoreUi) return;

    if (storeState.signedIn && storeState.customer) {
      var rawName = String(storeState.customer.name || "Account").trim();
      var firstName = rawName.split(/\s+/)[0] || "Account";
      var initial = rawName.charAt(0).toUpperCase() || "A";
      if (headerLink) {
        headerLink.href = "/account";
        headerLink.classList.add("is-avatar");
        headerLink.title = "My Account (" + rawName + ")";
        headerLink.setAttribute("aria-label", "My Account (" + rawName + ")");
      }
      if (headerLabel) headerLabel.textContent = initial;
      if (mobileLink) {
        mobileLink.href = "/account";
        mobileLink.textContent = "My Account (" + firstName + ")";
      }
    } else {
      var currentTarget = (global.location.pathname || "/") + (global.location.search || "");
      var loginHref = "/account/login?next=" + encodeURIComponent(currentTarget);
      if (headerLink) {
        headerLink.href = loginHref;
        headerLink.classList.remove("is-avatar");
        headerLink.title = "Sign in";
        headerLink.setAttribute("aria-label", "Sign in");
      }
      if (headerLabel) headerLabel.textContent = "Sign in";
      if (mobileLink) {
        mobileLink.href = loginHref;
        mobileLink.textContent = "Sign in / My Orders";
      }
    }
  }

  function applyServerStorePayload(data) {
    if (!data || typeof data !== "object") return;
    storeState.loaded = true;
    storeState.isStore = Boolean(data.isStore);
    storeState.signedIn = Boolean(data.signedIn);
    storeState.customer = data.customer || null;
    storeState.cart = data.cart || null;
    storeState.paymentMethods = data.paymentMethods || null;
    syncAccountNavUI();
    updateCartBadge();
    var drawer = document.getElementById("cart-drawer");
    if (drawer && drawer.classList.contains("is-open")) {
      renderDrawerContent();
    }
  }

  function syncStoreSession() {
    syncAccountNavUI();
    if (isPreviewMode() || typeof global.fetch !== "function") return;
    global
      .fetch("/api/site/cart", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store"
      })
      .then(function (res) {
        return res.json().catch(function () { return null; });
      })
      .then(function (body) {
        if (body && body.ok && body.data) {
          applyServerStorePayload(body.data);
        }
      })
      .catch(function () {
        // Ignore network errors silently
      });
  }

  function serverCartMutate(action, variantId, quantity) {
    return global
      .fetch("/api/site/cart", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: action,
          variantId: variantId,
          quantity: quantity
        })
      })
      .then(function (res) {
        return res
          .json()
          .catch(function () { return null; })
          .then(function (body) {
            if (!res.ok || !body || !body.ok) {
              var msg = (body && body.error && body.error.message) || "Could not update cart.";
              showToast(msg);
              return null;
            }
            applyServerStorePayload(body.data);
            return body.data;
          });
      })
      .catch(function () {
        showToast("Connection error. Please try again.");
        return null;
      });
  }

  function readCart() {
    try {
      var raw = global.localStorage.getItem(CART_STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveCart(items) {
    try {
      global.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      // Ignore storage restrictions
    }
    updateCartBadge();
  }

  function getCartCount() {
    if (isRealStore() && storeState.cart) {
      return Number(storeState.cart.count) || 0;
    }
    return readCart().reduce(function (sum, item) {
      return sum + (Number(item.qty) || 0);
    }, 0);
  }

  function getCartTotals() {
    var cfg = getCfg();
    if (isRealStore() && storeState.cart) {
      var mapped = (Array.isArray(storeState.cart.lines) ? storeState.cart.lines : []).map(function (line) {
        return {
          id: String(line.variant || ""),
          variantId: String(line.variant || ""),
          sku: String(line.sku || ""),
          name: String(line.name || "") + (line.variantName ? " (" + line.variantName + ")" : ""),
          size: cfg.product.size,
          price: Number(line.unitPrice) || cfg.product.price,
          image: line.image || cfg.product.images.bottleMain,
          qty: Number(line.quantity) || 1
        };
      });
      var serverSub = Number(storeState.cart.subtotal) || 0;
      return {
        items: mapped,
        subtotal: serverSub,
        shipping: 0,
        total: serverSub
      };
    }

    var items = readCart();
    var subtotal = items.reduce(function (sum, item) {
      return sum + (Number(item.price) || cfg.product.price) * (Number(item.qty) || 1);
    }, 0);
    var shipping = items.length > 0 ? cfg.shipping.standardFee : 0;
    return {
      items: items,
      subtotal: subtotal,
      shipping: shipping,
      total: subtotal + shipping
    };
  }

  function updateCartBadge() {
    var badge = document.getElementById("header-cart-count");
    if (badge) {
      badge.textContent = String(getCartCount());
    }
  }

  function handleAddToCart(qtyToAdd, triggerEl, packId) {
    var cfg = getCfg();
    var pack = typeof cfg.getPack === "function" ? cfg.getPack(packId) : cfg.product;
    var qty = Math.max(1, Math.min(20, parseInt(qtyToAdd, 10) || 1));
    if (isRealStore(pack.id)) {
      if (triggerEl && triggerEl.tagName === "BUTTON") triggerEl.disabled = true;
      serverCartMutate("add", pack.variantId, qty)
        .then(function (data) {
          if (data) {
            openDrawer("cart");
            showToast("Added " + qty + " × " + pack.fullName + " to your cart.");
          }
        })
        .finally(function () {
          if (triggerEl && triggerEl.tagName === "BUTTON") triggerEl.disabled = false;
        });
      return;
    }

    addProductToCart(qty, false, pack.id);
    openDrawer("cart");
    showToast("Added " + qty + " × " + pack.fullName + " to cart.");
  }

  function handleBuyNow(qtyToAdd, triggerEl, packId) {
    var cfg = getCfg();
    var pack = typeof cfg.getPack === "function" ? cfg.getPack(packId) : cfg.product;
    var qty = Math.max(1, Math.min(20, parseInt(qtyToAdd, 10) || 1));
    if (isRealStore(pack.id)) {
      var prevText = triggerEl ? triggerEl.textContent : "";
      if (triggerEl && triggerEl.tagName === "BUTTON") {
        triggerEl.disabled = true;
        triggerEl.textContent = "Opening Checkout...";
      }
      serverCartMutate("replace", pack.variantId, qty).then(function (data) {
        if (triggerEl && triggerEl.tagName === "BUTTON") {
          triggerEl.disabled = false;
          triggerEl.textContent = prevText;
        }
        if (!data) return;
        if (data.signedIn) {
          global.location.assign("/checkout");
        } else {
          openAuthModal({
            tab: "login",
            redirectTo: "/checkout",
            bannerMsg: "Sign in or create an account to continue to Checkout — your item is saved in your cart."
          });
        }
      });
      return;
    }

    addProductToCart(qty, true, pack.id);
    openDrawer("checkout");
  }

  /* ------------------ Customer Auth Modal (Sign In / Sign Up / Local OTP) ------------------ */

  var authModalState = {
    loaded: false,
    tab: "login",
    step: "form",
    method: "email_password",
    isLocalOtp: false,
    registerFields: [],
    pendingWho: "",
    redirectTo: "",
    bannerMsg: "",
    errorMsg: "",
    infoMsg: "",
    busy: false
  };

  function ensureAuthConfig(force) {
    if ((authModalState.loaded && !force) || isPreviewMode() || typeof global.fetch !== "function") {
      return Promise.resolve(authModalState);
    }
    return global
      .fetch("/api/site/auth", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store"
      })
      .then(function (res) {
        return res.json().catch(function () { return null; });
      })
      .then(function (body) {
        if (body && body.ok && body.data) {
          authModalState.loaded = true;
          authModalState.method = body.data.method || "email_password";
          authModalState.isLocalOtp = Boolean(body.data.isLocalOtp);
          authModalState.registerFields = Array.isArray(body.data.registerFields) ? body.data.registerFields : [];
          if (body.data.signedIn) {
            storeState.signedIn = true;
            storeState.customer = body.data.customer || storeState.customer;
            syncAccountNavUI();
          }
        }
        return authModalState;
      })
      .catch(function () {
        return authModalState;
      });
  }

  function openAuthModal(opts) {
    var options = opts || {};
    if (typeof global.openSiteAuthModal === "function") {
      closeDrawer();
      global.openSiteAuthModal({
        tab: options.tab === "register" ? "register" : "login",
        next: options.redirectTo || "",
        banner: options.bannerMsg || ""
      });
      return;
    }

    authModalState.tab = options.tab === "register" ? "register" : "login";
    authModalState.step = "form";
    authModalState.pendingWho = "";
    authModalState.redirectTo = options.redirectTo || "";
    authModalState.bannerMsg = options.bannerMsg || "";
    authModalState.errorMsg = "";
    authModalState.infoMsg = "";
    authModalState.busy = false;

    closeDrawer();
    renderAuthModal();
    var modal = document.getElementById("mtc-auth-modal");
    var backdrop = document.getElementById("mtc-auth-backdrop");
    if (modal && backdrop) {
      modal.classList.add("is-open");
      backdrop.classList.add("is-open");
      modal.setAttribute("aria-hidden", "false");
      backdrop.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
    }
    ensureAuthConfig(false).then(function () {
      var m = document.getElementById("mtc-auth-modal");
      if (m && m.classList.contains("is-open")) {
        renderAuthModal();
      }
    });
  }

  function closeAuthModal() {
    var modal = document.getElementById("mtc-auth-modal");
    var backdrop = document.getElementById("mtc-auth-backdrop");
    if (modal && backdrop) {
      modal.classList.remove("is-open");
      backdrop.classList.remove("is-open");
      modal.setAttribute("aria-hidden", "true");
      backdrop.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
    }
  }

  function renderExtraRegisterField(UI, field) {
    var id = "mtc-reg-extra-" + UI.escapeHtml(field.key);
    var reqMark = field.required ? " *" : "";
    var reqAttr = field.required ? " required" : "";
    var ph = UI.escapeHtml(field.placeholder || "");
    if (field.type === "textarea") {
      return (
        '<div class="form-group">' +
        '  <label class="form-label" for="' + id + '">' + UI.escapeHtml(field.label) + reqMark + "</label>" +
        '  <textarea class="form-control" id="' + id + '" name="extra_' + UI.escapeHtml(field.key) + '" rows="2" placeholder="' + ph + '"' + reqAttr + "></textarea>" +
        "</div>"
      );
    }
    if (field.type === "select") {
      return (
        '<div class="form-group">' +
        '  <label class="form-label" for="' + id + '">' + UI.escapeHtml(field.label) + reqMark + "</label>" +
        '  <select class="form-control" id="' + id + '" name="extra_' + UI.escapeHtml(field.key) + '"' + reqAttr + ">" +
        '    <option value="">Choose an option</option>' +
        (field.options || [])
          .map(function (o) {
            return '<option value="' + UI.escapeHtml(o) + '">' + UI.escapeHtml(o) + "</option>";
          })
          .join("") +
        "  </select>" +
        "</div>"
      );
    }
    if (field.type === "agree") {
      return (
        '<label class="auth-check">' +
        '  <input type="checkbox" id="' + id + '" name="extra_' + UI.escapeHtml(field.key) + '"' + reqAttr + ">" +
        "  <span>" + UI.escapeHtml(field.label) + reqMark + "</span>" +
        "</label>"
      );
    }
    var inputType = field.type === "phone" ? "tel" : field.type === "number" || field.type === "email" || field.type === "date" ? field.type : "text";
    if (field.type === "radio" || field.type === "checkbox") {
      var multi = field.type === "checkbox";
      return (
        '<div class="form-group">' +
        '  <span class="form-label">' + UI.escapeHtml(field.label) + reqMark + "</span>" +
        '  <div class="auth-choice-list">' +
        (field.options || [])
          .map(function (o, i) {
            return (
              '<label class="auth-check">' +
              '  <input type="' + (multi ? "checkbox" : "radio") + '" name="extra_' + UI.escapeHtml(field.key) + '" value="' + UI.escapeHtml(o) + '"' + (!multi && field.required && i === 0 ? " required" : "") + ">" +
              "  <span>" + UI.escapeHtml(o) + "</span>" +
              "</label>"
            );
          })
          .join("") +
        "  </div>" +
        "</div>"
      );
    }
    return (
      '<div class="form-group">' +
      '  <label class="form-label" for="' + id + '">' + UI.escapeHtml(field.label) + reqMark + "</label>" +
      '  <input class="form-control" id="' + id + '" name="extra_' + UI.escapeHtml(field.key) + '" type="' + inputType + '" placeholder="' + ph + '"' + reqAttr + ">" +
      "</div>"
    );
  }

  function renderAuthModal() {
    var UI = getUI();
    var body = document.getElementById("mtc-auth-body");
    var heading = document.getElementById("auth-modal-heading");
    var tabLogin = document.getElementById("auth-tab-login");
    var tabReg = document.getElementById("auth-tab-register");
    var tabsBar = document.querySelector("#mtc-auth-modal .auth-modal__tabs");
    if (!body || !heading) return;

    var method = authModalState.method || "email_password";
    var isOtpMode = method !== "email_password";
    if (tabsBar) {
      tabsBar.style.display = authModalState.step === "code" || isOtpMode ? "none" : "grid";
    }
    if (tabLogin && tabReg) {
      tabLogin.classList.toggle("is-active", authModalState.tab === "login");
      tabLogin.setAttribute("aria-selected", authModalState.tab === "login" ? "true" : "false");
      tabReg.classList.toggle("is-active", authModalState.tab === "register");
      tabReg.setAttribute("aria-selected", authModalState.tab === "register" ? "true" : "false");
    }
    var alertsHtml = "";
    if (authModalState.bannerMsg) {
      alertsHtml += '<div class="auth-alert auth-alert--info">' + UI.escapeHtml(authModalState.bannerMsg) + "</div>";
    }
    if (authModalState.infoMsg) {
      alertsHtml += '<div class="auth-alert auth-alert--success">' + UI.escapeHtml(authModalState.infoMsg) + "</div>";
    }
    if (authModalState.errorMsg) {
      alertsHtml += '<div class="auth-alert auth-alert--error" role="alert">' + UI.escapeHtml(authModalState.errorMsg) + "</div>";
    }

    if (authModalState.step === "code") {
      heading.textContent = "Verify 6-Digit OTP";
      body.innerHTML =
        alertsHtml +
        '<p style="margin:0 0 12px;color:var(--color-muted);font-size:0.92rem;">' +
        "Enter the 6-digit verification code sent to <strong>" +
        UI.escapeHtml(authModalState.pendingWho) +
        "</strong>." +
        "</p>" +
        (authModalState.isLocalOtp
          ? '<div class="auth-otp-hint">Local Environment OTP: <strong>123456</strong></div>'
          : "") +
        '<form id="mtc-auth-otp-form" novalidate>' +
        '  <div class="form-group">' +
        '    <label class="form-label">6-Digit OTP *</label>' +
        '    <input type="hidden" id="mtc-auth-code" name="code" value="">' +
        '    <div class="auth-otp-boxes" id="mtc-auth-otp-boxes">' +
        '      <input class="auth-otp-box" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" aria-label="Digit 1">' +
        '      <input class="auth-otp-box" type="text" inputmode="numeric" maxlength="6" aria-label="Digit 2">' +
        '      <input class="auth-otp-box" type="text" inputmode="numeric" maxlength="6" aria-label="Digit 3">' +
        '      <input class="auth-otp-box" type="text" inputmode="numeric" maxlength="6" aria-label="Digit 4">' +
        '      <input class="auth-otp-box" type="text" inputmode="numeric" maxlength="6" aria-label="Digit 5">' +
        '      <input class="auth-otp-box" type="text" inputmode="numeric" maxlength="6" aria-label="Digit 6">' +
        "    </div>" +
        "  </div>" +
        '  <button type="submit" class="btn btn--primary btn--lg btn--block" id="mtc-auth-submit"' +
        (authModalState.busy ? " disabled" : "") +
        ">" +
        (authModalState.busy
          ? "Verifying..."
          : authModalState.redirectTo === "/checkout"
            ? "Verify &amp; Continue to Checkout"
            : "Verify &amp; Continue") +
        "</button>" +
        "</form>" +
        '<div class="auth-modal__links">' +
        '  <button type="button" class="auth-link-btn" id="mtc-auth-resend">Resend OTP</button>' +
        '  <button type="button" class="auth-link-btn" id="mtc-auth-change">Use a different ' +
        (method === "mobile_otp" ? "number" : "email") +
        "</button>" +
        "</div>";

      var firstBox = document.querySelector("#mtc-auth-otp-boxes .auth-otp-box");
      if (firstBox) setTimeout(function () { firstBox.focus(); }, 20);
      bindAuthModalFormEvents();
      return;
    }

    if (isOtpMode || authModalState.tab === "login") {
      heading.textContent = isOtpMode ? "Sign In / Register" : "Sign In to Your Account";
      var isMobileOtp = method === "mobile_otp";
      body.innerHTML =
        alertsHtml +
        '<form id="mtc-auth-login-form" novalidate>' +
        '  <div class="form-group">' +
        '    <label class="form-label" for="mtc-login-who">' +
        (isMobileOtp ? "Mobile Number *" : "Email Address *") +
        "</label>" +
        '    <input class="form-control" id="mtc-login-who" name="who" type="' +
        (isMobileOtp ? "tel" : "email") +
        '" autocomplete="' +
        (isMobileOtp ? "tel" : "email") +
        '" placeholder="' +
        (isMobileOtp ? "+91 98765 43210" : "you@example.com") +
        '" value="' +
        UI.escapeHtml(authModalState.pendingWho) +
        '" required>' +
        "  </div>" +
        (method === "email_password"
          ? '<div class="form-group">' +
            '  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
            '    <label class="form-label" for="mtc-login-pass" style="margin-bottom:0;">Password *</label>' +
            '    <a href="/account/forgot-password" style="font-size:0.82rem;color:var(--color-royal);font-weight:700;">Forgot password?</a>' +
            "  </div>" +
            '  <input class="form-control" id="mtc-login-pass" name="password" type="password" autocomplete="current-password" placeholder="Enter your password" required>' +
            "</div>"
          : '<p style="margin:0 0 16px;font-size:0.84rem;color:var(--color-muted);">' +
            (authModalState.isLocalOtp
              ? "First time here? Account is created automatically after verifying OTP (Local OTP: <strong>123456</strong>)."
              : "First time here? Entering your email or mobile number creates your account automatically after OTP.") +
            "</p>") +
        '  <button type="submit" class="btn btn--primary btn--lg btn--block" id="mtc-auth-submit"' +
        (authModalState.busy ? " disabled" : "") +
        ">" +
        (authModalState.busy
          ? "Please wait..."
          : method === "email_password"
            ? authModalState.redirectTo === "/checkout"
              ? "Sign In &amp; Continue to Checkout"
              : "Sign In"
            : "Send 6-Digit OTP") +
        "</button>" +
        "</form>" +
        (!isOtpMode
          ? '<div class="auth-modal__switch">New customer? <button type="button" class="auth-link-btn" data-auth-tab="register">Create an account</button></div>'
          : "");

      bindAuthModalFormEvents();
      return;
    }

    heading.textContent = "Create Customer Account";
    var extraHtml = (authModalState.registerFields || [])
      .map(function (f) {
        return renderExtraRegisterField(UI, f);
      })
      .join("");

    body.innerHTML =
      alertsHtml +
      '<form id="mtc-auth-register-form" novalidate>' +
      '  <div class="form-group">' +
      '    <label class="form-label" for="mtc-reg-name">Full Name *</label>' +
      '    <input class="form-control" id="mtc-reg-name" name="name" type="text" autocomplete="name" placeholder="Enter your full name" required>' +
      "  </div>" +
      (method !== "mobile_otp"
        ? '<div class="form-group">' +
          '  <label class="form-label" for="mtc-reg-email">Email Address *</label>' +
          '  <input class="form-control" id="mtc-reg-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required>' +
          "</div>"
        : "") +
      '  <div class="form-group">' +
      '    <label class="form-label" for="mtc-reg-phone">Mobile Number ' +
      (method === "mobile_otp" ? "*" : '<span style="font-weight:500;color:var(--color-muted);">(with +91)</span>') +
      "</label>" +
      '    <input class="form-control" id="mtc-reg-phone" name="phone" type="tel" autocomplete="tel" placeholder="+91 98765 43210"' +
      (method === "mobile_otp" ? " required" : "") +
      ">" +
      "  </div>" +
      (method === "email_password"
        ? '<div class="form-row-2">' +
          '  <div class="form-group">' +
          '    <label class="form-label" for="mtc-reg-pass">Password *</label>' +
          '    <input class="form-control" id="mtc-reg-pass" name="password" type="password" autocomplete="new-password" placeholder="Min 8 chars" required>' +
          "  </div>" +
          '  <div class="form-group">' +
          '    <label class="form-label" for="mtc-reg-confirm">Confirm Password *</label>' +
          '    <input class="form-control" id="mtc-reg-confirm" name="confirm" type="password" autocomplete="new-password" placeholder="Confirm password" required>' +
          "  </div>" +
          "</div>"
        : "") +
      extraHtml +
      '  <label class="auth-check" style="margin-bottom:16px;">' +
      '    <input type="checkbox" id="mtc-reg-marketing" name="marketing">' +
      "    <span>Send me offers and oral-care updates</span>" +
      "  </label>" +
      '  <button type="submit" class="btn btn--primary btn--lg btn--block" id="mtc-auth-submit"' +
      (authModalState.busy ? " disabled" : "") +
      ">" +
      (authModalState.busy
        ? "Creating Account..."
        : method === "email_password"
          ? authModalState.redirectTo === "/checkout"
            ? "Create Account &amp; Continue to Checkout"
            : "Create Account"
          : "Create Account &amp; Send OTP") +
      "</button>" +
      "</form>" +
      '<div class="auth-modal__switch">Already have an account? <button type="button" class="auth-link-btn" data-auth-tab="login">Sign in instead</button></div>';

    bindAuthModalFormEvents();
  }

  function submitSiteAuth(payload) {
    authModalState.busy = true;
    authModalState.errorMsg = "";
    authModalState.infoMsg = "";
    renderAuthModal();

    return global
      .fetch("/api/site/auth", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
      .then(function (res) {
        return res
          .json()
          .catch(function () { return null; })
          .then(function (body) {
            authModalState.busy = false;
            if (!res.ok || !body || !body.ok) {
              var msg = (body && body.error && body.error.message) || "Authentication failed. Please check your details.";
              if (body && body.error && body.error.details && typeof body.error.details === "object") {
                var firstErr = Object.values(body.error.details)[0];
                if (firstErr) msg = String(firstErr);
              }
              authModalState.errorMsg = msg;
              renderAuthModal();
              return;
            }
            var data = body.data || {};
            if (data.isLocalOtp !== undefined) authModalState.isLocalOtp = Boolean(data.isLocalOtp);
            if (data.method) authModalState.method = data.method;

            if (data.signedIn) {
              applyServerStorePayload(data);
              var target = authModalState.redirectTo;
              closeAuthModal();
              if (target) {
                global.location.assign(target);
              } else {
                var name = (data.customer && data.customer.name) || "";
                showToast("Welcome" + (name ? ", " + name.split(/\s+/)[0] : "") + "!");
              }
              return;
            }

            if (data.step === "code") {
              authModalState.step = "code";
              authModalState.pendingWho = data.who || authModalState.pendingWho;
              authModalState.infoMsg = data.message || "Enter the 6-digit OTP to continue.";
              renderAuthModal();
            }
          });
      })
      .catch(function () {
        authModalState.busy = false;
        authModalState.errorMsg = "Network error. Please try again.";
        renderAuthModal();
      });
  }

  function bindAuthModalFormEvents() {
    var loginForm = document.getElementById("mtc-auth-login-form");
    if (loginForm) {
      loginForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var who = String((document.getElementById("mtc-login-who") || {}).value || "").trim();
        var passEl = document.getElementById("mtc-login-pass");
        var password = passEl ? String(passEl.value || "") : "";
        authModalState.pendingWho = who;
        if (!who) {
          authModalState.errorMsg = authModalState.method === "mobile_otp" ? "Please enter your mobile number." : "Please enter your email address.";
          renderAuthModal();
          return;
        }
        submitSiteAuth({ action: "login", who: who, password: password });
      });
    }

    var otpForm = document.getElementById("mtc-auth-otp-form");
    var otpBoxes = Array.prototype.slice.call(document.querySelectorAll("#mtc-auth-otp-boxes .auth-otp-box"));
    var hiddenCode = document.getElementById("mtc-auth-code");

    function syncBoxesCode(shouldAutoSubmit) {
      var joined = otpBoxes.map(function (b) { return String(b.value || "").replace(/\D/g, "").slice(0, 1); }).join("");
      if (hiddenCode) hiddenCode.value = joined;
      if (shouldAutoSubmit && joined.length === 6) {
        submitSiteAuth({ action: "login", who: authModalState.pendingWho, code: joined });
      }
      return joined;
    }

    otpBoxes.forEach(function (box, idx) {
      box.addEventListener("input", function () {
        var digits = String(box.value || "").replace(/\D/g, "");
        if (digits.length > 1) {
          for (var j = 0; j < digits.length && idx + j < otpBoxes.length; j++) {
            otpBoxes[idx + j].value = digits.charAt(j);
          }
          var nextFocus = Math.min(otpBoxes.length - 1, idx + digits.length);
          otpBoxes[nextFocus].focus();
          syncBoxesCode(true);
          return;
        }
        box.value = digits;
        if (digits && idx < otpBoxes.length - 1) {
          otpBoxes[idx + 1].focus();
        }
        syncBoxesCode(true);
      });
      box.addEventListener("keydown", function (ev) {
        if (ev.key === "Backspace" && !box.value && idx > 0) {
          otpBoxes[idx - 1].value = "";
          otpBoxes[idx - 1].focus();
          syncBoxesCode(false);
        } else if (ev.key === "ArrowLeft" && idx > 0) {
          otpBoxes[idx - 1].focus();
        } else if (ev.key === "ArrowRight" && idx < otpBoxes.length - 1) {
          otpBoxes[idx + 1].focus();
        }
      });
      box.addEventListener("paste", function (ev) {
        ev.preventDefault();
        var pasted = ((ev.clipboardData && ev.clipboardData.getData("text")) || "").replace(/\D/g, "");
        for (var k = 0; k < pasted.length && idx + k < otpBoxes.length; k++) {
          otpBoxes[idx + k].value = pasted.charAt(k);
        }
        otpBoxes[Math.min(otpBoxes.length - 1, idx + pasted.length)].focus();
        syncBoxesCode(true);
      });
    });

    if (otpForm) {
      otpForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var code = syncBoxesCode(false);
        if (!/^\d{6}$/.test(code)) {
          authModalState.errorMsg = "Please enter the valid 6-digit OTP.";
          renderAuthModal();
          return;
        }
        submitSiteAuth({ action: "login", who: authModalState.pendingWho, code: code });
      });
    }

    var resendBtn = document.getElementById("mtc-auth-resend");
    if (resendBtn) {
      resendBtn.addEventListener("click", function () {
        submitSiteAuth({ action: "login", who: authModalState.pendingWho });
      });
    }

    var changeBtn = document.getElementById("mtc-auth-change");
    if (changeBtn) {
      changeBtn.addEventListener("click", function () {
        authModalState.step = "form";
        authModalState.errorMsg = "";
        authModalState.infoMsg = "";
        renderAuthModal();
      });
    }

    var regForm = document.getElementById("mtc-auth-register-form");
    if (regForm) {
      regForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var name = String((document.getElementById("mtc-reg-name") || {}).value || "").trim();
        var emailEl = document.getElementById("mtc-reg-email");
        var email = emailEl ? String(emailEl.value || "").trim() : "";
        var phoneEl = document.getElementById("mtc-reg-phone");
        var phone = phoneEl ? String(phoneEl.value || "").trim() : "";
        var passEl = document.getElementById("mtc-reg-pass");
        var confEl = document.getElementById("mtc-reg-confirm");
        var marketingEl = document.getElementById("mtc-reg-marketing");
        var extra = {};
        (authModalState.registerFields || []).forEach(function (field) {
          var fieldName = "extra_" + field.key;
          if (field.type === "agree") {
            var cb = regForm.querySelector('[name="' + fieldName + '"]');
            extra[field.key] = Boolean(cb && cb.checked);
          } else if (field.type === "checkbox") {
            extra[field.key] = Array.prototype.slice
              .call(regForm.querySelectorAll('[name="' + fieldName + '"]:checked'))
              .map(function (c) { return c.value; });
          } else if (field.type === "radio") {
            var rad = regForm.querySelector('[name="' + fieldName + '"]:checked');
            extra[field.key] = rad ? rad.value : "";
          } else {
            var inp = regForm.querySelector('[name="' + fieldName + '"]');
            extra[field.key] = inp ? inp.value : "";
          }
        });
        authModalState.pendingWho = authModalState.method === "mobile_otp" ? phone : email;
        submitSiteAuth({
          action: "register",
          name: name,
          email: email,
          phone: phone,
          password: passEl ? String(passEl.value || "") : "",
          confirm: confEl ? String(confEl.value || "") : "",
          marketing: Boolean(marketingEl && marketingEl.checked),
          extra: extra
        });
      });
    }
  }

  function addProductToCart(qtyToAdd, replaceQty, packId) {
    var cfg = getCfg();
    var pack = typeof cfg.getPack === "function" ? cfg.getPack(packId) : cfg.product;
    var qty = Math.max(1, Math.min(20, parseInt(qtyToAdd, 10) || 1));
    var cart = readCart();
    var existing = cart.find(function (item) {
      return item.id === pack.id;
    });

    if (existing) {
      existing.qty = replaceQty ? qty : Math.min(20, existing.qty + qty);
      existing.price = pack.price;
      existing.image = pack.image;
      existing.name = pack.fullName;
      existing.size = pack.size;
    } else {
      cart.push({
        id: pack.id,
        sku: pack.sku,
        name: pack.fullName,
        size: pack.size,
        price: pack.price,
        image: pack.image,
        qty: qty
      });
    }

    saveCart(cart);
    return cart;
  }

  function setItemQty(productId, newQty) {
    if (isRealStore()) {
      serverCartMutate("set", productId, Math.max(0, parseInt(newQty, 10) || 0));
      return;
    }
    var cart = readCart();
    if (newQty <= 0) {
      cart = cart.filter(function (i) {
        return i.id !== productId;
      });
    } else {
      cart = cart.map(function (i) {
        if (i.id === productId) {
          i.qty = Math.min(20, newQty);
        }
        return i;
      });
    }
    saveCart(cart);
    renderDrawerContent();
  }

  /* ------------------ Toast ------------------ */

  function showToast(message) {
    var toast = document.getElementById("site-toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 3200);
  }

  /* ------------------ Drawer Control & Rendering ------------------ */

  function openDrawer(mode) {
    drawerMode = mode || "cart";
    renderDrawerContent();
    var drawer = document.getElementById("cart-drawer");
    var backdrop = document.getElementById("drawer-backdrop");
    if (drawer && backdrop) {
      drawer.classList.add("is-open");
      backdrop.classList.add("is-open");
      drawer.setAttribute("aria-hidden", "false");
      backdrop.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
    }
  }

  function closeDrawer() {
    var drawer = document.getElementById("cart-drawer");
    var backdrop = document.getElementById("drawer-backdrop");
    if (drawer && backdrop) {
      drawer.classList.remove("is-open");
      backdrop.classList.remove("is-open");
      drawer.setAttribute("aria-hidden", "true");
      backdrop.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
    }
  }

  function buildWhatsAppCartMessage(totals, customer) {
    var cfg = getCfg();
    var UI = getUI();
    var lines = [
      "Hello " + cfg.brand.name + " Team,",
      "I would like to place an order:",
      ""
    ];
    totals.items.forEach(function (item) {
      lines.push(
        "• " +
          item.name +
          " × " +
          item.qty +
          " (" +
          UI.formatINR(item.price) +
          " each) = " +
          UI.formatINR(item.price * item.qty)
      );
    });
    lines.push("");
    lines.push("Total Payable: " + UI.formatINR(totals.total));

    if (customer) {
      lines.push("");
      lines.push("Order ID: " + customer.orderId);
      lines.push("Name: " + customer.fullName);
      lines.push("Phone: " + customer.phone);
      lines.push("Email: " + customer.email);
      lines.push("Address: " + customer.address + ", " + customer.cityState + " - " + customer.pinCode);
      lines.push("Payment Preference: " + customer.paymentLabel);
    }

    lines.push("");
    lines.push("Please confirm availability and dispatch details.");
    return lines.join("\n");
  }

  function renderDrawerContent() {
    var UI = getUI();
    var cfg = getCfg();
    var heading = document.getElementById("drawer-heading");
    var body = document.getElementById("cart-drawer-body");
    var footer = document.getElementById("cart-drawer-footer");
    if (!body || !footer || !heading) return;

    var totals = getCartTotals();

    if (drawerMode === "confirmation" && lastOrderRecord) {
      heading.textContent = "Order Confirmed";
      var waOrderLink = UI.buildWhatsAppUrl(
        buildWhatsAppCartMessage(lastOrderRecord.totals, lastOrderRecord)
      );

      body.innerHTML =
        '<div class="order-confirm-box">' +
        '  <div class="order-confirm-icon">' +
        '    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' +
        "  </div>" +
        '  <h3 style="margin:0 0 6px;font-size:1.25rem;">Thank You, ' +
        UI.escapeHtml(lastOrderRecord.fullName) +
        "!</h3>" +
        '  <p style="margin:0;color:var(--color-muted);font-size:0.92rem;">Your order request has been recorded. Send it directly to our WhatsApp desk for rapid dispatch confirmation.</p>' +
        '  <div class="order-receipt">' +
        '    <div class="summary-row"><span>Order Reference</span><strong>' +
        UI.escapeHtml(lastOrderRecord.orderId) +
        "</strong></div>" +
        '    <div class="summary-row"><span>Item</span><strong>' +
        UI.escapeHtml(lastOrderRecord.totals.items[0].name) +
        " × " +
        lastOrderRecord.totals.items[0].qty +
        "</strong></div>" +
        '    <div class="summary-row"><span>Payment Mode</span><strong>' +
        UI.escapeHtml(lastOrderRecord.paymentLabel) +
        "</strong></div>" +
        '    <div class="summary-row"><span>Delivery To</span><strong>' +
        UI.escapeHtml(lastOrderRecord.cityState) +
        " - " +
        UI.escapeHtml(lastOrderRecord.pinCode) +
        "</strong></div>" +
        '    <div class="summary-row summary-row--total"><span>Total Amount</span><span>' +
        UI.formatINR(lastOrderRecord.totals.total) +
        "</span></div>" +
        "  </div>" +
        '  <div style="display:grid;gap:10px;">' +
        '    <a class="btn btn--green btn--block" href="' +
        waOrderLink +
        '" target="_blank" rel="noopener noreferrer">Send Order on WhatsApp</a>' +
        '    <button type="button" class="btn btn--outline btn--block" id="drawer-print-btn">Print / Save Receipt</button>' +
        "  </div>" +
        "</div>";

      footer.innerHTML =
        '<button type="button" class="btn btn--primary btn--block" id="drawer-continue-btn">Continue Shopping</button>';

      var printBtn = document.getElementById("drawer-print-btn");
      if (printBtn) {
        printBtn.addEventListener("click", function () {
          global.print();
        });
      }
      var contBtn = document.getElementById("drawer-continue-btn");
      if (contBtn) {
        contBtn.addEventListener("click", closeDrawer);
      }
      return;
    }

    if (drawerMode === "checkout") {
      if (totals.items.length === 0) {
        drawerMode = "cart";
      } else {
        heading.textContent = "Checkout & Delivery";
        var rzReady = cfg.payment.razorpay.enabled;

        body.innerHTML =
          '<div style="padding:12px 14px;border-radius:14px;background:var(--color-surface);border:1px solid var(--color-border);margin-bottom:16px;">' +
          '  <div class="summary-row" style="margin-bottom:4px;"><span>' +
          UI.escapeHtml(totals.items[0].name) +
          " × " +
          totals.items[0].qty +
          "</span><strong>" +
          UI.formatINR(totals.subtotal) +
          "</strong></div>" +
          '  <div class="summary-row" style="margin-bottom:0;"><span>Shipping</span><strong style="color:var(--color-green);">' +
          (totals.shipping === 0 ? "Free" : UI.formatINR(totals.shipping)) +
          "</strong></div>" +
          "</div>" +
          '<form id="checkout-form" novalidate>' +
          '  <div class="form-group">' +
          '    <label class="form-label" for="co-name">Full Name *</label>' +
          '    <input class="form-control" id="co-name" name="fullName" type="text" placeholder="Enter your full name" required>' +
          '    <p class="form-error" id="err-co-name" hidden></p>' +
          "  </div>" +
          '  <div class="form-row-2">' +
          '    <div class="form-group">' +
          '      <label class="form-label" for="co-phone">Phone Number *</label>' +
          '      <input class="form-control" id="co-phone" name="phone" type="tel" placeholder="10-digit mobile number" required>' +
          '      <p class="form-error" id="err-co-phone" hidden></p>' +
          "    </div>" +
          '    <div class="form-group">' +
          '      <label class="form-label" for="co-email">Email Address *</label>' +
          '      <input class="form-control" id="co-email" name="email" type="email" placeholder="you@example.com" required>' +
          '      <p class="form-error" id="err-co-email" hidden></p>' +
          "    </div>" +
          "  </div>" +
          '  <div class="form-group">' +
          '    <label class="form-label" for="co-address">Delivery Address *</label>' +
          '    <textarea class="form-control" id="co-address" name="address" rows="2" placeholder="House/Flat No., Street, Landmark" required></textarea>' +
          '    <p class="form-error" id="err-co-address" hidden></p>' +
          "  </div>" +
          '  <div class="form-row-2">' +
          '    <div class="form-group">' +
          '      <label class="form-label" for="co-city">City &amp; State *</label>' +
          '      <input class="form-control" id="co-city" name="cityState" type="text" placeholder="e.g., Indore, MP" required>' +
          '      <p class="form-error" id="err-co-city" hidden></p>' +
          "    </div>" +
          '    <div class="form-group">' +
          '      <label class="form-label" for="co-pin">PIN Code *</label>' +
          '      <input class="form-control" id="co-pin" name="pinCode" type="text" maxlength="6" placeholder="6-digit PIN" required>' +
          '      <p class="form-error" id="err-co-pin" hidden></p>' +
          "    </div>" +
          "  </div>" +
          '  <div class="form-group">' +
          '    <span class="form-label">Payment Method</span>' +
          '    <label class="payment-option is-selected">' +
          '      <input type="radio" name="paymentMethod" value="cod" checked>' +
          '      <div><strong>Cash on Delivery (COD)</strong><div style="font-size:0.8rem;color:var(--color-muted);">Pay in cash or UPI upon doorstep delivery.</div></div>' +
          "    </label>" +
          '    <label class="payment-option">' +
          '      <input type="radio" name="paymentMethod" value="whatsapp">' +
          '      <div><strong>WhatsApp Assisted Order</strong><div style="font-size:0.8rem;color:var(--color-muted);">Confirm directly with our Alpha Lifestyle team on WhatsApp.</div></div>' +
          "    </label>" +
          '    <label class="payment-option">' +
          '      <input type="radio" name="paymentMethod" value="razorpay">' +
          '      <div><strong>Online Payment (Razorpay)</strong><div style="font-size:0.8rem;color:var(--color-muted);">' +
          (rzReady
            ? "Pay securely via UPI, Cards, or NetBanking."
            : "Configurable gateway slot (activate Key ID in Product Custom Fields).") +
          "</div></div>" +
          "    </label>" +
          '    <p class="form-error" id="err-co-payment" hidden></p>' +
          "  </div>" +
          "</form>";

        footer.innerHTML =
          '<div class="summary-row summary-row--total" style="margin-top:0;padding-top:0;border-top:0;margin-bottom:14px;">' +
          "  <span>Total Payable</span><span>" +
          UI.formatINR(totals.total) +
          "</span>" +
          "</div>" +
          '<div style="display:grid;gap:10px;">' +
          '  <button type="submit" form="checkout-form" class="btn btn--primary btn--block">Confirm &amp; Place Order</button>' +
          '  <button type="button" class="btn btn--outline btn--sm btn--block" id="back-to-cart-btn">Back to Cart</button>' +
          "</div>";

        bindCheckoutEvents(totals);
        return;
      }
    }

    /* Default: Cart View */
    heading.textContent = "Your Shopping Cart (" + getCartCount() + ")";
    if (totals.items.length === 0) {
      var activePack = typeof cfg.getPack === "function" ? cfg.getPack() : cfg.product;
      body.innerHTML =
        '<div style="text-align:center;padding:36px 12px;">' +
        '  <img src="' +
        UI.escapeHtml(activePack.image || cfg.product.images.bottleMain) +
        '" alt="' +
        UI.escapeHtml(activePack.fullName) +
        '" style="width:120px;height:150px;object-fit:cover;border-radius:18px;margin:0 auto 18px;border:1px solid var(--color-border);">' +
        '  <h3 style="margin:0 0 8px;">Your Cart is Empty</h3>' +
        '  <p style="margin:0 0 20px;color:var(--color-muted);font-size:0.94rem;">Add ' +
        UI.escapeHtml(activePack.fullName) +
        " (" +
        UI.formatINR(activePack.price) +
        ") to start your order.</p>" +
        '  <button type="button" class="btn btn--primary" id="empty-quick-add">Add to Cart — ' +
        UI.formatINR(activePack.price) +
        "</button>" +
        "</div>";

      footer.innerHTML =
        '<a class="btn btn--outline btn--block" href="/product">View Product Details &amp; Combos</a>';

      var quickAdd = document.getElementById("empty-quick-add");
      if (quickAdd) {
        quickAdd.addEventListener("click", function () {
          handleAddToCart(1, quickAdd, activePack.id);
        });
      }
      return;
    }

    body.innerHTML = totals.items
      .map(function (item) {
        var lineTotal = item.price * item.qty;
        return (
          '<div class="cart-item">' +
          '  <img class="cart-item__img" src="' +
          UI.escapeHtml(item.image) +
          '" alt="' +
          UI.escapeHtml(item.name) +
          '">' +
          '  <div class="cart-item__info">' +
          '    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
          '      <h3 class="cart-item__title">' +
          UI.escapeHtml(item.name) +
          "</h3>" +
          '      <button type="button" class="icon-close" style="width:28px;height:28px;font-size:0.95rem;" data-remove-id="' +
          UI.escapeHtml(item.id) +
          '" aria-label="Remove item">&times;</button>' +
          "    </div>" +
          '    <div class="cart-item__meta">Size: ' +
          UI.escapeHtml(item.size) +
          " • MRP " +
          UI.formatINR(item.price) +
          "</div>" +
          '    <div class="cart-item__bottom">' +
          '      <div class="qty-control" style="transform:scale(0.92);transform-origin:left center;">' +
          '        <button type="button" class="qty-btn" data-qty-step="-1" data-item-id="' +
          UI.escapeHtml(item.id) +
          '" aria-label="Decrease quantity">−</button>' +
          '        <span class="qty-value">' +
          item.qty +
          "</span>" +
          '        <button type="button" class="qty-btn" data-qty-step="1" data-item-id="' +
          UI.escapeHtml(item.id) +
          '" aria-label="Increase quantity">+</button>' +
          "      </div>" +
          '      <strong style="color:var(--color-royal);">' +
          UI.formatINR(lineTotal) +
          "</strong>" +
          "    </div>" +
          "  </div>" +
          "</div>"
        );
      })
      .join("");

    var waCartLink = UI.buildWhatsAppUrl(buildWhatsAppCartMessage(totals, null));
    var storeActive = isRealStore();
    var pmLabels = [];
    if (storeActive && storeState.paymentMethods) {
      if (storeState.paymentMethods.cod) pmLabels.push("Cash on Delivery");
      if (Array.isArray(storeState.paymentMethods.online)) {
        storeState.paymentMethods.online.forEach(function (g) {
          var map = { razorpay: "Razorpay", phonepe: "PhonePe", stripe: "Stripe", paypal: "PayPal" };
          pmLabels.push(map[g] || g);
        });
      }
    }

    footer.innerHTML = storeActive
      ? '<div class="summary-row"><span>Subtotal</span><span>' +
        UI.formatINR(totals.subtotal) +
        "</span></div>" +
        '<div class="summary-row"><span>Shipping &amp; Tax</span><span style="color:var(--color-muted);">Calculated at Checkout</span></div>' +
        '<div class="summary-row summary-row--total"><span>Estimated Total</span><span>' +
        UI.formatINR(totals.total) +
        "</span></div>" +
        (pmLabels.length
          ? '<p style="margin:6px 0 0;font-size:0.78rem;color:var(--color-green-dark);font-weight:600;">Available: ' +
            UI.escapeHtml(pmLabels.join(" • ")) +
            "</p>"
          : "") +
        (!storeState.signedIn
          ? '<p style="margin:6px 0 0;font-size:0.78rem;color:var(--color-muted);">You will be prompted to sign in at Checkout (your cart stays saved).</p>'
          : "") +
        '<div style="display:grid;gap:10px;margin-top:14px;">' +
        '  <a class="btn btn--primary btn--block" id="drawer-checkout-btn" href="/checkout">' +
        (storeState.signedIn ? "Proceed to Checkout" : "Sign in &amp; Proceed to Checkout") +
        "</a>" +
        '  <a class="btn btn--outline btn--sm btn--block" href="/cart">View Cart &amp; Coupons</a>' +
        '  <a class="btn btn--green btn--block" href="' +
        waCartLink +
        '" target="_blank" rel="noopener noreferrer">Order via WhatsApp</a>' +
        "</div>"
      : '<div class="summary-row"><span>Subtotal</span><span>' +
        UI.formatINR(totals.subtotal) +
        "</span></div>" +
        '<div class="summary-row"><span>Shipping</span><span style="color:var(--color-green);font-weight:700;">' +
        (totals.shipping === 0 ? "Free" : UI.formatINR(totals.shipping)) +
        "</span></div>" +
        '<div class="summary-row summary-row--total"><span>Estimated Total</span><span>' +
        UI.formatINR(totals.total) +
        "</span></div>" +
        '<div style="display:grid;gap:10px;margin-top:14px;">' +
        '  <button type="button" class="btn btn--primary btn--block" id="proceed-checkout-btn">Proceed to Checkout</button>' +
        '  <a class="btn btn--green btn--block" href="' +
        waCartLink +
        '" target="_blank" rel="noopener noreferrer">Order via WhatsApp</a>' +
        "</div>";

    body.querySelectorAll("[data-qty-step]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var step = parseInt(btn.getAttribute("data-qty-step"), 10);
        var id = btn.getAttribute("data-item-id");
        var current = totals.items.find(function (x) {
          return x.id === id;
        });
        if (current) {
          setItemQty(id, current.qty + step);
        }
      });
    });

    body.querySelectorAll("[data-remove-id]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-remove-id");
        setItemQty(id, 0);
        showToast("Item removed from cart.");
      });
    });

    var proceedBtn = document.getElementById("proceed-checkout-btn");
    if (proceedBtn) {
      proceedBtn.addEventListener("click", function () {
        openDrawer("checkout");
      });
    }

    var drawerCheckoutLink = document.getElementById("drawer-checkout-btn");
    if (drawerCheckoutLink) {
      drawerCheckoutLink.addEventListener("click", function (e) {
        if (!storeState.signedIn) {
          e.preventDefault();
          openAuthModal({
            tab: "login",
            redirectTo: "/checkout",
            bannerMsg: "Sign in or create an account to continue to Checkout — your cart stays saved."
          });
        }
      });
    }
  }

  function bindCheckoutEvents(totals) {
    var cfg = getCfg();
    var form = document.getElementById("checkout-form");
    var backBtn = document.getElementById("back-to-cart-btn");

    if (backBtn) {
      backBtn.addEventListener("click", function () {
        openDrawer("cart");
      });
    }

    if (!form) return;

    form.querySelectorAll('input[name="paymentMethod"]').forEach(function (radio) {
      radio.addEventListener("change", function () {
        form.querySelectorAll(".payment-option").forEach(function (opt) {
          opt.classList.remove("is-selected");
        });
        radio.closest(".payment-option").classList.add("is-selected");
        var payErr = document.getElementById("err-co-payment");
        if (payErr) payErr.hidden = true;
      });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();

      var nameEl = document.getElementById("co-name");
      var phoneEl = document.getElementById("co-phone");
      var emailEl = document.getElementById("co-email");
      var addrEl = document.getElementById("co-address");
      var cityEl = document.getElementById("co-city");
      var pinEl = document.getElementById("co-pin");
      var payChecked = form.querySelector('input[name="paymentMethod"]:checked');
      var payVal = payChecked ? payChecked.value : "cod";

      var isValid = true;
      function setErr(inputEl, errId, msg) {
        var errEl = document.getElementById(errId);
        if (msg) {
          isValid = false;
          if (inputEl) inputEl.classList.add("is-invalid");
          if (errEl) {
            errEl.textContent = msg;
            errEl.hidden = false;
          }
        } else {
          if (inputEl) inputEl.classList.remove("is-invalid");
          if (errEl) {
            errEl.textContent = "";
            errEl.hidden = true;
          }
        }
      }

      var cleanName = nameEl.value.trim();
      var cleanPhone = phoneEl.value.replace(/[\s\-+]/g, "");
      if (cleanPhone.length === 12 && cleanPhone.indexOf("91") === 0) {
        cleanPhone = cleanPhone.slice(2);
      }
      var cleanEmail = emailEl.value.trim();
      var cleanAddr = addrEl.value.trim();
      var cleanCity = cityEl.value.trim();
      var cleanPin = pinEl.value.trim();

      setErr(nameEl, "err-co-name", cleanName.length < 2 ? "Please enter your full name." : "");
      setErr(phoneEl, "err-co-phone", !/^[6-9]\d{9}$/.test(cleanPhone) ? "Enter a valid 10-digit mobile number." : "");
      setErr(emailEl, "err-co-email", !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ? "Enter a valid email address." : "");
      setErr(addrEl, "err-co-address", cleanAddr.length < 6 ? "Please enter your complete delivery address." : "");
      setErr(cityEl, "err-co-city", cleanCity.length < 2 ? "Please enter your city and state." : "");
      setErr(pinEl, "err-co-pin", !/^\d{6}$/.test(cleanPin) ? "Enter a valid 6-digit PIN code." : "");

      if (!isValid) return;

      if (payVal === "razorpay") {
        if (cfg.payment.razorpay.enabled && typeof global.Razorpay === "function") {
          var rzOptions = {
            key: cfg.payment.razorpay.keyId,
            amount: totals.total * 100,
            currency: cfg.product.currencyCode,
            name: cfg.payment.razorpay.merchantName,
            description: cfg.payment.razorpay.description,
            prefill: {
              name: cleanName,
              email: cleanEmail,
              contact: cleanPhone
            },
            theme: { color: cfg.payment.razorpay.themeColor },
            handler: function (response) {
              finalizeOrder("Online Payment (Razorpay: " + response.razorpay_payment_id + ")");
            }
          };
          var rzp = new global.Razorpay(rzOptions);
          rzp.open();
          return;
        } else {
          var payErrEl = document.getElementById("err-co-payment");
          if (payErrEl) {
            payErrEl.textContent =
              "Razorpay Key ID is not activated yet. Please choose Cash on Delivery or WhatsApp Assisted Order to continue.";
            payErrEl.hidden = false;
          }
          return;
        }
      }

      var labelMap = {
        cod: "Cash on Delivery",
        whatsapp: "WhatsApp Assisted Order"
      };
      finalizeOrder(labelMap[payVal] || "Cash on Delivery");

      function finalizeOrder(paymentLabel) {
        var orderId = "MTC-" + String(Date.now()).slice(-6);
        lastOrderRecord = {
          orderId: orderId,
          fullName: cleanName,
          phone: cleanPhone,
          email: cleanEmail,
          address: cleanAddr,
          cityState: cleanCity,
          pinCode: cleanPin,
          paymentLabel: paymentLabel,
          totals: totals
        };
        saveCart([]);
        openDrawer("confirmation");
        showToast("Order " + orderId + " confirmed!");
      }
    });
  }

  /* ------------------ Global UI Initializers ------------------ */

  function initHeaderInteractions() {
    var navbar = document.getElementById("main-navbar");
    var menuToggle = document.getElementById("mobile-menu-toggle");
    var mobilePanel = document.getElementById("mobile-nav-panel");
    var openCartBtn = document.getElementById("open-cart-btn");
    var closeCartBtn = document.getElementById("close-cart-btn");
    var backdrop = document.getElementById("drawer-backdrop");
    var closeAuthBtn = document.getElementById("close-auth-btn");
    var authBackdrop = document.getElementById("mtc-auth-backdrop");

    if (closeAuthBtn && !closeAuthBtn.dataset.mtcBound) {
      closeAuthBtn.dataset.mtcBound = "1";
      closeAuthBtn.addEventListener("click", closeAuthModal);
    }
    if (authBackdrop && !authBackdrop.dataset.mtcBound) {
      authBackdrop.dataset.mtcBound = "1";
      authBackdrop.addEventListener("click", closeAuthModal);
    }

    if (menuToggle && mobilePanel && !menuToggle.dataset.mtcBound) {
      menuToggle.dataset.mtcBound = "1";
      menuToggle.addEventListener("click", function () {
        var open = mobilePanel.classList.toggle("is-open");
        menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }

    if (openCartBtn && !openCartBtn.dataset.mtcBound) {
      openCartBtn.dataset.mtcBound = "1";
      openCartBtn.addEventListener("click", function () {
        openDrawer("cart");
      });
    }

    if (closeCartBtn && !closeCartBtn.dataset.mtcBound) {
      closeCartBtn.dataset.mtcBound = "1";
      closeCartBtn.addEventListener("click", closeDrawer);
    }
    if (backdrop && !backdrop.dataset.mtcBound) {
      backdrop.dataset.mtcBound = "1";
      backdrop.addEventListener("click", closeDrawer);
    }

    if (!globalEventsBound) {
      globalEventsBound = true;

      global.addEventListener(
        "scroll",
        function () {
          var nav = document.getElementById("main-navbar");
          if (nav) {
            nav.classList.toggle("is-scrolled", global.scrollY > 16);
          }
        },
        { passive: true }
      );

      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
          closeDrawer();
          closeAuthModal();
          closeLightbox();
        }
      });

      document.addEventListener("click", function (e) {
        var authTabBtn = e.target.closest("[data-auth-tab]");
        if (authTabBtn) {
          e.preventDefault();
          authModalState.tab = authTabBtn.getAttribute("data-auth-tab") === "register" ? "register" : "login";
          authModalState.step = "form";
          authModalState.errorMsg = "";
          authModalState.infoMsg = "";
          renderAuthModal();
          return;
        }

        var acctTrigger = e.target.closest("#header-account-link, #mobile-account-link");
        if (acctTrigger && isRealStore() && !storeState.signedIn) {
          e.preventDefault();
          var panel = document.getElementById("mobile-nav-panel");
          var toggle = document.getElementById("mobile-menu-toggle");
          if (panel && panel.classList.contains("is-open")) {
            panel.classList.remove("is-open");
            if (toggle) toggle.setAttribute("aria-expanded", "false");
          }
          openAuthModal({ tab: "login", redirectTo: "" });
          return;
        }
        var faqBtn = e.target.closest("#faq-accordion .faq-trigger");
        if (faqBtn) {
          var item = faqBtn.closest(".faq-item");
          if (item) {
            var isOpen = item.classList.contains("is-open");
            item.classList.toggle("is-open", !isOpen);
            faqBtn.setAttribute("aria-expanded", isOpen ? "false" : "true");
          }
          return;
        }

        var galleryBtn = e.target.closest(".gallery-item, [data-lightbox-src]");
        if (galleryBtn) {
          var imgChild = galleryBtn.querySelector("img");
          var capChild = galleryBtn.querySelector(".gallery-item__caption");
          var lbSrc =
            (imgChild ? imgChild.getAttribute("src") : "") ||
            galleryBtn.getAttribute("data-src") ||
            galleryBtn.getAttribute("data-lightbox-src");
          var lbAlt =
            galleryBtn.getAttribute("data-lightbox-alt") ||
            galleryBtn.getAttribute("data-alt") ||
            (capChild && capChild.textContent ? capChild.textContent.trim() : "") ||
            (imgChild ? imgChild.getAttribute("alt") : "");
          if (lbSrc) {
            openLightbox(lbSrc, lbAlt);
          }
          return;
        }

        var trigger = e.target.closest("[data-action]");
        if (trigger) {
          var action = trigger.getAttribute("data-action");
          var explicitPack = trigger.getAttribute("data-pack-id") || "";
          if (action === "quick-add-cart") {
            e.preventDefault();
            handleAddToCart(1, trigger, explicitPack);
          } else if (action === "quick-buy-now") {
            e.preventDefault();
            handleBuyNow(1, trigger, explicitPack);
          }
          return;
        }

        var packBtn = e.target.closest("[data-select-pack]");
        if (packBtn) {
          e.preventDefault();
          var pickedId = packBtn.getAttribute("data-select-pack");
          var uiHelper = getUI();
          if (uiHelper && typeof uiHelper.applySelectedPackUi === "function") {
            uiHelper.applySelectedPackUi(pickedId);
          }
          return;
        }

        var pdpThumb = e.target.closest("#pdp-thumbs .pdp-thumb");
        if (pdpThumb) {
          document.querySelectorAll("#pdp-thumbs .pdp-thumb").forEach(function (t) {
            t.classList.remove("is-active");
          });
          pdpThumb.classList.add("is-active");
          var imgChildThumb = pdpThumb.querySelector("img");
          var srcThumb = pdpThumb.getAttribute("data-src") || (imgChildThumb ? imgChildThumb.getAttribute("src") : "");
          var altThumb = pdpThumb.getAttribute("data-alt") || (imgChildThumb ? imgChildThumb.getAttribute("alt") : "");
          var mainEl = document.getElementById("pdp-main-img");
          if (mainEl && srcThumb) {
            mainEl.src = srcThumb;
            mainEl.alt = altThumb || getCfg().product.fullName;
          }
        }
      });
    }

    if (navbar) {
      navbar.classList.toggle("is-scrolled", global.scrollY > 16);
    }
  }

  function initBeforeAfterSlider() {
    var range = document.getElementById("smile-compare-range");
    var viewport = document.getElementById("smile-compare-viewport");
    if (!range || !viewport || range.dataset.mtcBound) return;
    range.dataset.mtcBound = "1";

    function updateSplit(val) {
      viewport.style.setProperty("--split", val + "%");
    }

    updateSplit(range.value);
    range.addEventListener("input", function () {
      updateSplit(range.value);
    });
  }

  /* ------------------ Lightbox ------------------ */

  function openLightbox(src, alt) {
    var lb = document.getElementById("gallery-lightbox");
    var img = document.getElementById("lightbox-image");
    var cap = document.getElementById("lightbox-caption");
    if (!lb || !img) return;
    img.src = src;
    img.alt = alt || "";
    if (cap) cap.textContent = alt || "";
    lb.classList.add("is-open");
    lb.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    var lb = document.getElementById("gallery-lightbox");
    if (!lb || !lb.classList.contains("is-open")) return;
    lb.classList.remove("is-open");
    lb.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function initLightbox() {
    var lb = document.getElementById("gallery-lightbox");
    var closeBtn = document.getElementById("lightbox-close-btn");
    if (closeBtn && !closeBtn.dataset.mtcBound) {
      closeBtn.dataset.mtcBound = "1";
      closeBtn.addEventListener("click", closeLightbox);
    }
    if (lb && !lb.dataset.mtcBound) {
      lb.dataset.mtcBound = "1";
      lb.addEventListener("click", function (e) {
        if (e.target === lb) closeLightbox();
      });
    }
  }

  /* ------------------ Page Specific Controllers ------------------ */

  function initProductPage() {
    if (getCurrentPage() !== "product" && !document.getElementById("pdp-main-img")) return;

    var cfg = getCfg();
    var UI = getUI();
    var mainImg = document.getElementById("pdp-main-img");
    var zoomBtn = document.getElementById("pdp-zoom-btn");
    var qtyValEl = document.getElementById("pdp-qty-value");
    var qtyMinus = document.getElementById("pdp-qty-minus");
    var qtyPlus = document.getElementById("pdp-qty-plus");
    var totalEl = document.getElementById("pdp-calculated-total");
    var addBtn = document.getElementById("pdp-add-cart-btn");
    var buyBtn = document.getElementById("pdp-buy-now-btn");
    var waBtn = document.getElementById("pdp-whatsapp-btn");
    var stickyAddBtn = document.getElementById("sticky-add-cart-btn");
    var stickyBuyBtn = document.getElementById("sticky-buy-now-btn");
    var multiPackWaBtn = document.getElementById("multi-pack-wa-btn");

    var selectedQty = 1;

    function getActivePack() {
      return typeof cfg.getPack === "function" ? cfg.getPack() : cfg.product;
    }

    function syncQtyUI() {
      var activePack = getActivePack();
      if (qtyValEl) qtyValEl.textContent = String(selectedQty);
      var totalAmount = selectedQty * activePack.price;
      if (totalEl) totalEl.textContent = UI.formatINR(totalAmount);
      if (waBtn) {
        var waMsg =
          "Hello! I want to order " +
          activePack.fullName +
          ".\nQuantity: " +
          selectedQty +
          "\nTotal: " +
          UI.formatINR(totalAmount) +
          "\nPlease assist with order confirmation.";
        waBtn.href = UI.buildWhatsAppUrl(waMsg);
      }
      if (multiPackWaBtn) {
        multiPackWaBtn.href = UI.buildWhatsAppUrl(
          "Hello! I would like to inquire about Magic Teeth Cleaner 2ml combo packs or bulk orders."
        );
      }
    }

    if (zoomBtn && mainImg && !zoomBtn.dataset.mtcBound) {
      zoomBtn.dataset.mtcBound = "1";
      zoomBtn.addEventListener("click", function () {
        openLightbox(mainImg.getAttribute("src"), mainImg.getAttribute("alt"));
      });
    }

    if (qtyMinus && !qtyMinus.dataset.mtcBound) {
      qtyMinus.dataset.mtcBound = "1";
      qtyMinus.addEventListener("click", function () {
        if (selectedQty > 1) {
          selectedQty -= 1;
          syncQtyUI();
        }
      });
    }

    if (qtyPlus && !qtyPlus.dataset.mtcBound) {
      qtyPlus.dataset.mtcBound = "1";
      qtyPlus.addEventListener("click", function () {
        if (selectedQty < 20) {
          selectedQty += 1;
          syncQtyUI();
        }
      });
    }

    if (addBtn && !addBtn.dataset.mtcBound) {
      addBtn.dataset.mtcBound = "1";
      addBtn.addEventListener("click", function () {
        handleAddToCart(selectedQty, addBtn);
      });
    }

    if (buyBtn && !buyBtn.dataset.mtcBound) {
      buyBtn.dataset.mtcBound = "1";
      buyBtn.addEventListener("click", function () {
        handleBuyNow(selectedQty, buyBtn);
      });
    }

    if (stickyAddBtn && !stickyAddBtn.dataset.mtcBound) {
      stickyAddBtn.dataset.mtcBound = "1";
      stickyAddBtn.addEventListener("click", function () {
        handleAddToCart(selectedQty, stickyAddBtn);
      });
    }

    if (stickyBuyBtn && !stickyBuyBtn.dataset.mtcBound) {
      stickyBuyBtn.dataset.mtcBound = "1";
      stickyBuyBtn.addEventListener("click", function () {
        handleBuyNow(selectedQty, stickyBuyBtn);
      });
    }

    syncQtyUI();
  }

  function initHomeShowcase() {
    var addBtn = document.getElementById("home-add-cart-btn");
    var buyBtn = document.getElementById("home-buy-now-btn");
    var waBtn = document.getElementById("home-whatsapp-btn");
    var cfg = getCfg();
    var UI = getUI();
    var activePack = typeof cfg.getPack === "function" ? cfg.getPack() : cfg.product;

    if (waBtn) {
      waBtn.href = UI.buildWhatsAppUrl(
        "Hello! I would like to order " +
          activePack.fullName +
          " (" +
          UI.formatINR(activePack.price) +
          ")."
      );
    }

    if (addBtn && !addBtn.dataset.mtcBound) {
      addBtn.dataset.mtcBound = "1";
      addBtn.addEventListener("click", function () {
        handleAddToCart(1, addBtn);
      });
    }

    if (buyBtn && !buyBtn.dataset.mtcBound) {
      buyBtn.dataset.mtcBound = "1";
      buyBtn.addEventListener("click", function () {
        handleBuyNow(1, buyBtn);
      });
    }
  }

  function initContactForm() {
    var form = document.getElementById("contact-form");
    var successBox = document.getElementById("contact-success-box");
    var submitBtn = document.getElementById("contact-submit-btn");
    if (!form || form.dataset.mtcBound) return;
    form.dataset.mtcBound = "1";

    var UI = getUI();

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var nameEl = document.getElementById("contact-name");
      var phoneEl = document.getElementById("contact-phone");
      var emailEl = document.getElementById("contact-email");
      var msgEl = document.getElementById("contact-message");

      var valid = true;
      function setFieldErr(el, errId, msg) {
        var err = document.getElementById(errId);
        if (msg) {
          valid = false;
          el.classList.add("is-invalid");
          el.setAttribute("aria-invalid", "true");
          if (err) {
            err.textContent = msg;
            err.hidden = false;
          }
        } else {
          el.classList.remove("is-invalid");
          el.removeAttribute("aria-invalid");
          if (err) {
            err.textContent = "";
            err.hidden = true;
          }
        }
      }

      var nameVal = nameEl.value.trim();
      var phoneRaw = phoneEl.value.replace(/[\s\-+]/g, "");
      if (phoneRaw.length === 12 && phoneRaw.indexOf("91") === 0) phoneRaw = phoneRaw.slice(2);
      var emailVal = emailEl.value.trim();
      var msgVal = msgEl.value.trim();

      setFieldErr(nameEl, "err-contact-name", nameVal.length < 2 ? "Please enter your full name." : "");
      setFieldErr(phoneEl, "err-contact-phone", !/^[6-9]\d{9}$/.test(phoneRaw) ? "Please enter a valid 10-digit phone number." : "");
      setFieldErr(emailEl, "err-contact-email", !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal) ? "Please enter a valid email address." : "");
      setFieldErr(msgEl, "err-contact-message", msgVal.length < 10 ? "Please write a message of at least 10 characters." : "");

      if (!valid) return;

      function showConfirmation(savedInDb) {
        if (successBox) {
          var waSend = UI.buildWhatsAppUrl(
            "Contact Inquiry from Website:\nName: " +
              nameVal +
              "\nPhone: " +
              phoneRaw +
              "\nEmail: " +
              emailVal +
              "\nMessage: " +
              msgVal
          );

          successBox.innerHTML =
            '<h3 style="margin:0 0 8px;color:var(--color-green-dark);">Thank You, ' +
            UI.escapeHtml(nameVal) +
            "!</h3>" +
            '<p style="margin:0 0 14px;font-size:0.94rem;">' +
            (savedInDb
              ? "Your inquiry has been submitted to our customer care team. You can also send it via WhatsApp for faster response."
              : "Your message has been prepared for our customer care desk. You can send this inquiry immediately via WhatsApp for faster support.") +
            "</p>" +
            '<div style="display:flex;flex-wrap:wrap;gap:10px;">' +
            '  <a class="btn btn--green btn--sm" href="' +
            waSend +
            '" target="_blank" rel="noopener noreferrer">Send Inquiry on WhatsApp</a>' +
            '  <button type="button" class="btn btn--outline btn--sm" id="contact-reset-btn">Send Another Message</button>' +
            "</div>";
          successBox.hidden = false;
          form.hidden = true;

          var resetBtn = document.getElementById("contact-reset-btn");
          if (resetBtn) {
            resetBtn.addEventListener("click", function () {
              form.reset();
              form.hidden = false;
              successBox.hidden = true;
            });
          }
        }
        showToast("Inquiry submitted successfully!");
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Sending...";
      }

      var payload = {
        name: nameVal,
        email: emailVal,
        phone: phoneRaw,
        inquiry_type: getCfg().brand.name + " Inquiry",
        inquiry: msgVal
      };

      var submitPromise =
        typeof global.siteRecaptchaToken === "function"
          ? global.siteRecaptchaToken("contact").catch(function () { return null; })
          : Promise.resolve(null);

      submitPromise
        .then(function (token) {
          if (token) payload.recaptcha_token = token;
          return global.fetch("/api/inquiries", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          });
        })
        .then(function (res) {
          if (res && res.ok) {
            showConfirmation(true);
            return;
          }
          if (res && res.status === 400) {
            return res
              .json()
              .catch(function () { return {}; })
              .then(function (body) {
                var errMsg = (body && (body.error || body.message)) || "Please check your inquiry details and try again.";
                showToast(errMsg);
              });
          }
          showConfirmation(false);
        })
        .catch(function () {
          showConfirmation(false);
        })
        .finally(function () {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = "Send Message";
          }
        });
    });
  }

  function initScrollReveal() {
    var reveals = document.querySelectorAll(".reveal:not(.is-visible)");
    if (!reveals.length) return;

    if (!("IntersectionObserver" in global)) {
      reveals.forEach(function (el) {
        el.classList.add("is-visible");
      });
      return;
    }

    var vh = global.innerHeight || document.documentElement.clientHeight || 800;
    reveals.forEach(function (el) {
      var rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.96) {
        el.classList.add("is-visible");
      }
    });

    var remaining = document.querySelectorAll(".reveal:not(.is-visible)");
    if (!remaining.length) return;

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );

    remaining.forEach(function (el) {
      observer.observe(el);
    });
  }

  /* ------------------ Boot & Soft-Navigation Re-Sync ------------------ */

  function runInit() {
    document.documentElement.classList.add("js-enabled");
    if (typeof global.MTCRehydrateConfig === "function") {
      global.MTCRehydrateConfig();
    }
    var UI = getUI();
    UI.syncIcons();
    UI.renderHeader();
    UI.renderFooter();
    UI.renderOverlays();
    UI.renderProductDbHydration();
    UI.renderTestimonials();
    UI.renderFaqs();
    UI.renderProductVerifiedSections();
    UI.renderContactConfigDetails();

    updateCartBadge();
    syncStoreSession();
    initHeaderInteractions();
    initBeforeAfterSlider();
    initLightbox();
    initHomeShowcase();
    initProductPage();
    initContactForm();
    initScrollReveal();
  }

  global.addEventListener("pageshow", function () {
    closeDrawer();
    closeAuthModal();
    syncStoreSession();
  });

  function startObserverForSpaNav() {
    var mainEl = document.querySelector("main");
    if (!mainEl || typeof MutationObserver !== "function" || mainEl.dataset.mtcObserved) return;
    mainEl.dataset.mtcObserved = "1";
    var scheduled = false;
    var mo = new MutationObserver(function () {
      if (scheduled) return;
      scheduled = true;
      setTimeout(function () {
        scheduled = false;
        runInit();
      }, 30);
    });
    mo.observe(mainEl, { childList: true });
  }

  function boot() {
    runInit();
    startObserverForSpaNav();
    if (!global.__mtcAuthListenerBound) {
      global.__mtcAuthListenerBound = true;
      global.addEventListener("site-auth:changed", function (event) {
        var detail = event && event.detail ? event.detail : null;
        if (detail && typeof detail === "object") {
          storeState.loaded = true;
          storeState.isStore = true;
          storeState.signedIn = Boolean(detail.signedIn);
          storeState.customer = detail.customer || null;
          if (detail.cart) storeState.cart = detail.cart;
          syncAccountNavUI();
          updateCartBadge();
        }
        syncStoreSession();
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
