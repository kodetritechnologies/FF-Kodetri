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
    return "home";
  }

  /* ------------------ Cart Storage & Helpers ------------------ */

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
    return readCart().reduce(function (sum, item) {
      return sum + (Number(item.qty) || 0);
    }, 0);
  }

  function getCartTotals() {
    var cfg = getCfg();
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

  function addProductToCart(qtyToAdd, replaceQty) {
    var cfg = getCfg();
    var qty = Math.max(1, Math.min(20, parseInt(qtyToAdd, 10) || 1));
    var cart = readCart();
    var existing = cart.find(function (item) {
      return item.id === cfg.product.id;
    });

    if (existing) {
      existing.qty = replaceQty ? qty : Math.min(20, existing.qty + qty);
      existing.price = cfg.product.price;
      existing.image = cfg.product.images.bottleMain;
      existing.name = cfg.product.fullName;
    } else {
      cart.push({
        id: cfg.product.id,
        sku: cfg.product.sku,
        name: cfg.product.fullName,
        size: cfg.product.size,
        price: cfg.product.price,
        image: cfg.product.images.bottleMain,
        qty: qty
      });
    }

    saveCart(cart);
    return cart;
  }

  function setItemQty(productId, newQty) {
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
      body.innerHTML =
        '<div style="text-align:center;padding:36px 12px;">' +
        '  <img src="' +
        UI.escapeHtml(cfg.product.images.bottleMain) +
        '" alt="' +
        UI.escapeHtml(cfg.product.fullName) +
        '" style="width:120px;height:150px;object-fit:cover;border-radius:18px;margin:0 auto 18px;border:1px solid var(--color-border);">' +
        '  <h3 style="margin:0 0 8px;">Your Cart is Empty</h3>' +
        '  <p style="margin:0 0 20px;color:var(--color-muted);font-size:0.94rem;">Add ' +
        UI.escapeHtml(cfg.product.fullName) +
        " (" +
        UI.formatINR(cfg.product.mrp) +
        ") to start your order.</p>" +
        '  <button type="button" class="btn btn--primary" id="empty-quick-add">Add to Cart — ' +
        UI.formatINR(cfg.product.mrp) +
        "</button>" +
        "</div>";

      footer.innerHTML =
        '<a class="btn btn--outline btn--block" href="/product">View Product Details</a>';

      var quickAdd = document.getElementById("empty-quick-add");
      if (quickAdd) {
        quickAdd.addEventListener("click", function () {
          addProductToCart(1, false);
          renderDrawerContent();
          showToast("Added " + cfg.product.fullName + " to cart.");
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

    footer.innerHTML =
      '<div class="summary-row"><span>Subtotal</span><span>' +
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
          closeLightbox();
        }
      });

      document.addEventListener("click", function (e) {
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
        if (!trigger) return;
        var action = trigger.getAttribute("data-action");
        if (action === "quick-add-cart") {
          e.preventDefault();
          addProductToCart(1, false);
          openDrawer("cart");
          showToast("Added " + getCfg().product.fullName + " to your cart.");
        } else if (action === "quick-buy-now") {
          e.preventDefault();
          addProductToCart(1, false);
          openDrawer("checkout");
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
    var thumbs = document.querySelectorAll(".pdp-thumb");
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

    function syncQtyUI() {
      if (qtyValEl) qtyValEl.textContent = String(selectedQty);
      var totalAmount = selectedQty * cfg.product.price;
      if (totalEl) totalEl.textContent = UI.formatINR(totalAmount);
      if (waBtn) {
        var waMsg =
          "Hello! I want to order " +
          cfg.product.fullName +
          ".\nQuantity: " +
          selectedQty +
          "\nTotal: " +
          UI.formatINR(totalAmount) +
          "\nPlease assist with order confirmation.";
        waBtn.href = UI.buildWhatsAppUrl(waMsg);
      }
      if (multiPackWaBtn) {
        multiPackWaBtn.href = UI.buildWhatsAppUrl(
          "Hello! I would like to inquire about ordering multiple packs of " + cfg.product.fullName + "."
        );
      }
    }

    thumbs.forEach(function (thumb) {
      if (thumb.dataset.mtcBound) return;
      thumb.dataset.mtcBound = "1";
      thumb.addEventListener("click", function () {
        document.querySelectorAll(".pdp-thumb").forEach(function (t) {
          t.classList.remove("is-active");
        });
        thumb.classList.add("is-active");
        var imgChild = thumb.querySelector("img");
        var src = thumb.getAttribute("data-src") || (imgChild ? imgChild.getAttribute("src") : "");
        var alt = thumb.getAttribute("data-alt") || (imgChild ? imgChild.getAttribute("alt") : "");
        if (mainImg && src) {
          mainImg.src = src;
          mainImg.alt = alt || cfg.product.fullName;
        }
      });
    });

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
        addProductToCart(selectedQty, false);
        openDrawer("cart");
        showToast("Added " + selectedQty + " × " + cfg.product.fullName + " to cart.");
      });
    }

    if (buyBtn && !buyBtn.dataset.mtcBound) {
      buyBtn.dataset.mtcBound = "1";
      buyBtn.addEventListener("click", function () {
        addProductToCart(selectedQty, true);
        openDrawer("checkout");
      });
    }

    if (stickyAddBtn && !stickyAddBtn.dataset.mtcBound) {
      stickyAddBtn.dataset.mtcBound = "1";
      stickyAddBtn.addEventListener("click", function () {
        addProductToCart(selectedQty, false);
        openDrawer("cart");
      });
    }

    if (stickyBuyBtn && !stickyBuyBtn.dataset.mtcBound) {
      stickyBuyBtn.dataset.mtcBound = "1";
      stickyBuyBtn.addEventListener("click", function () {
        addProductToCart(selectedQty, true);
        openDrawer("checkout");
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

    if (waBtn) {
      waBtn.href = UI.buildWhatsAppUrl(
        "Hello! I would like to order " +
          cfg.product.fullName +
          " (" +
          UI.formatINR(cfg.product.mrp) +
          ")."
      );
    }

    if (addBtn && !addBtn.dataset.mtcBound) {
      addBtn.dataset.mtcBound = "1";
      addBtn.addEventListener("click", function () {
        addProductToCart(1, false);
        openDrawer("cart");
        showToast("Added " + cfg.product.fullName + " to your cart.");
      });
    }

    if (buyBtn && !buyBtn.dataset.mtcBound) {
      buyBtn.dataset.mtcBound = "1";
      buyBtn.addEventListener("click", function () {
        addProductToCart(1, true);
        openDrawer("checkout");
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
    initHeaderInteractions();
    initBeforeAfterSlider();
    initLightbox();
    initHomeShowcase();
    initProductPage();
    initContactForm();
    initScrollReveal();
  }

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
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
