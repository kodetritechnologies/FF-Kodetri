// Small helper for theme pages: sends forms marked data-form="contact". No dependencies.
(function () {
  "use strict";

  function value(form, names) {
    for (var i = 0; i < names.length; i++) {
      var field = form.elements.namedItem(names[i]);
      if (field && "value" in field && field.value.trim()) return field.value.trim();
    }
    return "";
  }

  // Default look for form messages; a theme can style .site-form-message itself.
  if (
    document.querySelector("form[data-site-form]") &&
    !document.getElementById("site-form-style")
  ) {
    var style = document.createElement("style");
    style.id = "site-form-style";
    style.textContent =
      ".site-form-message{margin-top:1rem;padding:.75rem 1rem;border-radius:6px}.site-form-message.is-success{background:#e8f6ee;color:#14532d}.site-form-message.is-error{background:#fdecec;color:#7f1d1d}";
    document.head.appendChild(style);
  }

  function show(form, kind, text) {
    var box = form.querySelector("[data-form-message]");
    if (!box) {
      box = document.createElement("div");
      box.setAttribute("data-form-message", "");
      form.appendChild(box);
    }
    box.className = "site-form-message is-" + kind;
    box.setAttribute("role", kind === "error" ? "alert" : "status");
    box.textContent = text;
    if (form.__msgTimer) clearTimeout(form.__msgTimer);
    form.__msgTimer = setTimeout(function () {
      if (box && box.parentNode) box.parentNode.removeChild(box);
    }, 1000);
  }

  // Forms marked data-form="contact" in the theme send their message to Inquiry in the admin panel.
  document.querySelectorAll("form[data-site-form]").forEach(function (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var formType = (form.getAttribute("data-site-form") || "").toLowerCase();
      var first = value(form, ["first_name", "firstname", "fname"]);
      var last = value(form, ["last_name", "lastname", "lname"]);
      var emailInput = form.querySelector('input[type="email"]');
      var emailVal =
        value(form, ["email", "your-email", "mail"]) ||
        (emailInput && "value" in emailInput ? emailInput.value.trim() : "");
      var body = {
        name:
          value(form, ["name", "fullname", "full_name", "your-name"]) ||
          (first + " " + last).trim(),
        email: emailVal,
        phone: value(form, ["phone", "mobile", "tel", "telephone", "number"]),
        inquiry_type:
          value(form, ["subject", "inquiry_type", "type", "topic"]) ||
          (formType === "newsletter" ? "Newsletter" : form.getAttribute("data-site-form")) ||
          "General",
        inquiry: value(form, ["message", "inquiry", "comments", "your-message", "msg", "text"]),
      };
      if (formType === "newsletter") {
        if (!body.email || !/^\S+@\S+\.\S+$/.test(body.email)) {
          show(form, "error", "Please enter a valid email address.");
          return;
        }
        if (!body.name) body.name = body.email;
        if (!body.inquiry) body.inquiry = "Newsletter subscription: " + body.email;
      } else if (!body.name || !body.inquiry || (!body.email && !body.phone)) {
        show(
          form,
          "error",
          "Please fill in your name, a message and an email address or phone number.",
        );
        return;
      }
      var button = form.querySelector("[type=submit]");
      if (button) button.disabled = true;
      var token = window.siteRecaptchaToken ? window.siteRecaptchaToken() : Promise.resolve("");
      token
        .then(function (recaptchaToken) {
          body.recaptcha_token = recaptchaToken;
          return fetch("/api/inquiries", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
        })
        .then(function (response) {
          return response
            .json()
            .catch(function () {
              return null;
            })
            .then(function (result) {
              if (response.ok && result && result.ok) {
                form.reset();
                show(
                  form,
                  "success",
                  form.getAttribute("data-success") ||
                    (formType === "newsletter"
                      ? "Thank you for subscribing!"
                      : "Thank you. Your message has been sent."),
                );
              } else {
                show(
                  form,
                  "error",
                  (result && result.error && result.error.message) ||
                    "Your message could not be sent. Please try again.",
                );
              }
            });
        })
        .catch(function () {
          show(
            form,
            "error",
            "Your message could not be sent. Check your connection and try again.",
          );
        })
        .finally(function () {
          if (button) button.disabled = false;
        });
    });
  });
  // Client-side search & sorting inside listing sections (.th-sort-bar)
  document.querySelectorAll("section").forEach(function (sec) {
    var sortBar = sec.querySelector(".th-sort-bar");
    if (!sortBar) return;
    var searchForm = sortBar.querySelector("form.search-form");
    var searchInput = searchForm ? searchForm.querySelector("input") : null;
    var orderForm = sortBar.querySelector("form.woocommerce-ordering");
    var orderSelect = orderForm ? orderForm.querySelector("select.orderby") : null;
    var panes = sec.querySelectorAll(".tab-pane .row");
    if (!panes.length) return;

    function itemPrice(card) {
      var el = card.querySelector(".tour-box_price .currency span, .tour-box_price");
      var text = el ? el.textContent : "";
      var n = parseFloat((text || "").replace(/[^\d.]/g, ""));
      return isNaN(n) ? 0 : n;
    }

    function itemRating(card) {
      var el = card.querySelector(".rating, .count");
      var n = parseFloat(el ? el.textContent || "0" : "0");
      return isNaN(n) ? 0 : n;
    }

    function applyFilterAndSort() {
      var q = searchInput ? searchInput.value.trim().toLowerCase() : "";
      var order = orderSelect ? orderSelect.value : "menu_order";
      panes.forEach(function (row) {
        var cards = Array.prototype.slice.call(row.children);
        cards.forEach(function (card, idx) {
          if (!card.dataset.origIndex) card.dataset.origIndex = String(idx);
          var text = (card.textContent || "").toLowerCase();
          card.style.display = !q || text.indexOf(q) !== -1 ? "" : "none";
        });
        cards.sort(function (a, b) {
          if (order === "price") return itemPrice(a) - itemPrice(b);
          if (order === "price-desc") return itemPrice(b) - itemPrice(a);
          if (order === "rating") return itemRating(b) - itemRating(a);
          return Number(a.dataset.origIndex || 0) - Number(b.dataset.origIndex || 0);
        });
        cards.forEach(function (card) { row.appendChild(card); });
      });
    }

    if (searchForm) {
      searchForm.addEventListener("submit", function (e) {
        e.preventDefault();
        applyFilterAndSort();
      });
    }
    if (searchInput) searchInput.addEventListener("input", applyFilterAndSort);
    if (orderSelect) orderSelect.addEventListener("change", applyFilterAndSort);
  });
})();
