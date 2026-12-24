// Bosh menyu: davom etish, yangi o'yin (ism-familiya so'raladi), saqlangan o'yinni yuklash.
import { active, erase, info, open, SLOTS } from "./slots.js";
import { quality } from "./sifat.js";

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
    document.body.append(this.dialog);
  }

  show(view = "main") {
    this.sure = null;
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
      button("Videoni ko‘rish", () => { this.dialog.close(); this.hooks.video(); }),
      button(`Grafika: ${quality.name}`, () => { this.hooks.quality(); this.show("main"); }),
      button("AI kalitlari", () => this.hooks.keys()),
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
