// Bosh menyu: davom etish, yangi o'yin (ism-familiya so'raladi), saqlangan o'yinni yuklash, do'st bilan o'ynash.
import { active, erase, info, open, SLOTS } from "./slots.js";
import { quality } from "./sifat.js";
import { change, settings } from "./sozlama.js";

// do'stga yuboriladigan havola doim ochiq saytga olib boradi (kompyuter yoki ilova manzili unga yaramaydi)
const SITE = "https://ota-hovli.vercel.app/";

// "O'rnatish" tugmasi: Chrome va Edge o'zi taklif beradi, iPhone'da esa qo'lda qo'shiladi
let install = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  install = e;
});
addEventListener("appinstalled", () => { install = null; });
const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installed = () => matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone === true;
// sayt o'rnatilgach internetsiz ham ochiladi (ilova va kompyuterdagi o'yinga kerak emas)
if (location.hostname.endsWith(".vercel.app")) navigator.serviceWorker?.register("sw.js").catch(() => {});

const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const button = (text, run, className = "") => el("button", { type: "button", textContent: text, className, onclick: run });

export class MainMenu {
  /** hooks: video() - kirish videosi; play() - hozirgi o'rindagi o'yinni davom ettirish; abandon() - joriy o'yinni endi saqlamaslik; keys() - AI kalitlari oynasi */
  constructor(hooks) {
    this.hooks = hooks;
    this.title = el("h2", { id: "menu-title" });
    this.body = el("div", { className: "menu-body" });
    this.dialog = el("dialog", { id: "main-menu" }, el("header", {}, this.title, button("Yopish", () => this.dialog.close())), this.body);
    this.dialog.setAttribute("aria-labelledby", "menu-title");
    // yozayotganda o'yin tugmalari (W, E, B...) ishlab ketmasin
    this.dialog.addEventListener("keydown", (e) => e.stopPropagation());
    document.body.append(this.dialog);
  }

  show(view = "main") {
    this.sure = null;
    this.view = view;
    this[view]();
    if (!this.dialog.open) this.dialog.showModal();
  }

  draw(title, ...nodes) {
    this.title.textContent = title;
    this.body.replaceChildren(...nodes);
  }

  main() {
    const now = info(active());
    this.draw("Bosh menyu",
      ...(now ? [button(`Davom etish — ${now.name}, ${now.day}-kun`, () => { this.dialog.close(); this.hooks.play(); }, "primary")] : []),
      button("Yangi o‘yin", () => this.show("fresh"), now ? "" : "primary"),
      button("O‘yinni yuklash", () => this.show("load")),
      button("Do‘st bilan o‘ynash", () => this.show("friend")),
      button("Videoni ko‘rish", () => { this.dialog.close(); this.hooks.video(); }),
      button("Sozlamalar", () => this.show("tune")),
      button("AI kalitlari", () => this.hooks.keys()),
      ...(install ? [button("O‘yinni o‘rnatish", async () => {
        const offer = install;
        install = null;
        await offer.prompt();
        this.show("main");
      })] : []),
      ...(apple && !installed() ? [el("p", { className: "note", textContent: "iPhone’ga o‘rnatish: Safari’da pastdagi “Ulashish” tugmasi, keyin “Bosh ekranga qo‘shish”." })] : []),
    );
  }

