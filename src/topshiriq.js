// Sherzodning topshiriqlari: aytilgan ishni reja bilan, qadam-baqadam o'zi bajaradi.
// O'g'irlik, urish, pulini olish, bog'lab yerto'laga olib borish, mol haydab kelish, chalg'itish, dala ishlari.
import { height, inYard } from "./layout.js";
import { add, ITEMS, price } from "./life.js";
import { GUN, SHELLS } from "./ov.js";
import { CELLAR, TARGETS } from "./reja.js";
import { norm, parseOrder } from "./buyruq.js";

const DOOR = { x: CELLAR.x, z: CELLAR.z + 2.4 };
const ANIMALS = ["sigir", "qoy", "echki", "tovuq"];
const OWN = ["miltiq", "oq", "arqon", "niqob", "qulf"]; // ryukzakdagi mollari
const HOUSE_LOOT = ["non", "asal", "urug_bugdoy", "urug_qovun"];
const FARM = ["orish", "otorish", "sugorish", "ekish", "chopish", "yigish"];
const SCREAM = ["Voy dod! Niqobli odam!", "Hoy, odamlar! Yordam bering!", "Ko‘rdim! Niqoblini ushlanglar!"];

const som = (n) => `${Math.round(n).toLocaleString("ru-RU")} so‘m`;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => Math.round((a + Math.random() * (b - a)) / 1000) * 1000;

export class Errands {
  /** hooks: toast(matn, s), changed(), horse() */
  constructor({ ham, social, work, life, law, raid, bazaar, physics, hooks }) {
    Object.assign(this, { ham, social, work, life, law, raid, bazaar, physics, hooks });
    this.c = ham.c;
    this.data = ham.data;
    this.data.robbed ??= {};
    this.steps = [];
    this.bound = [];
    this.title = "";
    this.watching = this.waiting = false;
    this.player = social.player;
  }

  get busy() { return this.steps.length > 0; }
  status() { return this.busy ? `Sherzod: ${this.title}` : this.watching ? "Sherzod poylab turibdi" : ""; }

  // ---------------------------------------------------------------- buyruq
  /** Gap buyruq bo'lsa bajarishga kirishadi: {javob, walk}; bo'lmasa null. */
  command(text) {
    const order = parseOrder(text);
    if (this.law.jailed) return order ? { javob: "Sen qamoqdasan, brat. Avval chiqib ol." } : null;
    if (!order) return this.chores(text);
    return this[order.kind](order, text);
  }

  /** Yangi topshiriq: oldingisi to'xtatiladi, Sherzod yoningizdagi hamrohga aylanadi. */
  start(title, steps) {
    this.cancel();
    this.data.follow = true;
    this.ham.out = 0;
    this.waiting = this.watching = false;
    this.title = title;
    this.steps = steps;
    this.t = 0;
    this.entered = false;
    this.hooks.changed();
  }

  cancel() {
    const c = this.c;
    for (const [id, h] of Object.entries(this.raid.data.held)) {
      if (h.state !== "hamroh") continue;
      const p = c.body.root.position;
      this.raid.data.held[id] = { state: "bogliq", x: p.x, z: p.z, yaw: c.body.root.rotation.y };
    }
    if (c.mode === "ish") {
      this.work.release(c);
      this.work.hold(Object.assign(c, { jobs: null, mode: "tinch", back: null }));
    }
    c.body.root.visible = true;
    c.path = null;
    this.steps = [];
  }

  // ---------------------------------------------------------------- do'stlik
  lend(order) { return { javob: this.ham.lend(order.item, order.sum) }; }
  gift(order) { return { javob: this.ham.gift(order.item) }; }
  repay() { return { javob: this.ham.repay() }; }

  finish() {
    this.ham.bond(3);
    this.steps = [];
    this.c.path = null;
    this.hooks.changed();
  }

  // ---------------------------------------------------------------- qadamlar
  say(text, mood = "shivir") {
    return () => { this.social.shout(this.c, text, mood, false); return true; };
  }

