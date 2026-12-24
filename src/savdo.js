// Bozor savdosi: narx so'rash, savdolashish, pulni sanab berish, qaytim va molni qo'lma-qo'l olish.
// Yuqoridagi qism sof hisob (Node'da sinaladi), pastdagi Savdo sinfi oynani va harakatni boshqaradi.

/** ask — aytadigan narxi, floor — oxirgi chegarasi (bozor narxiga nisbatan), patience — necha marta tortishadi. */
export const TRAITS = {
  saxiy: { ask: 1.1, floor: 0.86, patience: 4 },
  xushchaqchaq: { ask: 1.2, floor: 0.9, patience: 3 },
  qattiq: { ask: 1.12, floor: 0.99, patience: 2 },
  ayyor: { ask: 1.38, floor: 0.93, patience: 3 },
};

export function vendorTrait(name) {
  const keys = Object.keys(TRAITS);
  return keys[[...name].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 11) % keys.length];
}

export const BILLS = [200000, 100000, 50000, 20000, 10000, 5000, 1000, 500, 100];

/** Qaytim qaysi qog'ozlarda beriladi. */
export function change(sum) {
  const out = [];
  for (const b of BILLS) while (sum >= b) { out.push(b); sum -= b; }
  return out;
}

const round = (n) => Math.round(n / 100) * 100;

/**
 * Savdo holati (bir dona uchun). side: 1 — siz olyapsiz (narx tushadi), -1 — siz sotyapsiz (narx ko'tariladi).
 * loyal: 0..0.14 — doimiy mijozga imtiyoz.
 */
export function startDeal(base, trait, loyal = 0, side = 1) {
  const t = TRAITS[trait];
  if (side > 0) {
    const ask = round(base * t.ask * (1 - loyal));
    return { side, ask, limit: Math.min(ask, round(base * t.floor * (1 - loyal))), patience: t.patience, closed: false };
  }
  // sotib olayotganda: past boshlaydi, ko'pi bilan limitgacha ko'taradi
  const ask = round(base * (2 - t.ask) * (1 + loyal));
  return { side, ask, limit: Math.max(ask, round(base * (2.02 - t.floor) * (1 + loyal))), patience: t.patience, closed: false };
}

/** Sizning taklifingiz (bir donasi). Natija: {kind: "rozi"|"taklif"|"uzoq"|"oxirgi"|"yoq", price} */
export function negotiate(deal, offer) {
  const s = deal.side, v = s * offer, ask = s * deal.ask, limit = s * deal.limit;
  if (deal.closed) return { kind: "yoq", price: deal.ask };
  if (v >= ask) return { kind: "rozi", price: deal.ask };
  if (deal.patience <= 0) {
    if (v >= limit) return { kind: "rozi", price: offer };
    deal.closed = true;
    return { kind: "yoq", price: deal.ask };
  }
  if (v >= limit && (deal.patience === 1 || v >= ask - (ask - limit) * 0.35)) return { kind: "rozi", price: offer };
  const far = s > 0 ? offer < deal.limit * 0.6 : offer > deal.limit * 1.5;
  const next = v >= limit ? (ask + v) / 2 : ask - (ask - limit) * 0.4;
  deal.ask = s * Math.max(limit, round(next * s) * s);
  deal.patience--;
  return { kind: far ? "uzoq" : deal.patience <= 0 ? "oxirgi" : "taklif", price: deal.ask };
}

const UNITS = { nol: 0, bir: 1, ikki: 2, uch: 3, "to'rt": 4, besh: 5, olti: 6, yetti: 7, sakkiz: 8, "to'qqiz": 9, "o'n": 10, yigirma: 20, "o'ttiz": 30, qirq: 40, ellik: 50, oltmish: 60, yetmish: 70, sakson: 80, "to'qson": 90 };

