// reCAPTCHA v3 for the website's forms. Google's script loads only when a visitor starts
// filling in a form, so pages without forms (and visitors who never use one) stay fast.
(function () {
  "use strict";
  var meta = document.querySelector('meta[name="site-recaptcha"]');
  var siteKey = meta && meta.getAttribute("content");
  if (!siteKey) return;
  var loading = null;

  function load() {
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = "https://www.google.com/recaptcha/api.js?render=" + encodeURIComponent(siteKey);
      script.async = true;
      script.onload = function () {
        window.grecaptcha.ready(resolve);
      };
      script.onerror = reject;
      document.head.appendChild(script);
    });
    return loading;
  }

  /** A fresh token for one form submission ("" if Google cannot be reached). */
  window.siteRecaptchaToken = function () {
    return load()
      .then(function () {
        return window.grecaptcha.execute(siteKey, { action: "contact" });
      })
      .catch(function () {
        return "";
      });
  };

  document.addEventListener("focusin", function (event) {
    if (event.target && event.target.closest && event.target.closest("form"))
      load().catch(function () {});
  });
})();
