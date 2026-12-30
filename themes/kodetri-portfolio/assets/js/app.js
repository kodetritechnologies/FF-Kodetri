/**
 * Kodetri Portfolio Theme Interactive Logic
 * - Mobile Navigation Drawer
 * - Portfolio Business Category Filter
 * - Live Monthly / Yearly Website Plans Billing Toggle (₹399 / ₹499 / Custom)
 * - FAQ Accordion
 */
(function () {
  "use strict";

  function initMobileNav() {
    var toggle = document.getElementById("kp-menu-toggle");
    var drawer = document.getElementById("kp-mobile-drawer");
    if (!toggle || !drawer) return;

    toggle.addEventListener("click", function () {
      var open = drawer.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });

    drawer.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        drawer.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  function initPortfolioFilter() {
    var buttons = document.querySelectorAll("[data-kp-filter]");
    var cards = document.querySelectorAll("[data-kp-project]");
    if (!buttons.length || !cards.length) return;

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var filter = (btn.getAttribute("data-kp-filter") || "all").toLowerCase();
        buttons.forEach(function (other) {
          other.classList.toggle("is-active", other === btn);
        });
        cards.forEach(function (card) {
          var catEl = card.querySelector("[data-kp-cat]");
          var tags = [
            catEl ? catEl.textContent : "",
            card.getAttribute("data-category") || "",
          ]
            .join(" ")
            .trim()
            .toLowerCase();
          var show = filter === "all" || tags.indexOf(filter) !== -1;
          card.style.display = show ? "" : "none";
        });
      });
    });
  }

  function initPlansBillingToggle() {
    var btns = document.querySelectorAll("[data-kp-cycle]");
    var grid = document.getElementById("kp-plans-grid");
    if (!btns.length || !grid) return;

    var livePlans =
      window.__THEME_DATA__ && Array.isArray(window.__THEME_DATA__.plans)
        ? window.__THEME_DATA__.plans
        : null;

    function updateCycle(cycle) {
      btns.forEach(function (b) {
        var active = b.getAttribute("data-kp-cycle") === cycle;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", active ? "true" : "false");
      });

      var cards = grid.querySelectorAll("[data-kp-plan-card]");
      cards.forEach(function (card, index) {
        var plan = livePlans && livePlans[index] ? livePlans[index] : null;
        var isCustom =
          (plan && Boolean(plan.isCustom)) ||
          card.getAttribute("data-is-custom") === "true";

        var amountEl = card.querySelector("[data-kp-display-amount]");
        var periodEl = card.querySelector("[data-kp-display-period]");
        var monthlySub = card.querySelector("[data-kp-monthly-note]");
        var yearlySub = card.querySelector("[data-kp-yearly-note]");
        var ctaEl = card.querySelector("[data-kp-plan-cta]");

        if (isCustom) {
          if (amountEl) amountEl.textContent = "Custom";
          if (periodEl) periodEl.textContent = "On Request";
          if (monthlySub) monthlySub.hidden = cycle === "yearly";
          if (yearlySub) yearlySub.hidden = cycle !== "yearly";
          if (ctaEl) ctaEl.textContent = "Request Custom Quote →";
          return;
        }

        var symbol = (plan && plan.currencySymbol) || card.getAttribute("data-currency-symbol") || "₹";
        var monthlyVal =
          plan && typeof plan.monthlyPrice === "number"
            ? String(plan.monthlyPrice)
            : (card.querySelector("[data-kp-monthly-val]") || {}).textContent || "399";
        var yearlyVal =
          plan && typeof plan.yearlyPrice === "number"
            ? String(plan.yearlyPrice)
            : (card.querySelector("[data-kp-yearly-val]") || {}).textContent || "3974";

        var mNum = Number(monthlyVal) || 0;
        var yNum = Number(yearlyVal) || 0;
        var trialDays =
          (plan && typeof plan.trialDays === "number"
            ? plan.trialDays
            : Number(card.getAttribute("data-trial-days"))) || 0;
        var prefix = trialDays > 0 ? "Try " + trialDays + " Days Free — " : null;

        if (cycle === "yearly") {
          if (amountEl) amountEl.textContent = symbol + yNum;
          if (periodEl) periodEl.textContent = "/year";
          if (monthlySub) monthlySub.hidden = true;
          if (yearlySub) yearlySub.hidden = false;
          if (ctaEl)
            ctaEl.textContent =
              (prefix || "Start Yearly — ") + symbol + yNum + "/yr →";
        } else {
          if (amountEl) amountEl.textContent = symbol + mNum;
          if (periodEl) periodEl.textContent = "/month";
          if (monthlySub) monthlySub.hidden = false;
          if (yearlySub) yearlySub.hidden = true;
          if (ctaEl)
            ctaEl.textContent =
              (prefix || "Start Monthly — ") + symbol + mNum + "/mo →";
        }
      });
    }

    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        updateCycle(btn.getAttribute("data-kp-cycle") || "monthly");
      });
    });

    updateCycle("monthly");
  }

  function initFaqAccordion() {
    var list = document.getElementById("kp-faq-list");
    if (!list) return;

    list.addEventListener("click", function (event) {
      var trigger = event.target.closest(".kp-faq-trigger");
      if (!trigger) return;
      var item = trigger.closest(".kp-faq-item");
      if (!item) return;

      var willOpen = !item.classList.contains("is-open");
      list.querySelectorAll(".kp-faq-item.is-open").forEach(function (openItem) {
        if (openItem !== item) {
          openItem.classList.remove("is-open");
          var otherBtn = openItem.querySelector(".kp-faq-trigger");
          if (otherBtn) otherBtn.setAttribute("aria-expanded", "false");
        }
      });
      item.classList.toggle("is-open", willOpen);
      trigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
  }

  function initGuideTabs() {
    var btns = document.querySelectorAll("[data-kp-tab-target]");
    var panels = document.querySelectorAll("[data-kp-tab-panel]");
    if (!btns.length || !panels.length) return;

    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = btn.getAttribute("data-kp-tab-target");
        btns.forEach(function (other) {
          var active = other === btn;
          other.classList.toggle("is-active", active);
          other.setAttribute("aria-selected", active ? "true" : "false");
        });
        panels.forEach(function (panel) {
          var show = panel.getAttribute("data-kp-tab-panel") === target;
          panel.classList.toggle("is-active", show);
          panel.hidden = !show;
        });
      });
    });
  }

  function initInstantNavigation() {
    if (document.getElementById("kp-speculation-rules")) return;
    if (
      typeof HTMLScriptElement !== "undefined" &&
      typeof HTMLScriptElement.supports === "function" &&
      HTMLScriptElement.supports("speculationrules")
    ) {
      var script = document.createElement("script");
      script.id = "kp-speculation-rules";
      script.type = "speculationrules";
      script.textContent = JSON.stringify({
        prerender: [
          {
            where: {
              and: [
                { href_matches: "/*" },
                { not: { href_matches: "/admin*" } },
                { not: { href_matches: "/super-admin*" } },
                { not: { href_matches: "/api/*" } },
                { not: { selector_matches: "[target=_blank], [download]" } },
              ],
            },
            eagerness: "moderate",
          },
        ],
      });
      document.head.appendChild(script);
    }
  }

  function init() {
    initMobileNav();
    initGuideTabs();
    initPortfolioFilter();
    initPlansBillingToggle();
    initFaqAccordion();
    initInstantNavigation();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
