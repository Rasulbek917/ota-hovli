// Tartib: o'g'irlik, guvohlar, mahalla posboni, qamoq, majburiy mehnat, garov va qarz.
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero } from "./actors.js";
import { height } from "./layout.js";
import { ITEMS, price, sleep } from "./life.js";

const WORK_TOOLS = new Set(["oroq", "chalgi", "ketmon", "belkurak"]);
const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export class Law {
  /** hooks: toast(matn, s), fade(fn), teleport(x, y, z, yaw), noise() 0..3, yaw() - kamera yo'nalishi */
  constructor({ social, work, doors, physics, life, map, hooks }) {
    Object.assign(this, { social, work, doors, physics, life, map, hooks });
    this.wanted = null;
    this.patrol = 0;
    this.wait = 0;
    life.debt ??= {};

    // qamoqxona: bozorga yaqin bitta uy (unda oila yashamaydi)
    const entry = [...social.houses]
      .filter((e) => ["uy_kichik", "qoshni_uy", "uy_tunuka", "uy"].includes(e.house.item.name))
      .sort((a, b) => Math.hypot(a.house.item.x, a.house.item.z - 70) - Math.hypot(b.house.item.x, b.house.item.z - 70))[0];
    social.houses.splice(social.houses.indexOf(entry), 1);
    this.house = entry.house;
    const way = work.doorway({ house: this.house });
    this.way = way;
    for (const door of doors.list)
      if (doors.roomAt({ x: door.x - door.nx * 0.7, y: door.y, z: door.z - door.nz * 0.7 })?.house === this.house) Object.assign(door, { jail: true, locked: true, family: false });
    this.cell = way.in;
    const out = way.out;
    let far = 4.5;
    while (far > 1.5 && !work.nav.free(out.x + way.door.nx * far, out.z + way.door.nz * far)) far -= 0.5;
    this.site = { x: out.x + way.door.nx * far, z: out.z + way.door.nz * far };

    // posbon
    const body = new Hero(clone(social.models.qishloqi), 0x3c3c3c, true);
    social.scene.add(body.root);
    body.root.position.set(out.x, height(out.x, out.z), out.z);
    body.animate(0, 0);
    this.officer = social.character("posbon", { body, name: "Posbon Botir aka", female: false, officer: true, indoors: false, role: "mahalla posbonisan: tartibni saqlaysan, qoidabuzarni ushlaysan" });
    social.extra.push(this.officer);
    // bog'langan posbon yelkada ko'tariladi: unga urilib qolinmasin
    physics.actor([[0, 0, 0.26]], 1.7, () => (body.root.visible && this.officer.raid !== "asir" ? body.root : null));

    if (life.jail) { life.jail.atWork = false; this.lock(); }
  }

  get jailed() { return !!this.life.jail; }

  /** Yaqinda sizni ko'rib turgan uyg'oq katta odam (devor to'smagan) yoki null. */
  witness(player, except, far) {
    for (const c of this.social.all()) {
      if (c === except || c.sirdosh || c.raid || c.child || c.asleep || !c.body.root.visible || c.mode === "yiqildi") continue;
      const p = c.body.root.position, d = Math.hypot(player.x - p.x, player.z - p.z);
      const reach = far ?? (this.hooks.noise() <= 1 ? 6 : 10);
      if (d > reach || Math.abs(player.y - p.y) > 2) continue;
      const yaw = c.body.root.rotation.y;
      if (((player.x - p.x) * Math.sin(yaw) + (player.z - p.z) * Math.cos(yaw)) / (d || 1) < 0.35) continue;
      if (this.physics.blocked({ x: p.x, y: p.y + 1.4, z: p.z }, { x: player.x, y: player.y + 1.1, z: player.z })) continue;
      return c;
    }
    return null;
  }

  report(reason, value = 0, by) {
    if (this.jailed) return;
    if (this.officer.raid) {
      // posbon o'zingizda bog'liq: faqat odamlar qarshi chiqadi
      this.wanted = { count: 1, value, lost: 0, delay: 0, blows: 0, hits: 0, down: 0 };
      this.mob();
      this.wanted = null;
      return this.hooks.toast(`Posbon yo‘q, lekin odamlar ko‘rdi: ${reason}.`, 5);
    }
    if (!this.wanted) {
      this.wanted = { count: 0, value: 0, lost: 0, delay: 7, blows: 0, hits: 0, down: 0 };
      this.summon();
    }
    this.wanted.count += 1;
    this.wanted.value += value;
    if (by) {
      this.social.note(by, reason.includes("daraxt") ? "daraxt" : reason.includes("o‘q") ? "otdi" : "qonun", `siz ko‘rdingiz: ${reason}`);
      this.social.shout(by, pick(["Ushlang! Posbonni chaqiring!", "O‘g‘ri! Hoy, odamlar!", "Posbon! Bu yoqqa keling!", "Ko‘rdim! Posbonga aytaman!"]), "gazabda");
    }
    this.hooks.toast(`Posbon sizni qidiryapti: ${reason}. Qoching yoki yashirining.`, 5);
    if (this.wanted.count >= 3) this.mob();
  }

  /** Janjal kattalashsa, yaqindagi erkaklar ham o'g'riga tashlanadi. */
  mob() {
    const w = this.wanted;
    if (!w || w.mob) return;
    const at = this.social.player, far = (c) => Math.hypot(c.body.root.position.x - at.x, c.body.root.position.z - at.z);
    const angry = this.social.villagers
      .filter((c) => c.mode === "tinch" && !c.child && !c.female && !c.herder && !c.asleep && !c.indoors && c.body.root.visible && far(c) < 18)
      .sort((a, b) => far(a) - far(b)).slice(0, 4);
    if (!angry.length) return;
    w.mob = true;
    for (const c of angry) {
      this.social.relation(c).a = 90;
      this.social.fight(c);
    }
    this.social.shout(angry[0], "Posbonga yordam beringlar, ushlanglar uni!", "gazabda");
    this.hooks.toast("Janjal kattalashdi: odamlar ham sizga tashlandi. Qoching yoki o‘zingizni himoya qiling!", 5);
  }

  /** Posbon mushti: uchinchi zarbada yigit yiqiladi. */
  strike(p) {
    this.hooks.hurt(11, p.x, p.z);
    if (this.wanted && ++this.wanted.blows >= 3) {
      this.wanted.blows = 0;
      this.hooks.fell();
    }
  }

  /** O'yinchi posbonni urdi: u gandiraklaydi, beshinchi zarbada yiqiladi. */
  struck(from) {
    const c = this.officer, p = c.body.root.position;
    if (this.jailed) return this.social.shout(c, "Qamoqda turib qo‘l ko‘tarma!", "gazabda");
    if (c.down > 0) return;
    if (!this.wanted) this.report("posbonga qo‘l ko‘tardingiz", 30000);
    const w = this.wanted;
    w.delay = w.lost = 0;
    w.hits += 1;
    c.punch = 0;
    c.stagger = 0.5;
    const d = Math.hypot(p.x - from.x, p.z - from.z) || 1;
    p.x += ((p.x - from.x) / d) * 0.3;
    p.z += ((p.z - from.z) / d) * 0.3;
    if (w.hits >= 2) this.mob();
    if (w.hits % 5 === 0) {
      c.down = 10;
      this.social.shout(c, "Voy… ushlang uni!", "xafa");
      return this.hooks.toast("Posbon yiqildi! U turguncha qoching.", 5);
    }
    this.social.shout(c, pick(["Posbonga qo‘l ko‘taryapsanmi?!", "Hali shunaqami!", "Endi ko‘rasan!"]), "gazabda");
  }

  /** Posbon uzoqda bo'lsa, ko'zdan naridagi joydan yetib keladi. */
  summon() {
    const at = this.social.player, p = this.officer.body.root.position;
    if (Math.hypot(p.x - at.x, p.z - at.z) < 40) return;
    const look = this.hooks.yaw();
    for (const turn of [Math.PI, Math.PI - 0.7, Math.PI + 0.7, Math.PI / 2, -Math.PI / 2]) {
      const x = at.x + Math.sin(look + turn) * 28, z = at.z + Math.cos(look + turn) * 28;
      if (!this.work.nav.free(x, z)) continue;
      p.set(x, height(x, z), z);
      this.officer.path = null;
      return;
    }
  }

  /** Posbonning kadri (social.act chaqiradi). */
  act(c, dt, player) {
    const p = c.body.root.position, d = Math.hypot(player.x - p.x, player.z - p.z);
    c.speed = 0;
    c.body.root.visible = d < 80;
    const face = () => (c.body.root.rotation.y = Math.atan2(player.x - p.x, player.z - p.z));
    if (c.down > 0) {
      c.down -= dt;
      return c.body.lie(dt, Math.max(0, Math.min(1, (10 - c.down) * 2.5, c.down * 1.5)));
    }
    if (c.distract > 0) {
      // Sherzod gapga solib turibdi
      c.distract -= dt;
      c.body.root.rotation.y = c.distractYaw;
      return c.body.animate(dt, 0);
    }
    if (c.stagger > 0) {
      c.stagger -= dt;
      face();
      return c.body.animate(dt, 0);
    }
    if (!this.wanted) c.punch = 0;
    if (this.social.partner === c && !this.wanted) {
      c.body.root.rotation.y = Math.atan2(player.x - p.x, player.z - p.z);
      return c.body.animate(dt, 0);
    }
    if (this.life.jail) {
      // ish joyida nazorat qiladi, aks holda eshik oldida turadi
      const goal = this.life.jail.atWork ? { x: this.site.x + 2.2, z: this.site.z + 1.2 } : this.way.out;
      if (this.work.moveTo(c, { ...goal, inside: false }, dt, 2)) c.body.root.rotation.y = Math.atan2(player.x - p.x, player.z - p.z);
    } else if (this.wanted && this.social.hooks.down()) {
      // yiqilgan o'g'rining tepasiga keladi, bir oz kutib olib ketadi
      c.punch = 0;
      if (d > 1.6) this.work.go(c, player.x, player.z, dt, 3, 1.2);
      else face();
      if (d < 4 && (this.wanted.down += dt) > 4) return this.arrest();
    } else if (this.wanted) {
      const w = this.wanted;
      w.down = 0;
      if (d > 75) {
        if ((w.lost += dt) > 20) { this.wanted = null; this.hooks.toast("Posbondan qochib qutuldingiz.", 4); return; }
      } else if (this.hooks.noise() > 0) w.lost = 0;
      // yashirinib yotgan yoki pusgan odamni faqat yaqindan topadi
      const hidden = this.hooks.noise() === 0 && d > 4;
      const reach = d < 1.25 && Math.abs(player.y - p.y) < 1.6;
      if (w.delay > 0) w.delay -= dt;
      else if (c.punch > 0) {
        face();
        c.punch = Math.max(0, c.punch - dt);
        if (c.punch < 0.28 && !c.landed) {
          c.landed = true;
          if (d < 1.4) this.strike(p);
        }
      } else if (hidden) { if ((w.lost += dt) > 25) { this.wanted = null; this.hooks.toast("Posbon sizni topolmadi.", 4); } }
      else if (reach) {
        face();
        if (c.cool === 0) Object.assign(c, { punch: 0.55, landed: false, cool: 1.3 });
      } else {
        if ((this.wait -= dt) <= 0) { this.wait = 0.8; c.path = null; }
        this.work.go(c, player.x, player.z, dt, 4.3, 1.1);
      }
    } else if (this.escort?.(c, dt)) {
      return; // o'g'ri ushlash bilan band (ogrilar.js)
    } else if (this.raid?.lure("posbon")) {
      const spot = this.raid.lure("posbon");
      if (this.work.go(c, spot.x, spot.z, dt, 2.4, 0.5)) c.path = null;
    } else {
      // tinch payt: bozor va choyxonani aylanadi
      const route = [{ x: 12, z: 37 }, { x: 45, z: 46 }, { x: -20, z: 40 }, this.way.out];
      if (this.wait > 0) this.wait -= dt;
      else if (this.work.go(c, route[this.patrol].x, route[this.patrol].z, dt, 1.3, 0.3)) {
        this.patrol = (this.patrol + 1) % route.length;
        this.wait = 5;
        c.path = null;
      }
    }
    if (c.punch > 0) c.body.work("musht", 1 - c.punch / 0.55);
    else c.body.animate(dt, c.speed);
  }

  // ---------------------------------------------------------------- qamoq
  lock() {
    for (const door of this.doors.list) if (door.jail) { door.open = false; door.locked = true; }
    this.life.jail.locked = true;
    this.hooks.teleport(this.cell.x, this.cell.y, this.cell.z, this.house.item.rot);
  }

  arrest() {
    const w = this.wanted, days = w.count >= 2 || w.hits ? 3 : 2;
    this.wanted = null;
    this.life.health = Math.max(this.life.health, 45);
    // o'g'irlangan narsalar qaytarib olinadi
    for (const loot of this.loot ?? []) {
      if (loot.money) this.life.money = Math.max(0, this.life.money - loot.money);
      else if (this.life.inv[loot.id] && !--this.life.inv[loot.id]) delete this.life.inv[loot.id];
    }
    this.loot = [];
    const fine = this.hooks.confiscate?.() ?? 0; // qurol va taqiqlangan o'lja
    this.life.jail = { days, bail: days * 20000 + w.value + fine, work: 0, quota: 18, atWork: false, done: -1 };
    this.social.shout(this.officer, "Qo‘lga tushdingiz! Yuring, qamalasiz.", "jahldor");
    this.hooks.fade(() => {
      this.officer.body.root.position.set(this.way.out.x, height(this.way.out.x, this.way.out.z), this.way.out.z);
      this.lock();
      this.hooks.toast(`Siz ${days} kunga qamaldingiz. Kunduzi ishlaysiz yoki garov to‘laysiz (P).`, 8);
    });
  }

  release(message) {
    this.life.jail = null;
    const { x, z } = this.way.out;
    this.hooks.fade(() => {
      this.hooks.teleport(x, height(x, z), z, Math.atan2(this.way.door.nx, this.way.door.nz));
      this.hooks.toast(message, 6);
    });
  }

  pay() {
    const jail = this.life.jail;
    if (!jail) return;
    if (this.life.money < jail.bail) return this.hooks.toast(`Garov ${som(jail.bail)}. Pulingiz yetmaydi.`, 4);
    this.life.money -= jail.bail;
    this.release("Garov to‘landi. Ozodsiz!");
  }

  /** Asbob bilan har bir zarb mehnat me'yoriga qo'shiladi. */
  worked(tool) {
    if (this.life.jail?.atWork && WORK_TOOLS.has(tool)) this.life.jail.work++;
  }

  /** Kamerada uxlab, ertalabgacha o'tkazish. */
  rest() {
    this.hooks.fade(() => {
      sleep(this.life);
      this.life.time = 0.29;
    });
  }

  update(player) {
    const jail = this.life.jail;
    if (!jail) return this.collect(player);
    if (!jail.locked) return; // hali olib ketilmoqda
    const hour = this.life.time * 24;
    if (!jail.atWork && jail.done !== this.life.day && hour >= 7 && hour < 16) {
      Object.assign(jail, { atWork: true, work: 0 });
      this.life.food = Math.max(this.life.food, 65);
      this.life.water = Math.max(this.life.water, 70);
      this.hooks.fade(() => {
        this.hooks.teleport(this.site.x, height(this.site.x, this.site.z), this.site.z, 0);
        this.officer.body.root.position.set(this.site.x + 2.2, height(this.site.x, this.site.z), this.site.z + 1.2);
        this.hooks.toast(`Ishga! O‘roq (6) yoki ketmon (2) bilan ${jail.quota} marta ishlang (F).`, 8);
      });
      return;
    }
    if (!jail.atWork) return;
    if (Math.hypot(player.x - this.site.x, player.z - this.site.z) > 11) {
      jail.days += 1;
      jail.bail += 10000;
      this.hooks.teleport(this.site.x, height(this.site.x, this.site.z), this.site.z, 0);
      this.social.shout(this.officer, "Qayoqqa? Qochganing uchun yana bir kun!", "gazabda");
    }
    if (jail.work >= jail.quota || hour >= 18) {
      const done = jail.work >= jail.quota;
      jail.atWork = false;
      jail.done = this.life.day;
      if (done) jail.days -= 1;
      if (jail.days <= 0) return this.release("Jazoni o‘tab bo‘ldingiz. Ozodsiz!");
      this.hooks.fade(() => {
        this.hooks.teleport(this.cell.x, this.cell.y, this.cell.z, this.house.item.rot);
        this.hooks.toast(done ? `Me’yor bajarildi. Yana ${jail.days} kun. E — uxlash.` : "Me’yor bajarilmadi: kun hisobga o‘tmadi. E — uxlash.", 6);
      });
    }
  }

  /** Ekrandagi qisqa holat yozuvi. */
  status() {
    const jail = this.life.jail;
    if (jail) return `Qamoqdasiz: ${jail.days} kun${jail.atWork ? ` · ish ${jail.work}/${jail.quota}` : ""} · P — garov ${som(jail.bail)}`;
    if (this.wanted) return "Posbon sizni qidiryapti!";
    return "";
  }

  // ---------------------------------------------------------------- o'g'irlik
  take(entry) {
    (this.loot ??= []).push(entry);
  }

  gain(id) {
    const item = ITEMS[id];
    if (item.wear) { if (!this.life.owned.includes(id)) this.life.owned.push(id); }
    else {
      this.life.inv[id] = (this.life.inv[id] ?? 0) + 1;
      this.take({ id });
    }
  }

  /** Peshtaxtadan olib qochish. c: sotuvchi. */
  stealGoods(c, player) {
    const v = c.person;
    if (!v.shop?.length) return this.hooks.toast("Bu peshtaxtada oladigan narsa yo‘q.");
    if (v.stolenDay !== this.life.day) { v.stolenDay = this.life.day; v.stolen = 0; for (const m of v.stock ?? []) m.visible = true; }
    if (v.stolen >= 3) return this.hooks.toast("Sotuvchi qolgan mollarini yig‘ib oldi.");
    const goodsList = v.shop.filter((i) => !ITEMS[i].animal);
    if (!goodsList.length) return this.hooks.toast("Tirik molni yashirib olib ketolmaysiz.");
    const id = pick(goodsList), value = price(id, this.life.day, true);
    const seen = v.looking && c.mode === "tinch" ? c : this.witness(player, c);
    if (seen) return this.report("o‘g‘irlik ustida tutildingiz", value, seen);
    v.stolen++;
    const goods = (v.stock ?? []).find((m) => m.visible);
    if (goods) goods.visible = false;
    this.gain(id);
    this.hooks.toast(`Hech kim sezmadi: +1 ${ITEMS[id].name}`);
  }

  /** Uy sandig'ini ochish. */
  stealChest(house, player) {
    if (house.looted === this.life.day) return this.hooks.toast("Sandiq bo‘sh.");
    const family = this.social.houses.find((e) => e.house === house)?.family ?? [];
    const inside = family.filter((c) => c.indoors && c.body.root.visible);
    const awake = inside.find((c) => !c.asleep && !c.child);
    const noise = this.hooks.noise();
    const woke = !awake && inside.length && Math.random() < (noise >= 2 ? 0.6 : 0.08) ? inside.find((c) => !c.child) : null;
    if (awake || woke) {
      if (woke) woke.alert = 40;
      return this.report("uyda o‘g‘irlik ustida tutildingiz", 30000, awake ?? woke);
    }
    house.looted = this.life.day;
    const money = 2000 * (2 + Math.floor(Math.random() * 14));
    this.life.money += money;
    this.take({ money });
    const id = Math.random() < 0.5 ? pick(["non", "asal", "urug_bugdoy", "urug_qovun"]) : null;
    if (id) this.gain(id);
    this.hooks.toast(`Sandiqdan: ${som(money)}${id ? ` va ${ITEMS[id].name}` : ""}.`, 4);
  }

  /** Ilingan eshikni buzib kirish. */
  pick(door, player) {
    if (door.jail) return this.hooks.toast("Qamoqxona eshigi mustahkam.");
    // birov ko'rib tursa darhol baqirib odam chaqiradi
    const seen = this.witness(player);
    if (seen) {
      this.social.shout(seen, "Hoy, odamlar! Qulfni buzyapti! Bu yoqqa!", "gazabda", true, true);
      this.report("qulf buzayotganingizni ko‘rishdi", 0, seen);
      this.mob();
      return;
    }
    const quiet = this.hooks.noise() <= 1;
    if (Math.random() < (quiet ? 0.75 : 0.45)) {
      door.locked = false;
      door.picked = true;
      this.doors.toggle(door, player);
      this.hooks.toast("Ilgakni ochdingiz.");
      return;
    }
    const family = this.social.houses.find((e) => e.house === this.doors.roomAt({ x: door.x - door.nx * 0.7, y: door.y, z: door.z - door.nz * 0.7 })?.house)?.family;
    const owner = family?.find((c) => !c.child && c.indoors);
    if (owner) { owner.alert = 40; this.report("eshik buzayotganingizni eshitishdi", 0, owner); }
    else this.hooks.toast("Ilgak ochilmadi. Yana urinib ko‘ring.");
  }

  // ---------------------------------------------------------------- qarz (nasiya)
  credit(c, id) {
    const value = price(id, this.life.day, true);
    const debt = (this.life.debt[c.id] ??= { sum: 0, day: this.life.day, name: c.name });
    debt.sum += value;
    this.gain(id);
    this.loot?.pop(); // nasiya o'g'irlik emas
    this.hooks.toast(`${c.name} nasiyaga berdi: ${ITEMS[id].name} (${som(value)}). Ertagacha to‘lang.`, 6);
  }

  repay(id) {
    const debt = this.life.debt[id];
    if (!debt || this.life.money < debt.sum) return;
    this.life.money -= debt.sum;
    delete this.life.debt[id];
  }

  collect(player) {
    for (const [id, debt] of Object.entries(this.life.debt)) {
      if (this.life.day <= debt.day) continue;
      const c = this.social.villagers.find((v) => v.id === id);
      if (!c?.body.root.visible || debt.asked === this.life.day) continue;
      if (Math.hypot(c.body.root.position.x - player.x, c.body.root.position.z - player.z) > 4) continue;
      debt.asked = this.life.day;
      if (this.life.day > debt.day + 1) this.report("qarzni to‘lamadingiz", debt.sum, c);
      else this.social.shout(c, `Hoy, qarzingiz bor: ${som(debt.sum)}. Bugun bering!`, "jahldor");
    }
  }
}