  plan(...lines) {
    return () => { this.hooks.toast(`Sherzod rejasi: ${lines.map((l, i) => `${i + 1}) ${l}`).join(" → ")}`, 8); return true; };
  }

  /** Nishonga boradi. Juda uzoq bo'lsa (va siz ko'rmayotgan bo'lsangiz) qisqa yo'ldan yaqinlashadi. */
  go(spot, reach = 1.1, speed = 4.8) {
    let time = 0;
    return (dt) => {
      const c = this.c, p = c.body.root.position, goal = spot();
      if (!goal) return true;
      c.body.root.visible = true;
      // hovli ilingan: devordan oshib o'tadi
      if (this.hooks.closed?.() && inYard(p) !== inYard(goal)) this.ham.place(goal.x, goal.z);
      const far = gap(p, goal);
      if (time === 0 && far > 55 && gap(p, this.player) > 30) this.near(goal, 22);
      time += dt;
      if (gap(p, goal) <= reach) return true;
      if (time > 100) { this.near(goal, Math.max(0, reach - 0.3)); return true; }
      c.speed = 0;
      this.work.go(c, goal.x, goal.z, dt, speed, Math.min(reach, 0.9));
      c.body.animate(dt, c.speed);
      return false;
    };
  }

  /** Nishondan `away` metr narida (imkon bo'lsa siz tomonda emas) paydo bo'ladi. */
  near(goal, away) {
    const base = turn(goal, this.player) + Math.PI;
    let at = goal;
    for (let i = 0; i < 12 && away > 0; i++) {
      const a = base + i * 0.52, x = goal.x + Math.sin(a) * away, z = goal.z + Math.cos(a) * away;
      if (this.work.nav.free(x, z)) { at = { x, z }; break; }
    }
    this.ham.place(at.x, at.z);
  }

  /** Harakat: anim sekund davomida, o'rtasida hit(). */
  act(anim, seconds, hit, face) {
    let time = 0, done = false;
    return (dt) => {
      const c = this.c, at = face?.();
      time += dt;
      if (at) c.body.root.rotation.y = turn(c.body.root.position, at);
      const k = Math.min(1, time / seconds);
      if (anim === "chok") c.body.squat(0.3, 1);
      else if (anim) c.body.work(anim, k);
      else c.body.animate(dt, 0);
      if (!done && k >= 0.55) { done = true; hit?.(); }
      return k >= 1;
    };
  }

  /** Guvoh bo'lsa biroz kutadi (puxta ishlaydi). */
  clear(target, spot) {
    let time = 0, told = false;
    return (dt) => {
      time += dt;
      const c = this.c, seen = this.witness(spot(), target);
      if (!seen || time > 8) return true;
      if (!told) { told = true; this.social.shout(c, "Sss… odam bor. Ketishini kutamiz.", "shivir", false); }
      c.body.root.rotation.y = turn(c.body.root.position, spot());
      c.body.animate(dt, 0);
      return false;
    };
  }

  /** O'ljani sizga keltiradi. */
  deliver(give) {
    return [this.go(() => this.player, 2.2, 5.2), this.act("uzat", 1.2, give, () => this.player)];
  }

  // ---------------------------------------------------------------- guvohlar va nishon
  witness(at, target) {
    const hour = (this.life.time * 24) % 24, reach = hour >= 21 || hour < 5 ? 6 : 10;
    return this.social.all().find((o) => {
      if (o === this.c || o === target || o.sirdosh || o.raid || o.child || o.asleep || o.thief || o.mode === "yiqildi" || !o.body.root.visible) return false;
      const p = o.body.root.position, d = gap(p, at);
      if (d > reach) return false;
      const yaw = o.body.root.rotation.y;
      return ((at.x - p.x) * Math.sin(yaw) + (at.z - p.z) * Math.cos(yaw)) / (d || 1) > 0.35
        && !this.physics.blocked({ x: p.x, y: p.y + 1.4, z: p.z }, { x: at.x, y: p.y + 1.2, z: at.z });
    }) ?? null;
  }

  /** Ko'rib qolishsa: yoningizda bo'lsangiz posbon sizni ham sherik deb biladi. */
  exposed(at, target, reason, value) {
    const seen = this.witness(at, target);
    if (!seen) return false;
    this.social.shout(seen, pick(SCREAM), "gazabda", true, true);
    if (gap(this.player, at) < 10) this.law.report(reason, value, seen);
    else this.hooks.toast("Ko‘rib qolishdi, lekin niqobdagini tanishmadi. Siz uzoqda edingiz — shubha sizga tushmadi.", 6);
    return true;
  }

  adult(o) {
    return !o.child && !o.sirdosh && !o.thief && !o.raid && (!o.puppet || o.chief);
  }

  /** Buyruqdagi odam: ismi, lavozimi yoki "uni" (oldingizdagi). */
  find(order, text) {
    if (order.who === "rais" || order.who === "posbon") return this.raid.man(order.who);
    const near = (list) => list.sort((a, b) => gap(a.body.root.position, this.player) - gap(b.body.root.position, this.player))[0] ?? null;
    const words = norm(text).split(/[^a-z]+/);
    const all = this.social.all();
    if (order.who?.startsWith("vendor")) {
      const role = order.who.split(":")[1];
      return near(all.filter((o) => o.person?.kind === "vendor" && (!role || norm(o.name).includes(role))));
    }
    const skip = ["rais", "sherik", "novvoy", "qassob", "posbon"];
    const named = all.filter((o) => {
      const first = norm(o.name?.split(" ")[0]);
      return first.length >= 3 && !skip.includes(first) && words.some((w) => w.startsWith(first));
    });
    if (named.length) return near(named);
    const around = all.filter((o) => this.adult(o) && o.body.root.visible && o.mode !== "yiqildi" && gap(o.body.root.position, this.player) < 25);
    const yaw = this.ham.hooks.yaw();
    const front = around.filter((o) => {
      const p = o.body.root.position, d = gap(p, this.player) || 1;
      return ((p.x - this.player.x) * Math.sin(yaw) + (p.z - this.player.z) * Math.cos(yaw)) / d > 0.6;
    });
    return near(front.length ? front : around);
  }

  refuse(o) {
    if (!o) return "Kimni, brat? Yonida tur yoki ismini ayt.";
    if (o.child) return "Bolaga tegmayman, brat. Boshqa ish ayt.";
    if (!this.adult(o) && !o.raid) return "U hozir odamlar ko‘z o‘ngida band, brat. Keyinroq.";
    if (o.raid) return "U allaqachon qo‘limizda, brat.";
    return null;
  }

  /** Nishon orqasidagi joy (uyda bo'lsa eshigi oldi). */
  behind(o) {
    return () => {
      if (o.house && o.indoors) return this.work.doorway({ house: o.house })?.out ?? o.body.root.position;
      const p = o.body.root.position, yaw = o.body.root.rotation.y;
      const spot = { x: p.x - Math.sin(yaw) * 0.9, z: p.z - Math.cos(yaw) * 0.9 };
      return this.work.nav.free(spot.x, spot.z) ? spot : p;
    };
  }

  knockout(o) {
    const at = o.body.root.position;
    if (o.officer) Object.assign(o, { down: 12, path: null, punch: 0 });
    else {
      this.social.interrupt(o);
      Object.assign(o, { mode: "yiqildi", timer: 0, hits: 0, punch: 0, gesture: 0, asleep: false, path: null });
      this.work.hold(o);
      if (o.person) o.person.busy = true;
    }
    this.social.note(o, "urdi", "niqobli odam sizni urib yiqitdi");
    if (!o.indoors) this.social.crowd?.start(at, o, `niqobli odam ${o.name}ni urib yiqitdi`);
  }

  /** Yaqinlashib bir zarba bilan yiqitadi. */
  strike(o, now, value = 30000) {
    const spot = () => o.body.root.position;
    let inside = false;
    return [
      this.go(this.behind(o), 3.5),
      ...(now ? [] : [this.clear(o, spot)]),
      this.go(this.behind(o), 1.2, 3),
      () => { inside = o.house && o.indoors; if (inside) { this.c.body.root.visible = false; this.hooks.toast("Sherzod eshikdan sirg‘alib kirdi…", 4); } return true; },
      this.act("musht", 0.6, null, spot),
      this.act("tepki", 0.8, () => {
        this.c.body.root.visible = true;
        if (o.mode !== "yiqildi" && !(o.down > 0)) this.knockout(o);
        this.exposed(spot(), o, `sherigingiz ${o.name}ni urib yiqitdi`, value);
      }, spot),
    ];
  }

  purse(o) {
    const id = o.chief ? "rais" : o.officer ? "posbon" : null;
    if (id) return this.raid.ready(id) ? TARGETS[id].money : 0;
    if (this.data.robbed[o.id] === this.life.day) return 0;
    return o.job === "kambagal" ? between(1000, 3000) : o.person?.kind === "vendor" ? between(30000, 150000) : between(5000, 45000);
  }

  emptyPurse(o, sum) {
    const id = o.chief ? "rais" : o.officer ? "posbon" : null;
    if (id) this.raid.data.robbed[id] = this.life.day;
    else this.data.robbed[o.id] = this.life.day;
    this.got = sum;
  }

  pay() {
    const sum = this.got ?? 0;
    this.got = 0;
    if (!sum) return this.hooks.toast("Sherzod: “Cho‘ntagi bo‘sh ekan, brat.”", 5);
    this.life.money += sum;
    this.law.take({ money: sum });
    this.hooks.toast(`Sherzod sizga ${som(sum)} uzatdi.`, 6);
    this.hooks.changed();
  }

  // ---------------------------------------------------------------- urish va pul
  beat(order, text) {
    const o = this.find(order, text), no = this.refuse(o);
    if (no) return { javob: no };
    const take = order.money;
    this.start(`${o.name}ni ${take ? "urib pulini olgani" : "urgani"} ketyapti`, [
      this.plan("poylayman", "orqasidan boraman", "yiqitaman", ...(take ? ["pulini olaman"] : []), "qaytaman"),
      ...this.strike(o, order.now),
      ...(take ? [this.act("chok", 2, () => this.emptyPurse(o, this.purse(o)), () => o.body.root.position), ...this.deliver(() => this.pay())]
        : [this.say("Bo‘ldi. Yotibdi. Ketdik.")]),
    ]);
    return { javob: `${order.kill ? "Jon olmayman, brat — hushidan ketkazaman. " : ""}Bo‘pti. ${o.name} meniki, sen qarab tur.`, walk: true };
  }

  money(order, text) {
    const id = order.who;
    if ((id === "rais" || id === "posbon") && this.raid.held(id)?.state === "yertola") {
      this.start("yerto‘ladagi hamyonni olgani ketyapti", [this.go(() => DOOR, 1.2), this.act("chok", 1.5, () => this.raid.rob(id)), this.go(() => this.player, 2.2)]);
      return { javob: "Yerto‘ladan hamyonini olib kelaman.", walk: true };
    }
    const o = this.find(order, text), no = this.refuse(o);
    if (no) return { javob: no };
    const spot = () => o.body.root.position;
    this.start(`${o.name}ning pulini olgani ketyapti`, [
      this.plan("orqasiga o‘taman", "odam qaramagan paytni kutaman", "cho‘ntagiga tushaman", "senga olib kelaman"),
      this.go(this.behind(o), 3.5),
      ...(order.now ? [] : [this.clear(o, spot)]),
      this.go(this.behind(o), 1.1, 2),
      this.act("uzat", 1.4, () => {
        this.emptyPurse(o, this.purse(o));
        this.exposed(spot(), o, "sherigingiz cho‘ntak kesdi", 40000);
      }, spot),
      ...this.deliver(() => this.pay()),
    ]);
    return { javob: "Sezdirmay olaman, brat. Kutib tur.", walk: true };
  }

  // ---------------------------------------------------------------- o'g'irlik
  steal(order, text) {
    if (order.item && ANIMALS.includes(order.item)) return this.rustle(order.item);
    if (order.house || order.who === "rais" && !order.money) return this.burgle(order, text);
    if (order.who && !order.who.startsWith("vendor")) return this.money(order, text);
    const hour = (this.life.time * 24) % 24;
    if (!order.who && !order.item && (hour >= 20 || hour < 6)) return this.burgle(order, text);
    return this.stall(order, order.item, false);
  }

  vendors(order, item) {
    const role = order.who?.split(":")[1];
    return this.social.villagers
      .filter((o) => o.person?.kind === "vendor" && o.person.shop?.length && (!role || norm(o.name).includes(role)) && (!item || o.person.shop.includes(item)))
      .sort((a, b) => gap(a.person, this.player) - gap(b.person, this.player));
  }

  /** Peshtaxta: buy - pulini to'lab, aks holda sezdirmay. */
  stall(order, item, buy) {
    const v = this.vendors(order, item)[0];
    if (!v) return { javob: item ? `${ITEMS[item]?.name ?? item} sotadigan rasta topolmadim, brat.` : "Bunaqa rasta yo‘q, brat." };
    const person = v.person, rot = person.rot ?? 0;
    const back = { x: person.x - Math.sin(rot) * 1.3, z: person.z - Math.cos(rot) * 1.3 };
    const spot = () => (this.work.nav.free(back.x, back.z) ? back : person);
    const goods = item ? [item] : person.shop.filter((i) => !ITEMS[i].animal);
    if (!goods.length) return this.rustle(person.shop[0]);
    const got = [];
    let noticed = false;
    const take = () => {
      const id = goods[Math.floor(Math.random() * goods.length)], n = buy ? 1 : 2 + Math.floor(Math.random() * 2);
      if (buy) {
        const cost = price(id, this.life.day, true);
        if (this.life.money < cost) return;
        this.life.money -= cost;
        got.push([id, 1, cost]);
      } else {
        got.push([id, ITEMS[id].wear ? 1 : n, 0]);
        const shown = (person.stock ?? []).find((m) => m.visible);
        if (shown) shown.visible = false;
        noticed = this.exposed(spot(), v.body.root.visible ? null : v, `sherigingiz ${v.name} rastasidan o‘g‘irladi`, price(id, this.life.day, true) * n);
      }
    };
    this.start(`${v.name}ning rastasiga ketyapti`, [
      this.plan("rasta orqasiga o‘taman", "sotuvchi qaramaganda olaman", "senga olib kelaman"),
      this.go(spot, 1.2),
      ...(order.now || buy ? [] : [this.clear(v, spot)]),
      this.act("chok", 1.8, take, () => person),
      ...this.deliver(() => {
        if (!got.length) return this.hooks.toast("Sherzod: “Pul yetmadi, brat.”", 5);
        for (const [id, n] of got) for (let i = 0; i < n; i++) buy ? (ITEMS[id].wear ? this.law.gain(id) : add(this.life, id, 1)) : this.law.gain(id);
        const paid = got.reduce((s, g) => s + g[2], 0);
        this.hooks.toast(`Sherzod ${paid ? `${som(paid)}ga sotib oldi` : noticed ? "olib keldi (lekin ko‘rib qolishdi)" : "sezdirmay olib keldi"}: ${got.map(([id, n]) => `+${n} ${ITEMS[id].name}`).join(", ")}.`, 7);
        this.hooks.changed();
      }),
    ]);
    return { javob: buy ? "Olib kelaman, brat." : "Bazar yo‘q. Ko‘z ochib yumguncha olib kelaman.", walk: true };
  }

  /** Mol o'g'irlab, yetaklab keladi. */
  rustle(kind) {
    const v = this.vendors({}, kind)[0];
    if (!v) return { javob: "Bunaqa molni topolmadim, brat." };
    const spot = () => ({ x: v.person.x + 1.6, z: v.person.z });
    this.start(`${ITEMS[kind].name.toLowerCase()} o‘g‘irlagani ketyapti`, [
      this.plan("chorva bozoriga boraman", "egasi qaramaganda arqonini yechaman", "senga yetaklab kelaman"),
      this.go(spot, 1.2),
      this.clear(v, spot),
      this.act("chok", 2.5, () => this.exposed(spot(), null, "sherigingiz mol o‘g‘irladi", price(kind, this.life.day, true))),
      ...this.deliver(() => this.bazaar.buy(kind, 0)),
    ]);
    return { javob: "Mol haydaymiz, brat. Yetaklab kelaman.", walk: true };
  }

  burgle(order, text) {
    const words = norm(text).split(/[^a-z]+/);
    const houses = this.social.houses.filter((e) => e.id !== "uyim" && e.house.looted !== this.life.day);
    const called = houses.find((e) => e.family?.some((m) => words.some((w) => w.startsWith(norm(m.name.split(" ")[0])))));
    const by = (e) => gap(e.house.item, this.player);
    const entry = called ?? houses.filter((e) => by(e) > 8).sort((a, b) => by(a) - by(b))[0];
    const way = entry && this.work.doorway({ house: entry.house });
    const rais = order.who === "rais";
    const spot = rais ? () => this.raid.man("rais").body.root.position : () => way?.out;
    if (!rais && !way) return { javob: "Atrofda kiradigan uy qolmadi, brat." };
    let loot = null;
    this.start(rais ? "raisning uyiga ketyapti" : "uyga kirgani ketyapti", [
      this.plan("eshik oldida tinglayman", "sirg‘alib kiraman", "sandiqni ochaman", "senga olib kelaman"),
      this.go(spot, 1.2),
      ...(order.now ? [] : [this.clear(null, spot)]),
      () => { this.c.body.root.visible = false; return true; },
      (() => {
        let time = 0;
        return (dt) => {
          if ((time += dt) < 5) return false;
          this.c.body.root.visible = true;
          const owner = entry?.family?.find((m) => m.indoors && !m.asleep && !m.child);
          if (!rais && owner && Math.random() < 0.35) {
            this.social.shout(owner, "Voy o‘g‘ri! Uyimda niqobli odam!", "gazabda", true, true);
            if (gap(this.player, spot()) < 20) this.law.report("sherigingiz uyga o‘g‘irlikka tushdi", 30000, owner);
            return true;
          }
          if (entry && !rais) entry.house.looted = this.life.day;
          loot = { money: rais ? between(120000, 300000) : between(6000, 40000), item: Math.random() < 0.6 ? pick(HOUSE_LOOT) : null };
          return true;
        };
      })(),
      ...this.deliver(() => {
        if (!loot) return this.hooks.toast("Sherzod: “Uyg‘oq ekan, quruq qaytdim, brat.”", 5);
        this.life.money += loot.money;
        this.law.take({ money: loot.money });
        if (loot.item) this.law.gain(loot.item);
        this.hooks.toast(`Sherzod uydan olib keldi: ${som(loot.money)}${loot.item ? ` va ${ITEMS[loot.item].name}` : ""}.`, 7);
        this.hooks.changed();
      }),
    ]);
    return { javob: "Kechki mehmonman, brat. Iz qoldirmayman.", walk: true };
  }

  bring(order) {
    const id = order.item;
    if (ANIMALS.includes(id)) return this.rustle(id);
    if (!OWN.includes(id)) return this.stall(order, id, this.life.money >= price(id, this.life.day, true));
    if (id === "miltiq" && this.life.inv.miltiq) return { javob: "Temir o‘zingda bor-ku, brat." };
    if (this.ham.canGift(id)) return { javob: this.ham.gift(id) };
    const cost = id === "miltiq" ? GUN : id === "oq" ? SHELLS : price(id, this.life.day, true);
    if (this.life.money < cost) return { javob: `Bu ${som(cost)} turadi, pul yetmaydi. “Hamyonini ol” de — topib beraman.` };
    this.start(`ryukzakdan ${ITEMS[id].name.toLowerCase()} olyapti`, this.deliver(() => {
      this.life.money -= cost;
      add(this.life, id, id === "oq" ? 5 : 1);
      if (id === "miltiq") add(this.life, "oq", 5);
      this.hooks.toast(`Sherzod ryukzakdan ${ITEMS[id].name} berdi (${som(cost)}).`, 6);
      this.hooks.changed();
    }));
    return { javob: "Ryukzakda bor, brat. Mana.", walk: true };
  }

  // ---------------------------------------------------------------- bog'lash
  tie(order, text) {
    let id = order.who === "rais" || order.who === "posbon" ? order.who : null;
    if (!id) {
      // "uni bog'la" deyilganda oldingizdagi rais yoki posbon bo'lsa ham yerto'laga olib boriladi
      const o = this.find(order, text);
      id = o?.chief ? "rais" : o?.officer ? "posbon" : null;
      if (!id) return this.tieUp(order, text, o);
    }
    const o = this.raid.man(id), name = TARGETS[id].short, held = this.raid.held(id);
    if (held?.state === "yertola") return order.money ? this.money(order, text) : { javob: `${name} allaqachon yerto‘lada, brat.` };
    const spot = () => o.body.root.position;
    let time = 0;
    this.start(`${name.toLowerCase()}ni bog‘lab yerto‘laga olib ketyapti`, [
      this.plan("yolg‘iz qolishini kutaman", "yiqitaman", "qo‘l-oyog‘ini bog‘layman", "yelkamda yerto‘laga olib boraman", ...(order.money ? ["hamyonini senga beraman"] : [])),
      ...(held ? [this.go(spot, 1.2)] : this.strike(o, order.now, 500000)),
      this.act("chok", 2.5, () => {
        if (this.life.inv.arqon > 0 && !--this.life.inv.arqon) delete this.life.inv.arqon;
        const p = spot();
        this.raid.capture(id);
        if (this.social.crowd?.victim === o) this.social.crowd.end();
        this.raid.data.held[id] = { state: "bogliq", x: p.x, z: p.z, yaw: o.body.root.rotation.y, by: "sherzod" };
        this.raid.tie(id);
        this.social.shout(o, "Nima qilyapsan?! Yech meni!", "gazabda");
      }, spot),
      () => {
        const p = this.c.body.root.position;
        this.raid.porter = this.c.body;
        this.raid.data.held[id] = { state: "hamroh", x: p.x, z: p.z, yaw: 0, by: "sherzod" };
        return true;
      },
      (() => {
        const walk = this.go(() => DOOR, 1.4, 3.2);
        return (dt) => {
          if ((time -= dt) <= 0 && this.exposed(this.c.body.root.position, o, `sherigingiz ${name.toLowerCase()}ni ko‘tarib ketdi`, 500000)) {
            time = 20;
            this.raid.startSearch();
          }
          return walk(dt);
        };
      })(),
      () => {
        this.raid.store(id);
        return true;
      },
      ...(order.money ? [this.act("chok", 1.5, () => this.raid.rob(id))] : []),
      this.say("Ish bitdi. Yerto‘lada o‘tiribdi."),
      this.go(() => this.player, 2.2),
    ]);
    return { javob: `Puxta qilamiz, brat. ${name}ni bog‘lab yerto‘laga olib boraman.`, walk: true };
  }

  /** Oddiy odam: yiqitib, qo'l-oyog'ini bog'lab qo'yadi. */
  tieUp(order, text, o) {
    const no = this.refuse(o);
    if (no) return { javob: no };
    const spot = () => o.body.root.position;
    this.start(`${o.name}ni bog‘lagani ketyapti`, [
      this.plan("poylayman", "yiqitaman", "bog‘layman", ...(order.money ? ["pulini olaman"] : [])),
      ...this.strike(o, order.now),
      this.act("chok", 2.5, () => {
        if (this.social.crowd?.victim === o) this.social.crowd.end();
        const p = spot();
        Object.assign(o, { raid: "asir", mode: "tinch", path: null });
        this.bound.push({ c: o, t: 60, x: p.x, z: p.z, y: p.y, yaw: o.body.root.rotation.y, loops: this.raid.loops(o) });
        this.social.shout(o, "Yech! Kimsan o‘zing?!", "gazabda");
        if (order.money) this.emptyPurse(o, this.purse(o));
      }, spot),
      ...(order.money ? this.deliver(() => this.pay()) : [this.say("Bog‘landi. Bir daqiqada topib olishadi — bu yerda turmaymiz."), this.go(() => this.player, 2.2)]),
    ]);
    return { javob: `Bo‘pti. ${o.name}ni bog‘lab qo‘yaman.`, walk: true };
  }

  release(order) {
    const ids = Object.keys(this.raid.data.held);
    if (!ids.length && !this.bound.length) return { javob: "Bog‘langan odam yo‘q, brat." };
    for (const b of this.bound) b.t = 0;
    for (const id of ids) this.raid.release(id);
    return { javob: "Mayli, yechib yubordim." };
  }

  // ---------------------------------------------------------------- boshqa ishlar
  distract(order, text) {
    const o = this.find(order.who ? order : { who: "vendor" }, text), no = this.refuse(o);
    if (no) return { javob: no };
    const spot = () => (o.person?.kind === "vendor" ? { x: o.person.x + Math.sin(o.person.rot ?? 0) * 1.4, z: o.person.z + Math.cos(o.person.rot ?? 0) * 1.4 } : o.body.root.position);
    this.start(`${o.name}ni chalg‘itgani ketyapti`, [
      this.go(spot, 1.6),
      this.act("uzat", 1.2, () => {
        this.social.shout(this.c, "Aka, u yoqqa qarang-a, nima bo‘lyapti?!", "tinch");
        if (o.person) o.person.distract = 25;
        if (o.officer) Object.assign(o, { distract: 25, distractYaw: turn(o.body.root.position, this.c.body.root.position) });
        this.hooks.toast("Sherzod chalg‘itdi: 25 soniya vaqtingiz bor (O — olish).", 7);
      }, () => o.body.root.position),
      this.act(null, 20, null, () => o.body.root.position),
    ]);
    return { javob: "Men gapga solaman, sen ishingni qil.", walk: true };
  }

  watch() {
    this.cancel();
    this.data.follow = true;
    this.waiting = false;
    this.watching = true;
    return { javob: "Poylayman. Odam yaqinlashsa shivirlayman." };
  }

  wait() {
    this.cancel();
    this.data.follow = true;
    this.watching = false;
    this.waiting = true;
    return { javob: "Shu yerda turaman, brat." };
  }

  follow() {
    this.cancel();
    this.data.follow = true;
    this.waiting = this.watching = false;
    return { javob: "Ortingdaman, birodar.", walk: true };
  }

  home() {
    this.cancel();
    this.data.follow = false;
    this.waiting = this.watching = false;
    return { javob: "Bo‘pti, o‘z yo‘limga ketdim.", walk: true };
  }

  stop() {
    this.cancel();
    this.waiting = this.watching = false;
    return { javob: "To‘xtadim, brat." };
  }

  tracks() {
    if (!this.law.wanted) return { javob: "Seni hozir hech kim qidirmayapti." };
    this.law.wanted = null;
    this.hooks.toast("Sherzod izlarni yo‘qotdi: posbon adashib qoldi.", 6);
    this.hooks.changed();
    return { javob: "Izingni yo‘qotdim." };
  }

  horse() {
    this.hooks.horse();
    return { javob: "Otingni haydab keldim.", walk: true };
  }

  /** Dala ishlari va joyga borish. */
  chores(text) {
    const { jobs, place } = this.social.order(this.c, text);
    const list = jobs.filter((j) => FARM.includes(j) || ((j === "bor" || j === "yolko") && place));
    if (!list.length) return null;
    const c = this.c;
    let begun = false;
    this.start("topshirilgan ishni qilyapti", [(dt) => {
      if (!begun) {
        begun = true;
        c.back = null;
        if (!this.work.assign(c, list, false, place)) return true;
      }
      if (c.mode === "ish" && c.jobs?.[0] !== "uyga") {
        this.work.step(c, dt, this.player);
        return false;
      }
      this.work.release(c);
      this.work.hold(Object.assign(c, { jobs: null, mode: "tinch", back: null }));
      return true;
    }]);
    return { javob: "Xo‘p, qilaman.", walk: true };
  }

  // ---------------------------------------------------------------- har kadr
  update(dt, player) {
    this.player = player;
    this.untie(dt);
    this.alert(dt);
    if (!this.busy) return false;
    if (this.law.jailed) { this.cancel(); return false; }
    this.c.speed = 0;
    // bir kadrda bir nechta tez qadam (gap, reja) ketma-ket o'tadi
    for (let guard = 0; guard < 4 && this.steps.length; guard++) {
      const step = this.steps[0];
      if (!step(dt)) break;
      if (this.steps[0] === step) this.steps.shift();
    }
    if (!this.steps.length) this.finish();
    return true;
  }

  untie(dt) {
    for (let i = this.bound.length - 1; i >= 0; i--) {
      const b = this.bound[i], c = b.c, root = c.body.root;
      if (c.person) c.person.busy = true;
      if ((b.t -= dt) > 0) {
        root.position.set(b.x, height(b.x, b.z), b.z);
        root.rotation.set(0, b.yaw, 0);
        this.raid.pose(c, "bogliq", dt);
        continue;
      }
      for (const loop of b.loops) loop.parent?.remove(loop);
      Object.assign(c, { raid: null, mode: "tinch", path: null, slot: undefined });
      root.position.set(b.x, b.y, b.z);
      c.body.animate(0, 0);
      this.social.shout(c, "Voy, qo‘llarim… Kim edi u niqobli?", "xafa");
      this.bound.splice(i, 1);
    }
  }

  alert(dt) {
    if (!this.watching || (this.wary = (this.wary ?? 0) - dt) > 0) return;
    const coming = this.social.all().find((o) => o !== this.c && !o.child && !o.asleep && !o.raid && o.body.root.visible && gap(o.body.root.position, this.player) < 7);
    if (!coming) return;
    this.wary = 12;
    this.social.shout(this.c, "Sss… odam kelyapti!", "shivir", false);
    this.hooks.toast(`Sherzod: “${coming.name} yaqinlashyapti!”`, 4);
  }
}
