// Faqat APK ichida yuklanadi (build.py index.html ga qo'shadi).
(() => {
  const app = window.OyinNative;
  const net = window.fetch.bind(window);
  const waiting = new Map();
  let next = 0;

  const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  const offline = (path) => (path === "/api/holat" ? reply(200, { ai: null, ovoz: false }) : reply(503, { xato: "telefon-aloqa" }));

  window.__oyinReply = (id, status, type, data) => {
    const done = waiting.get(id);
    if (!done) return;
    waiting.delete(id);
    if (!status) return done.resolve(offline(done.path));
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    done.resolve(new Response(bytes, { status, headers: { "Content-Type": type } }));
  };

  // /api/... so'rovlari kompyuterga ilova orqali boradi, qolgani APK ichidan o'qiladi
  window.fetch = (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    // faqat o'zimizning /api: AI xizmatlarining o'z manzilida ham /api/ bor (openrouter.ai/api/...)
    if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return net(input, init);
    if (!app) return Promise.resolve(offline(url.pathname));
    return new Promise((resolve) => {
      const id = ++next;
      waiting.set(id, { resolve, path: url.pathname });
      app.api(id, url.pathname, init.method ?? "GET", init.body ?? "");
    });
  };

  // ilova orqaga o'tganda ovozlar to'xtaydi va o'yin saqlanadi
  const audio = new Set();
  const Context = window.AudioContext;
  window.AudioContext = class extends Context {
    constructor(...args) {
      super(...args);
      audio.add(this);
    }
  };
  window.__oyinPause = (paused) => {
    if (paused) window.dispatchEvent(new Event("pagehide"));
    for (const context of audio) if (context.state !== "closed") paused ? context.suspend() : context.resume();
  };

  window.__oyinBack = () => {
    if (!document.body.classList.contains("playing")) return false;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }));
    return true;
  };
})();
