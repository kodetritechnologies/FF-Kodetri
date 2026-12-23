/* Visit counter for Website Analytics and Live Traffic. No cookies; ids live in this browser only. */
(function () {
  if (navigator.doNotTrack === "1" || window.__saTrack) return;
  window.__saTrack = true;
  var endpoint = "/api/track";
  function id() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }
  function stored(store, key) {
    try {
      var value = store.getItem(key);
      if (!value) {
        value = id();
        store.setItem(key, value);
        return { value: value, fresh: true };
      }
      return { value: value, fresh: false };
    } catch {
      // Storage blocked (private mode): count this page on its own.
      return { value: id(), fresh: true };
    }
  }
  var visitor = stored(localStorage, "sa_visitor");
  var session = stored(sessionStorage, "sa_session");
  var viewId = null;
  function send(data, beacon) {
    var body = JSON.stringify(data);
    if (beacon && navigator.sendBeacon) return navigator.sendBeacon(endpoint, body);
    return fetch(endpoint, { method: "POST", body: body, keepalive: true, headers: { "Content-Type": "text/plain" } });
  }
  send({ t: "view", v: visitor.value, s: session.value, e: session.fresh, u: location.pathname + location.search, ti: document.title, r: document.referrer })
    .then(function (response) {
      return response && response.status === 200 ? response.json() : null;
    })
    .then(function (data) {
      if (data && data.id) viewId = data.id;
    })
    .catch(function () {});
  // Every 30 s while the page is visible: still here.
  setInterval(function () {
    if (viewId && document.visibilityState === "visible") send({ t: "ping", id: viewId });
  }, 30000);
  addEventListener("pagehide", function () {
    if (viewId) send({ t: "leave", id: viewId }, true);
  });
})();