/** "10 ming", "10000", "o'n ikki ming", "bir yarim ming", "350 mingga", "1 million" → son. Topilmasa null. */
export function parseSum(text) {
  const words = String(text).toLowerCase().replace(/[ʻʼ‘’`´]/g, "'").replace(/(\d)[\s.](?=\d{3}\b)/g, "$1")
    .replace(/(\d),(\d)/g, "$1.$2").match(/\d+(?:\.\d+)?|[a-z']+/g) ?? [];
  let total = 0, part = 0, found = false;
  for (const w of words) {
    if (/^\d/.test(w)) { part += Number(w); found = true; continue; }
    const unit = Object.keys(UNITS).find((u) => w === u);
    if (unit !== undefined) { part += UNITS[unit]; found = true; continue; }
    if (w.startsWith("yuz")) { part = (part || 1) * 100; found = true; } else if (w.startsWith("yarim")) { part += 0.5; found = true; } else if (w.startsWith("ming")) { total += (part || 1) * 1000; part = 0; found = true; } else if (w.startsWith("million")) { total += (part || 1) * 1000000; part = 0; found = true; }
  }
  return found && total + part > 0 ? Math.round(total + part) : null;
}

// ---------------------------------------------------------------- o'yindagi oyna
const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const som = (n) => `${Math.round(n).toLocaleString("ru-RU")} so‘m`;
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const GREET = {
  saxiy: ["Keling, keling! Nima kerak, uka?", "Xush kelibsiz, ko‘ring, tanlang."],
  xushchaqchaq: ["Voy, mehmon keldi! Nimani ko‘rsatay?", "Keling, bugun omadingiz bor!"],
  qattiq: ["Ha, nima olasiz?", "Marhamat. Narxim aniq."],
  ayyor: ["Eng zo‘ri menda! Nima kerak?", "Sizga o‘xshagan yigitga maxsus narx!"],
};
const REPLY = {
  buy: {
    rozi: ["Mayli, qo‘l tashlang! {p}.", "Bo‘ldi, siz uchun {p}.", "Kelishdik: {p}."],
    taklif: ["Yo‘q-ye, {p} bera qoling.", "{p} qilaylik, shu insof.", "Tannarxiga yaqin: {p}."],
    uzoq: ["Hazillashyapsizmi?! {p}dan kam bo‘lmaydi.", "Bu pulga olib bo‘pti! {p}."],
    oxirgi: ["Oxirgi narxim {p}. Undan pastiga yo‘q.", "{p}. Boshqa tortishmaymiz."],
    yoq: ["Bo‘ldi, bu narxga bermayman. Boshqa joydan qidiring."],
  },
  sell: {
    rozi: ["Mayli, {p}ga olaman.", "Kelishdik, {p}.", "Bo‘pti, {p} beraman."],
    taklif: ["Qimmat-ku! {p} beraman.", "{p}, bundan oshig‘i zarar."],
    uzoq: ["Osmondan keling-da! Ko‘pi {p}.", "Unday narx qayerda bor? {p}."],
    oxirgi: ["Oxirgisi {p}. Xohlasangiz bering.", "{p} — boshqa qo‘shmayman."],
    yoq: ["Yo‘q, olmayman. Boshqaga soting."],
  },
};

export class Savdo {
  /**
   * deps: {ui, life, social, law, ITEMS, price, add, take, bump, isCrop}
   * hooks: perform(kind, dur, fn, during), acting(), face(person), stage(person, qism, t), end(person), buyAnimal(kind, sum), sold(), changed()
   */
  constructor(deps, hooks) {
    Object.assign(this, deps, { hooks, v: null, anim: null });
  }

  /** Sotuvchining shu yigit haqidagi daftari. */
  record(name) {
    const all = (this.life.savdo ??= {});
    return (all[name] ??= { buys: 0, day: 0, closed: [] });
  }

  loyalty(name, c) {
    const rel = c ? this.social.relation(c) : { f: 0 };
    return Math.min(0.1, this.record(name).buys * 0.015) + (rel.f >= 40 ? 0.04 : 0);
  }

  /** Bugungi narx (bir donasi) — sotuvchidan og'zaki so'raganda ham shu aytiladi. */
  quote(person, id, c) {
    return startDeal(this.price(id, this.life.day, true), vendorTrait(person.name), this.loyalty(person.name, c)).ask;
  }

  say(text, mood = "tinch") {
    this.v.line = text;
    if (this.v.c) this.social.shout(this.v.c, text, mood);
  }

  open(person, id) {
    const c = this.social.villagers.find((v) => v.id === id) ?? null;
    const trait = vendorTrait(person.name), rec = this.record(person.name);
    if (rec.day !== this.life.day) Object.assign(rec, { day: this.life.day, closed: [] });
    this.v = { person, id, c, trait, stage: "tanlash", item: null, qty: 1, deal: null, hand: 0, line: "" };
    this.hooks.face(person);
    if (c && this.social.relation(c).a >= 60) {
      this.v.stage = "yoq";
      this.say("Siz bilan savdom yo‘q! Boring!", "jahldor");
    } else this.say(rec.buys >= 3 ? "Ha, doimiy mijozim! Sizga alohida narx qilaman." : pick(GREET[trait]), "xursand");
    this.show();
  }

  show() {
    this.ui.show(this.v.person.name, () => this.render());
    this.ui.dock("savdo");
  }

  /** So'rov: buyum tanlandi, sotuvchi narx aytadi. */
  ask(item, side = 1) {
    const v = this.v, rec = this.record(v.person.name), key = `${side}:${item}`;
    const deal = startDeal(this.price(item, this.life.day, side > 0), v.trait, this.loyalty(v.person.name, v.c), side);
    Object.assign(v, { item, side, deal, key, stage: "kelishuv", qty: side > 0 ? 1 : this.life.inv[item] ?? 1, hand: 0 });
    deal.closed = rec.closed.includes(key);
    const name = this.ITEMS[item].name;
    if (deal.closed) this.say(`Aytdim-ku, bugun ${name.toLowerCase()} bo‘yicha gap tugadi.`, "xafa");
    else this.say(side > 0 ? `${name} — donasi ${som(deal.ask)}. Olasizmi?` : `${name}ga donasiga ${som(deal.ask)} beraman.`);
  }

  /** Jami summa taklifi. */
  offer(total) {
    const v = this.v, { deal } = v;
    if (!total || !deal) return this.say("Qancha? Aniq ayting, uka.");
    const result = negotiate(deal, total / v.qty);
    const sum = round(result.price * v.qty);
    const bank = REPLY[v.side > 0 ? "buy" : "sell"][result.kind];
    this.say(pick(bank).replace("{p}", som(result.kind === "rozi" ? sum : result.price * v.qty)), result.kind === "uzoq" ? "jahldor" : result.kind === "rozi" ? "xursand" : "tinch");
    if (result.kind === "uzoq" && v.c) {
      const rel = this.social.relation(v.c);
      rel.a = Math.min(100, rel.a + 7);
      this.social.save();
    }
    if (result.kind === "yoq") this.record(v.person.name).closed.push(v.key);
    if (result.kind === "rozi") this.agree(sum);
  }

  agree(sum) {
    const v = this.v;
    v.total = sum;
    v.stage = v.side > 0 ? "tolov" : "sotish";
    v.hand = 0;
  }

  /** Matn bilan: "arzonroq", "o'n mingga bering", "bo'pti" … */
  text(input) {
    const low = input.toLowerCase(), v = this.v;
    const sum = parseSum(input);
    if (sum) return this.offer(sum < 1000 && v.deal.ask * v.qty > 5000 ? sum * 1000 : sum);
    if (/(rozi|bo.?pti|mayli|olaman|sotaman|kelishdik|xo.?p)/.test(low)) return this.accept();
    if (/(arzon|tushing|qimmat|kamroq)/.test(low)) return this.offer(v.deal.ask * v.qty * 0.85);
    if (/(qimmatroq|qo.?shing|ko.?proq|oshiring)/.test(low)) return this.offer(v.deal.ask * v.qty * 1.15);
    if (/(qancha|narx|necha)/.test(low)) return this.say(`${som(v.deal.ask * v.qty)} bo‘ladi.`);
    this.say("Narx gapini ayting: necha pul berasiz?");
  }

  accept() {
    const v = this.v;
    if (v.deal.closed) return this.say("Bugun bo‘lmaydi, ertaga keling.", "xafa");
    this.agree(round(v.deal.ask * v.qty));
    this.say(v.side > 0 ? `Yaxshi. ${som(v.total)} bo‘ladi.` : `Xo‘p, ${som(v.total)} sanab beraman.`, "xursand");
  }

  /** Pul uzatildi: yetarli bo'lsa sotuvchi sanab, qaytim va molni beradi. */
  pay() {
    const v = this.v;
    if (v.hand < v.total) return this.say(`Yana ${som(v.total - v.hand)} kam-ku, uka.`);
    if (v.hand > this.life.money || this.hooks.acting()) return;
    const deal = { ...v, back: v.hand - v.total };
    v.stage = "beryapti";
    this.say("Sanab olay…");
    this.animate(deal, () => {
      // pul va mol bir vaqtda almashadi (tirik molni bazaar.buy o'zi hisoblaydi)
      const info = this.ITEMS[deal.item];
      if (info.animal) this.hooks.buyAnimal(deal.item, deal.total);
      else {
        this.life.money -= deal.total;
        if (info.wear) this.life.owned.push(deal.item);
        else this.add(this.life, deal.item, deal.qty);
        this.bump(this.life, `bought_${deal.item}`, deal.qty);
      }
      this.done(deal);
      const bills = change(deal.back);
      this.say(deal.back ? `Mana molingiz, qaytimi ${som(deal.back)} (${bills.length} ta qog‘oz). Barakasini bersin!` : "Mana molingiz. Barakasini bersin!", "xursand");
      this.ui.toast(`${info.name}${deal.qty > 1 ? ` × ${deal.qty}` : ""} olindi. To‘landi ${som(deal.total)}${deal.back ? `, qaytim ${som(deal.back)}` : ""}.`, 5);
    });
  }

  /** Siz sotyapsiz: sotuvchi pul sanab beradi. */
  give() {
    const v = this.v;
    if ((this.life.inv[v.item] ?? 0) < v.qty || this.hooks.acting()) return;
    const deal = { ...v };
    v.stage = "beryapti";
    this.say("Ko‘ray-chi… ha, bo‘ladi.");
    this.animate(deal, () => {
      if (!this.take(this.life, deal.item, deal.qty)) return;
      this.life.money += deal.total;
      this.bump(this.life, `sold_${deal.item}`, deal.qty);
      this.bump(this.life, "earned", deal.total);
      this.done(deal);
      this.say(`Sanab oling: ${som(deal.total)}.`, "xursand");
      this.ui.toast(`Sotildi: ${this.ITEMS[deal.item].name} × ${deal.qty} — ${som(deal.total)}.`, 4);
    });
  }

  done(deal) {
    this.record(deal.person.name).buys++;
    if (deal.c) {
      const rel = this.social.relation(deal.c);
      rel.f = Math.min(100, rel.f + 2);
      this.social.note(deal.c, "xarid", "yigit sizdan savdo qildi");
    }
    this.hooks.changed();
  }

  /** 2.4 soniyalik almashuv: pul bir tomonga, mol narigi tomonga. */
  animate(deal, commit) {
    this.anim = { deal, finished: false };
    this.hooks.face(deal.person);
    this.hooks.perform("uzat", 2.4, () => {
      commit();
      if (this.v?.person === deal.person) {
        Object.assign(this.v, { stage: "tanlash", deal: null, hand: 0 });
        if (this.ui.open) this.ui.refresh();
      }
    }, (t) => {
      this.hooks.stage(deal, t);
      if (t >= 1) this.finish();
    });
  }

  finish() {
    if (!this.anim) return;
    this.hooks.end(this.anim.deal.person);
    this.anim = null;
  }

  update() {
    // harakat uzilib qolsa (hushdan ketish, hibs): sotuvchini bo'shatadi, pul va mol o'zgarmaydi
    if (this.anim && !this.hooks.acting()) {
      this.finish();
      if (this.v?.stage === "beryapti") this.v.stage = "tanlash";
    }
  }

  // ------------------------------------------------------------ ko'rinish
  button(label, run, enabled = true, ghost = false) {
    const b = el("button", ghost ? "ghost" : "", label);
    b.type = "button";
    b.disabled = !enabled;
    b.addEventListener("click", () => { run(); this.hooks.changed(); this.ui.refresh(); });
    return b;
  }

  group(...items) {
    const box = el("div", "choices");
    box.append(...items);
    return box;
  }

  render() {
    const v = this.v, life = this.life, items = this.ITEMS, out = [];
    out.push(el("p", "say", v.line), el("p", "note", `Hamyoningizda: ${som(life.money)}`));
    if (v.stage === "tanlash") {
      const debt = life.debt?.[v.id];
      if (debt) out.push(this.ui.row("Qarzingiz", som(debt.sum), "To‘lash", life.money >= debt.sum, () => this.law.repay(v.id)));
      const stock = v.person.shop ?? [];
      if (stock.length) out.push(el("h3", "", "Rastadagi mollar"));
      for (const id of stock) {
        const owned = items[id].wear && life.owned.includes(id);
        const have = items[id].animal ? life.animals.filter((a) => a.kind === id).length : life.inv[id] ?? 0;
        out.push(this.ui.row(items[id].name, owned ? "Sandiqda bor" : `sizda ${have}`, "Narxini so‘rash", !owned, () => this.ask(id)));
      }
      const goods = Object.keys(life.inv).filter((id) => items[id].sell && !this.isCrop(id));
      if (goods.length) out.push(el("h3", "", "Sizda sotadigan narsa"));
      for (const id of goods) out.push(this.ui.row(items[id].name, `${life.inv[id]} dona`, "Sotmoqchiman", true, () => this.ask(id, -1)));
      out.push(this.group(this.button("Otdagi yuk va tirik mol", () => this.hooks.loads(v.person, v.id), true, true)));
    } else if (v.stage === "kelishuv") {
      const info = items[v.item], closed = v.deal.closed;
      out.push(el("h3", "", v.side > 0 ? `${info.name}: olasiz` : `${info.name}: sotasiz`));
      const max = v.side > 0 ? (info.animal || info.wear ? 1 : 20) : life.inv[v.item] ?? 1;
      if (max > 1) out.push(this.group(this.button("−", () => { v.qty = Math.max(1, v.qty - 1); }, v.qty > 1, true), el("strong", "qty", `${v.qty} dona`), this.button("+", () => { v.qty = Math.min(max, v.qty + 1); }, v.qty < max, true)));
      out.push(el("p", "price", som(v.deal.ask * v.qty)));
      out.push(this.group(
        this.button("Roziman", () => this.accept(), !closed),
        this.button(v.side > 0 ? "Arzonroq bering" : "Qimmatroq bering", () => this.offer(v.deal.ask * v.qty * (v.side > 0 ? 0.85 : 1.15)), !closed, true),
        this.button("Voz kechish", () => { v.stage = "tanlash"; this.say("Ixtiyoringiz."); }, true, true),
      ));
      const form = el("form", "offer"), input = el("input");
      input.type = "text";
      input.placeholder = v.side > 0 ? "Narxim: masalan, 8 ming" : "Men so‘ragan narx";
      input.setAttribute("aria-label", "Narx taklifi");
      input.disabled = closed;
      input.addEventListener("keydown", (e) => { if (e.code === "Escape") this.ui.close(); });
      const send = el("button", "", "Aytish");
      send.disabled = closed;
      form.append(input, send);
      form.addEventListener("submit", (e) => { e.preventDefault(); if (input.value.trim()) this.text(input.value); this.hooks.changed(); this.ui.refresh(); });
      out.push(form);
    } else if (v.stage === "tolov") {
      out.push(el("p", "price", `To‘lov: ${som(v.total)}`), el("p", "note", `Qo‘lingizda sanab turganingiz: ${som(v.hand)}`));
      out.push(this.group(...BILLS.slice(0, 8).map((b) => this.button(b >= 1000 ? `${b / 1000} ming` : `${b}`, () => { v.hand += b; }, v.hand + b <= life.money, true))));
      out.push(this.group(
        this.button("Pulni uzatish", () => this.pay(), v.hand > 0),
        this.button("Aniq sanash", () => { v.hand = v.total; }, life.money >= v.total, true),
        this.button("Qaytarib olish", () => { v.hand = 0; }, v.hand > 0, true),
      ));
      const stock = items[v.item];
      out.push(this.group(
        this.button("Nasiyaga so‘rash", () => this.credit(), !stock.animal && !stock.wear && v.qty === 1, true),
        this.button("Voz kechish", () => { v.stage = "tanlash"; this.say("Mayli, o‘ylab ko‘ring."); }, true, true),
      ));
    } else if (v.stage === "sotish") {
      out.push(el("p", "price", `${v.qty} dona — ${som(v.total)}`));
      out.push(this.group(this.button("Molni berish", () => this.give()), this.button("Voz kechish", () => { v.stage = "tanlash"; this.say("Ixtiyoringiz."); }, true, true)));
    } else if (v.stage === "beryapti") out.push(el("p", "note", "Qo‘lma-qo‘l berilyapti…"));
    return out;
  }

  credit() {
    const v = this.v, rel = v.c && this.social.relation(v.c);
    if (!v.c || this.life.debt[v.id]) return this.say("Avval eski qarzni uzing.", "xafa");
    if (rel.a >= 40 || (rel.f < 10 && this.record(v.person.name).buys < 2)) return this.say("Tanimagan odamga nasiya yo‘q, uka.", "xafa");
    this.law.credit(v.c, v.item);
    v.stage = "tanlash";
    this.say("Mayli, ishonaman. Ertaga olib keling.", "tinch");
  }
}
