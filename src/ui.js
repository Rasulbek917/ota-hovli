// Ekrandagi ko'rsatkichlar, asboblar qatori va oynalar (bozor, sandiq, omborcha).
import { monthOf, upcoming } from "./events.js";
import { dayOfSeason, LENGTHS, SEASONS, seasonLength, seasonOf, WEATHER } from "./fasl.js";
import { buy, CROPS, eat, ITEMS, price, sell, TOOLS, water } from "./life.js";
import { touchText } from "./touch.js";
import { describe, isCrop, load, sellable, sellLoad, total } from "./yuk.js";

const $ = (id) => document.getElementById(id);
const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = touchText(text);
  return node;
};

const SEASON_TIPS = [
  "Ekish mavsumi: bug‘doy, sabzavot, poliz.",
  "Jazirama: ekinni tez-tez sug‘oring, molga suv kerak.",
  "Hosil yig‘ing, qishga pichan va o‘tin g‘amlang; bug‘doy va piyoz ekiladi.",
  "Sovuq: issiq kiyining, pechka yoqing, molni pichan bilan boqing.",
];

export class UI {
  /** hooks: life(), changed(), reset() */
  constructor(hooks) {
    this.hooks = hooks;
    this.view = null;
    this.toastTime = 0;
    this.slots = TOOLS.map(([id, name], i) => {
      const button = el("button", "slot");
      button.type = "button";
      button.append(el("kbd", "", String((i + 1) % 10)), el("span", "", name), el("small", ""));
      button.addEventListener("click", () => { hooks.pick(id); button.blur(); });
      $("hotbar").append(button);
      return button;
    });
    $("panel-close").addEventListener("click", () => this.close());
  }

  get open() { return this.view !== null; }

  update(life, dt) {
    for (const key of ["food", "water", "energy", "health"]) {
      const bar = $(`bar-${key}`);
      bar.style.width = `${Math.round(life[key])}%`;
      bar.parentElement.parentElement.classList.toggle("low", life[key] < 25);
    }
    const minutes = Math.floor(life.time * 24 * 60);
    const sky = life.havo, weather = sky ? ` · ${WEATHER[sky.kind].icon} ${Math.round(sky.temp)}°` : "";
    $("clock").textContent = `${life.day}-kun · ${monthOf(life.day)} · ${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(Math.floor(minutes % 60 / 10) * 10).padStart(2, "0")}${weather}`;
    $("money").textContent = som(life.money);
    this.slots.forEach((button, i) => {
      const id = TOOLS[i][0];
      button.classList.toggle("on", life.tool === id);
      if (id === "miltiq") button.hidden = !life.inv.miltiq;
      button.setAttribute("aria-pressed", life.tool === id);
      const note = id === "urug" ? `${CROPS[life.seed].name} ${life.inv[`urug_${life.seed}`] ?? 0}` : id === "leyka" ? `${life.can}/10` : "";
      const small = button.lastChild;
      if (small.textContent !== note) small.textContent = note;
    });
    if (this.toastTime > 0 && (this.toastTime -= dt) <= 0) $("toast").hidden = true;
  }

  toast(text, seconds = 3) {
    $("toast").textContent = touchText(text);
    $("toast").hidden = false;
    this.toastTime = seconds;
  }

  close() {
    this.view = null;
    $("panel").hidden = true;
  }

  /** Oynani chetga suradi (savdoda sotuvchi va qo'llar ko'rinib tursin). */
  dock(name) {
    $("panel").classList.add(name);
  }

  refresh() {
    this.view?.();
  }

  show(title, render) {
    $("panel").classList.remove("savdo");
    this.view = () => {
      $("panel-title").textContent = title;
      const body = $("panel-body");
      const scroll = body.scrollTop;
      body.replaceChildren(...render(this.hooks.life()));
      body.scrollTop = scroll;
    };
    this.view();
    $("panel").hidden = false;
  }

  row(label, detail, action, enabled, run) {
    const row = el("div", "row");
    const text = el("div");
    text.append(el("strong", "", label), el("span", "", detail));
    row.append(text);
    if (action) {
      const button = el("button", "", action);
      button.type = "button";
      button.disabled = !enabled;
      button.addEventListener("click", () => { run(); this.hooks.changed(); this.view?.(); });
      row.append(button);
    }
    return row;
  }

  shop(name, stock, id, sellOnly = false) {
    this.show(name, (life) => {
      const out = [el("p", "note", `Hamyonda: ${som(life.money)}. Narxlar har kuni o‘zgaradi.`)];
      const debt = life.debt?.[id];
      if (debt) out.push(this.row("Qarzingiz", som(debt.sum), "To‘lash", life.money >= debt.sum, () => this.hooks.repay(id)));
      if (stock.length && !sellOnly) out.push(el("h3", "", "Sotib olish"));
      for (const id of sellOnly ? [] : stock) {
        const cost = price(id, life.day, true), owned = ITEMS[id].wear && life.owned.includes(id);
        const animal = ITEMS[id].animal;
        const have = animal ? life.animals.filter((a) => a.kind === id).length : life.inv[id] ?? 0;
        out.push(this.row(ITEMS[id].name, owned ? "Sandiqda bor" : `${som(cost)} · sizda ${have}`, "Olish", !owned && life.money >= cost, () => (animal ? this.hooks.buyAnimal(id) : buy(life, id))));
      }
      if (stock.some((i) => ITEMS[i].animal) && life.animals.length) {
        out.push(el("h3", "", "Mollaringizni sotish"));
        for (const a of life.animals)
          out.push(this.row(ITEMS[a.kind].name, som(price(a.kind, life.day, false)), "Sotish", true, () => this.hooks.sellAnimal(a.uid)));
      }
      out.push(el("h3", "", "Sotish"));
      // ekin faqat olib kelingani sotiladi: belda yoki yaqindagi otda
      const horse = this.hooks.horseNear(), stored = [];
      for (const id of Object.keys(CROPS)) {
        const n = sellable(life, id, horse);
        if (n) out.push(this.row(ITEMS[id].name, `${n} dona · donasi ${som(price(id, life.day, false))}`, "Hammasini sotish", true, () => sellLoad(life, id, n, horse)));
        if (life.inv[id]) stored.push(`${ITEMS[id].name} ${life.inv[id]}`);
      }
      if (stored.length) out.push(el("p", "note", `Omborda: ${stored.join(", ")}. Sotish uchun uyingizdagi ombordan yuklab keling.`));
      const goods = Object.keys(life.inv).filter((id) => ITEMS[id].sell && !isCrop(id));
      if (!goods.length && !total(load(life).back) && !stored.length) out.push(el("p", "note", "Sotadigan narsa yo‘q. Ekin yig‘ing, o‘t o‘ring yoki asal oling."));
      for (const id of goods) {
        const n = life.inv[id];
        out.push(this.row(ITEMS[id].name, `${n} dona · donasi ${som(price(id, life.day, false))}`, "Hammasini sotish", true, () => sell(life, id, n)));
      }
      return out;
    });
  }

