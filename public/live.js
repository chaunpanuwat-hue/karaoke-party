/* Live room updates: Server-Sent Events, with polling when a proxy or tunnel
   holds the event stream back (Cloudflare Quick Tunnels do).
   Stands in for EventSource: addEventListener("state" | "closed"), onerror, close(). */
(function () {
  "use strict";
  let streamBlocked = false;

  window.LiveSource = function (url) {
    const query = new URL(url, location.origin).searchParams;
    const params = { room: query.get("room") };
    if (query.get("role") === "host") params.hostSession = query.get("hostSession");
    const stateUrl = "/wm/room?" + new URLSearchParams(params);

    const listeners = { state: [], closed: [] };
    let stream = null, timer = null, watchdog = null, done = false, last = "";
    const self = {
      onerror: null,
      addEventListener(type, fn) { listeners[type]?.push(fn); },
      close() {
        done = true;
        clearTimeout(timer);
        clearTimeout(watchdog);
        stream?.close();
      },
    };
    const emit = (type, data) => listeners[type].forEach((fn) => fn({ data }));
    const fail = () => { if (!done) self.onerror?.(); };

    async function poll() {
      if (done) return;
      try {
        const r = await fetch(stateUrl, { cache: "no-store" });
        const text = await r.text();
        if (done) return;
        if (r.status === 404 || r.status === 410) {
          let reason = "missing";
          try { if (r.status === 410) reason = JSON.parse(text).reason; } catch (_) {}
          return emit("closed", JSON.stringify({ reason }));
        }
        if (!r.ok) return fail();
        if (text !== last) { last = text; emit("state", text); }
      } catch (_) {
        return fail();
      }
      timer = setTimeout(poll, 1500);
    }

    function usePolling() {
      streamBlocked = true;
      clearTimeout(watchdog);
      stream?.close();
      stream = null;
      poll();
    }

    if (streamBlocked || !window.EventSource) {
      timer = setTimeout(usePolling, 0);
    } else {
      stream = new EventSource(url);
      watchdog = setTimeout(usePolling, 4000);
      stream.addEventListener("state", (e) => { clearTimeout(watchdog); emit("state", e.data); });
      stream.addEventListener("closed", (e) => { clearTimeout(watchdog); emit("closed", e.data); });
      stream.onerror = () => { clearTimeout(watchdog); fail(); };
    }
    return self;
  };
})();
