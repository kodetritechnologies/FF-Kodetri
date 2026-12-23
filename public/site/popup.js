// Website popup from Website Settings → Popup. No dependencies.
(function () {
  "use strict";
  var popup = document.querySelector("[data-site-popup]");
  if (!popup) return;
  var version = popup.getAttribute("data-version") || "";
  var every = popup.getAttribute("data-every") === "true";
  var delay = Math.max(0, Number(popup.getAttribute("data-delay")) || 0) * 1000;
  var storageKey = "site-popup-closed";

  try {
    if (!every && localStorage.getItem(storageKey) === version) return;
  } catch {
    // Storage can be blocked (private mode); the popup then simply shows again.
  }

  var lastFocus = null;
  function close() {
    popup.hidden = true;
    document.removeEventListener("keydown", onKey);
    try {
      if (!every) localStorage.setItem(storageKey, version);
    } catch {
      // Storage can be blocked (private mode); the popup then simply shows again.
    }
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onKey(event) {
    if (event.key === "Escape") close();
  }

  popup.addEventListener("click", function (event) {
    if (event.target === popup || event.target.closest("[data-site-popup-close]")) close();
  });

  setTimeout(function () {
    lastFocus = document.activeElement;
    popup.hidden = false;
    document.addEventListener("keydown", onKey);
    var button = popup.querySelector("[data-site-popup-close]");
    if (button) button.focus();
  }, delay);
})();