  wardrobe() {
    this.show("Sandiq", (life) => {
      const out = [el("h3", "", "Bosh kiyim")];
      for (const [id, name] of [["doppi", "Do‘ppi"], ["telpak", "Telpak"], ["salla", "Salla"]]) {
        const have = id === "doppi" || life.owned.includes(id);
        out.push(this.row(name, have ? (life.hat === id ? "Kiyib turibsiz" : "Sandiqda") : "Bozordan sotib oling", "Kiyish", have && life.hat !== id, () => { life.hat = id; }));
      }
      out.push(el("h3", "", "Ust kiyim"));
      const have = life.owned.includes("chopon");
      out.push(this.row("Uzun chopon", have ? "Kechasi sovuqdan saqlaydi" : "Bozordan sotib oling. Kechasi sovuqdan saqlaydi", life.coat ? "Yechish" : "Kiyish", have, () => { life.coat = !life.coat; }));
      return out;
    });
  }

  calendar() {
    this.show("Taqvim va mahalla", (life) => {
      const season = seasonOf(life.day), sky = life.havo;
      const out = [el("p", "note", `Bugun: ${life.day}-kun, ${monthOf(life.day)}. ${SEASONS[season]}: ${dayOfSeason(life.day) + 1}-kun (${seasonLength()} kundan).`)];
      if (sky) out.push(el("p", "note", `${WEATHER[sky.kind].icon} ${WEATHER[sky.kind].name}, ${Math.round(sky.temp)}°C${sky.cover > 0.1 ? ", yer qorli" : sky.wet > 0.5 ? ", yer loy" : ""}. ${SEASON_TIPS[season]}`));
      if (this.hooks.season) out.push(this.row("Fasl uzunligi", `Hozir bir fasl ${seasonLength()} o‘yin kuni (bir kun — 12 daqiqa)`, `${LENGTHS[(LENGTHS.indexOf(seasonLength()) + 1) % LENGTHS.length]} kunga o‘tkazish`, true, () => { this.hooks.season(); setTimeout(() => this.calendar()); }));
      out.push(el("h3", "", "Yaqin bayramlar"));
      for (const { in: days, holiday } of upcoming(life.day))
        out.push(this.row(holiday.name, `${days ? `${days} kundan keyin` : "Bugun, choyxona oldida"} · ${holiday.date}`));
      out.push(el("h3", "", "Mahalla"));
      out.push(this.row("Rais Ilhom aka", "Bayram va tadbirlarni o‘tkazadi"));
      out.push(this.row("Posbon Botir aka", "Tartibni saqlaydi; qoidabuzarni 2–3 kunga qamaydi"));
      out.push(this.row("Bozor", "Sotuvchilar. Nasiya so‘rash mumkin (T)"));
      out.push(this.row("Choyxona", "Yig‘in va suhbat joyi"));
      if (this.hooks.book) out.push(this.row("Nasl daftari", "Oilangiz, avlodlar va vaqt tezligi", "Ochish", true, () => setTimeout(this.hooks.book)));
      return out;
    });
  }

  bag() {
    this.show("Xurjun", (life) => {
      const out = [el("p", "note", `${som(life.money)}. Urug‘ turini R bilan almashtiring.`)];
      const ids = Object.keys(life.inv);
      if (!ids.length) out.push(el("p", "note", "Xurjun bo‘sh."));
      const yuk = load(life);
      if (total(yuk.back)) out.push(el("p", "note", `Belda: ${describe(yuk.back)}.`));
      if (total(yuk.horse)) out.push(el("p", "note", `Otda: ${describe(yuk.horse)}.`));
      out.push(el("p", "note", `Uydagi ko‘zada: ${water(life)} kosa suv.`));
      for (const id of ids) {
        const item = ITEMS[id];
        out.push(this.row(item.name, `${life.inv[id]} dona`, item.food ? "Yeyish" : item.sapling ? "O‘tqazish" : null, true, () => (item.sapling ? this.hooks.plant(id) : eat(life, id))));
      }
      out.push(el("h3", "", "O‘yin"));
      out.push(this.row("Saqlash", "O‘yin o‘zi saqlanib boradi", this.sure ? "Rostdan ham o‘chirilsin" : "Boshidan boshlash", true, () => {
        if (this.sure) this.hooks.reset();
        this.sure = true;
      }));
      return out;
    });
  }
}