  friend() {
    const hooks = this.hooks.friend, now = hooks.state();
    const back = button("Orqaga", () => this.show("main"));
    this.live = null;
    if (!now.supported) return this.draw("Do‘st bilan o‘ynash", el("p", { textContent: "Bu brauzerda uzoqdan ulanish ishlamaydi. O‘yinni ota-hovli.vercel.app saytida yoki ilovada oching." }), back);
    if (!now.ready) return this.draw("Do‘st bilan o‘ynash", el("p", { textContent: "Qishloq hali yuklanmoqda. Birozdan keyin qayta oching." }), back);
    const note = el("p", { className: "note" });
    note.setAttribute("role", "status");
    if (!now.code) {
      const input = el("input", { name: "xona", autocomplete: "off", autocapitalize: "characters", maxLength: 11, placeholder: "masalan, 2K7MQ-X9RTP" });
      const form = el("form", {},
        el("label", {}, "Do‘stingiz bergan xona kodi", input),
        note,
        el("button", { type: "submit", textContent: "Xonaga kirish" }),
      );
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (hooks.join(input.value)) this.show("friend");
        else note.textContent = "Kod noto‘g‘ri. U 10 ta belgidan iborat bo‘ladi.";
      });
      return this.draw("Do‘st bilan o‘ynash",
        el("p", { textContent: "Bittangiz xona ochadi, ikkinchingiz shu kod bilan kiradi. Har kimning hovlisi va puli o‘zida qoladi." }),
        button("Xona ochish", () => { hooks.create(); this.show("friend"); }, "primary"),
        form, back);
    }
    const status = el("p"), link = `${SITE}?xona=${now.code}`;
    status.setAttribute("role", "status");
    const visit = button("Do‘stim yoniga borish", () => {
      const why = hooks.visit();
      if (why) note.textContent = why;
      else this.dialog.close();
    });
    this.live = () => {
      const s = hooks.state();
      status.textContent = !s.connected ? "Ulanmoqda…" : s.names.length ? `Xonada: ${s.names.join(", ")}.` : "Ulandi. Do‘stingiz o‘yinga kirishi kutilmoqda…";
      visit.hidden = !s.names.length;
    };
    this.draw("Do‘st bilan o‘ynash",
      el("p", { className: "room-code", textContent: now.code }),
      status,
      button("Havolani nusxalash", async () => {
        try {
          await navigator.clipboard.writeText(link);
          note.textContent = "Nusxalandi: do‘stingizga Telegram orqali yuboring.";
        } catch {
          note.textContent = link;
        }
      }),
      button("O‘yinga kirish", () => { this.dialog.close(); this.hooks.play(); }, "primary"),
      visit,
      button("Xonadan chiqish", () => { hooks.leave(); this.show("friend"); }),
      note, back);
    this.live();
  }

  /** Xona holati o'zgarganda: ochiq oynadagi yozuv yangilanadi (yozilayotgan kod o'chmaydi). */
  refresh() {
    if (!this.dialog.open || this.view !== "friend") return;
    const now = this.hooks.friend.state();
    // zaxira uzatgichga o'tilsa kod almashadi: oyna qayta chiziladi
    if (now.code && this.body.querySelector(".room-code")?.textContent !== now.code) return void this.friend();
    this.live?.();
  }

  tune() {
    const slider = (label, key, min, max) => {
      const value = el("output", { textContent: `${Math.round(settings[key] * 100)}%` });
      const input = el("input", { type: "range", min: String(min), max: String(max), step: "0.05", value: String(settings[key]) });
      input.addEventListener("input", () => {
        change({ [key]: Number(input.value) });
        value.textContent = `${Math.round(settings[key] * 100)}%`;
      });
      return el("label", { className: "slider" }, el("span", {}, label, value), input);
    };
    const full = () => !!document.fullscreenElement;
    this.draw("Sozlamalar",
      slider("Qarash sezgirligi (sichqoncha va barmoq)", "sens", 0.3, 2.5),
      slider("Umumiy tovush", "volume", 0, 1),
      slider("Odamlar ovozi", "voice", 0, 1),
      button(`Tepaga-pastga teskari: ${settings.invert ? "ha" : "yo‘q"}`, () => { change({ invert: !settings.invert }); this.show("tune"); }),
      button(`Grafika: ${quality.name}`, () => { this.hooks.quality(); this.show("tune"); }),
      // iPhone'da to'liq ekran yo'q: u yerda "Bosh ekranga qo'shish" ishlatiladi
      ...(document.fullscreenEnabled ? [button(full() ? "To‘liq ekrandan chiqish" : "To‘liq ekran", async () => {
        await (full() ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
        this.show("tune");
      })] : []),
      button("Orqaga", () => this.show("main")),
    );
  }

  fresh() {
    const free = SLOTS.find((s) => !info(s));
    const field = (label, name, props) => el("label", {}, label, el("input", { name, autocomplete: "off", ...props }));
    const slot = el("select", { name: "slot" }, ...SLOTS.map((s) => {
      const used = info(s);
      return el("option", { value: s, textContent: used ? `${s}-o‘rin: ${used.name} (ustidan yoziladi)` : `${s}-o‘rin: bo‘sh`, selected: s === (free ?? active()) });
    }));
    const note = el("p", { className: "note" });
    const form = el("form", {},
      field("Ismingiz", "ism", { required: true, maxLength: 20, placeholder: "masalan, Alisher" }),
      field("Familiyangiz", "familiya", { required: true, maxLength: 24, placeholder: "masalan, Karimov" }),
      field("Yoshingiz", "yosh", { type: "number", min: 16, max: 60, value: 22, required: true }),
      field("Qishlog‘ingiz nomi", "qishloq", { maxLength: 24, placeholder: "masalan, Bog‘ishamol" }),
      el("label", {}, "Saqlash o‘rni", slot),
      note,
      el("button", { type: "submit", textContent: "O‘yinni boshlash", className: "primary" }),
    );
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      const profile = { ism: data.ism.trim(), familiya: data.familiya.trim(), yosh: Number(data.yosh), qishloq: data.qishloq.trim() || "Bog‘ishamol" };
      if (!profile.ism || !profile.familiya) return void (note.textContent = "Ism va familiyani yozing.");
      const target = Number(data.slot);
      // band o'rin ikkinchi bosishda o'chiriladi
      if (info(target) && this.sure !== target) {
        this.sure = target;
        return void (note.textContent = `${target}-o‘rindagi o‘yin o‘chib ketadi. Rozi bo‘lsangiz, tugmani yana bosing.`);
      }
      this.hooks.abandon(target);
      erase(target);
      open(target, profile);
    });
    this.draw("Yangi o‘yin", form, button("Orqaga", () => this.show("main")));
  }

  load() {
    const cards = SLOTS.map((s) => {
      const used = info(s);
      if (!used) return el("div", { className: "slot-card" }, el("span", { textContent: `${s}-o‘rin: bo‘sh` }));
      const when = used.at ? new Date(used.at).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
      const remove = button("O‘chirish", () => {
        if (this.sure !== s) {
          this.sure = s;
          remove.textContent = "Rostdan o‘chirilsin";
          return;
        }
        const current = s === active();
        this.hooks.abandon(s);
        erase(s);
        if (current) location.reload();
        else this.show("load");
      });
      return el("div", { className: "slot-card" },
        el("span", {}, el("strong", { textContent: `${s}-o‘rin: ${used.name}` }), el("small", { textContent: `${used.day}-kun · ${som(used.money)}${when ? ` · ${when}` : ""}` })),
        button("Ochish", () => {
          this.dialog.close();
          if (s === active()) this.hooks.play();
          else open(s);
        }, "primary"),
        remove,
      );
    });
    this.draw("Saqlangan o‘yinlar", ...cards, button("Orqaga", () => this.show("main")));
  }
}
