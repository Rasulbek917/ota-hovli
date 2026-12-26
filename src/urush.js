// Do'st bilan ittifoq va urush. Har kim o'z askarlarini (va o'ziga qarshi chiqqan to'dalarni) o'zi boshqaradi
// va tarmoqqa uzatadi. Do'stniki bu yerda "soya" bo'lib ko'rinadi: unga tekkan zarba egasiga yuboriladi.
// Ittifoqda do'st askarlari yordamchi, uning dushmanlari dushman; urushda do'st va askarlari dushman.
import * as THREE from "three";
import { height } from "./layout.js";
import { MEN, FOES } from "./jang.js";

/** Tarmoqda tur raqami bilan yuriladi. */
export const KINDS = ["yigit", "sipoh", "navkar", "suvori", "qaroqchi", "kallakesar", "ataman", "lashkar", "bek"];
const MAX = 32;
const r1 = (v) => Math.round(v * 10) / 10;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const som = (n) => `${Math.round(n).toLocaleString("ru-RU")} so‘m`;

export class Urush {
  /** hooks: toast(matn, s), hurt(n, x, z), down(), changed() */
  constructor(army, birga, life, hooks) {
    Object.assign(this, { army, birga, life, hooks });
    this.want = false; // urushga roziligim
    this.puppets = new Map(); // "id:uid" -> soya askar
    this.heroes = new Map(); // id -> do'stning o'zi (nishon sifatida)
    this.asked = new Map(); // id -> do'stning oxirgi ko'rilgan roziligi
    this.hostile = []; // men uchun dushman
    this.allies = []; // mening dushmanlarim uchun nishon
    this.all = [];
    this.fighting = false;
    this.calm = 0;
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "urush";
    this.button.title = "Do‘st bilan urush yoki sulh";
    this.button.hidden = true;
    this.button.addEventListener("pointerdown", (e) => { e.preventDefault(); this.toggle(); });
    army.bar.append(this.button);
    army.remote = this;
  }

  get present() { return this.birga.count > 0; }
  at(o) { return this.want && o.to.w === 1; }
  get war() { return [...this.birga.others.values()].some((o) => this.at(o)); }

  get label() {
    if (this.war) return "Sulh";
    if (this.want) return "Kutilmoqda…";
    return [...this.birga.others.values()].some((o) => o.to.w === 1) ? "Qabul qilish" : "Urush";
  }

  toggle() {
    if (!this.present) return;
    this.want = !this.want;
    const names = this.birga.friends().map((f) => f.name).join(", ");
    this.hooks.toast(this.war ? `Urush boshlandi: ${names}! «Hujum» buyrug‘i bilan qo‘shinni tashlang.`
      : this.want ? `${names}ga urush e’lon qildingiz. U qabul qilsa boshlanadi.` : "Sulh: endi ittifoqchisiz.", 6);
    this.birga.wait = 0;
    this.hooks.changed();
  }

  /** Tarmoqqa yuboriladigan holat: [uid, tur, x, z, burilish, sog'liq %, zarba]. */
  snapshot() {
    const u = [];
    if (this.present) {
      for (const unit of [...this.army.units, ...this.army.foes]) {
        if (!unit.body || u.length >= MAX) continue;
        const ride = unit.horse && unit.ground;
        const p = ride ? unit.ground : unit.body.root.position;
        u.push([unit.uid, KINDS.indexOf(unit.kind), r1(p.x), r1(p.z), r1(ride ? unit.yaw : unit.body.root.rotation.y),
          Math.ceil((100 * unit.hp) / unit.stats.hp), unit.swing > 0 ? r1(1 - unit.swing / 0.85) : 0]);
      }
    }
    return { w: this.want ? 1 : 0, u };
  }

  /** Mening jangchim soyaga urdi: egasiga xabar boradi. */
  hit(unit, amount) {
    this.birga.hits.push({ to: unit.remote, n: unit.uid, d: Math.round(amount) });
    this.birga.wait = Math.min(this.birga.wait, 0.03);
  }

  /** Do'stdan kelgan zarba yoki pul. */
  take(id, hit) {
    const o = this.birga.others.get(id);
    if (!o) return;
    if (hit.pay > 0) {
      const sum = Math.min(5e6, Math.round(hit.pay));
      this.life.money += sum;
      if (hit.why === 1 && this.want) {
        this.want = false;
        this.hooks.toast(`G‘alaba! ${o.to.name} yengildi va ${som(sum)} to‘ladi. Sulh.`, 9);
      } else this.hooks.toast(`${o.to.name} bilan birga yengdingiz: ulushingiz ${som(sum)}.`, 7);
      return this.hooks.changed();
    }
    const amount = Math.min(60, Math.max(0, hit.d));
    if (hit.n === 0) {
      if (!this.hooks.down()) this.hooks.hurt(Math.max(3, Math.round(amount * 0.55)), o.to.x, o.to.z);
      return;
    }
    const unit = [...this.army.units, ...this.army.foes].find((u) => u.uid === hit.n);
    if (!unit?.body || unit.hp <= 0) return;
    if (unit.group) {
      unit.group.engaged = true;
      unit.group.helper = id;
    }
    this.army.damage(unit, amount, o.body.root.position);
  }

  /** Ittifoqchi yordam bergan to'da yengilganda ulush. */
  share(id, bounty) {
    if (this.birga.others.has(id)) this.birga.hits.push({ to: id, n: -1, d: 0, pay: Math.round(bounty / 2), why: 2 });
  }

  /** Urushda yiqilsam: g'olibga to'lov va sulh. */
  playerDown() {
    const near = [...this.birga.others].find(([, o]) => this.at(o) && gap(o.to, this.army.player.position) < 60);
    if (!near) return;
    const [id, o] = near, loot = Math.round(this.life.money * 0.1);
    this.life.money -= loot;
    this.birga.hits.push({ to: id, n: -1, d: 0, pay: loot, why: 1 });
    this.birga.wait = 0;
    this.want = false;
    this.hooks.toast(`${o.to.name} ustun keldi: ${som(loot)} berdingiz. Urush tugadi.`, 9);
    this.hooks.changed();
  }

  update(dt) {
    const army = this.army, me = army.player.position, now = performance.now() / 1000;
    this.hostile.length = this.allies.length = this.all.length = 0;
    if (!this.present && this.want) this.want = false;
    const live = new Set();
    for (const [id, o] of this.birga.others) {
      const war = this.at(o), asked = o.to.w === 1 ? 1 : 0;
      if (asked !== (this.asked.get(id) ?? 0)) {
        this.asked.set(id, asked);
        if (asked) this.hooks.toast(this.want ? `Urush boshlandi: ${o.to.name}!` : `${o.to.name} urush e’lon qildi. Qabul qilsangiz, tepadagi tugmani bosing.`, 8);
        else if (this.want) this.hooks.toast(`${o.to.name} sulh taklif qildi.`, 6);
      }
      let hero = this.heroes.get(id);
      if (!hero) this.heroes.set(id, (hero = { remote: id, uid: 0, stats: { hp: 100 }, side: 1, horse: null }));
      hero.body = o.body;
      hero.hp = o.to.s === "lie" ? 0 : 100;
      hero.on = 0;
      (war ? this.hostile : this.allies).push(hero);
      for (const state of o.to.u ?? []) {
        const unit = this.puppet(id, state, dt, now, me);
        live.add(`${id}:${unit.uid}`);
        const soldier = unit.kind in MEN;
        if (soldier) (war ? this.hostile : this.allies).push(unit);
        else if (!war) this.hostile.push(unit);
        this.all.push(unit);
      }
    }
    for (const [key, unit] of this.puppets) {
      if (live.has(key)) continue;
      army.dispose(unit);
      this.puppets.delete(key);
    }
    for (const id of this.heroes.keys()) {
      if (this.birga.others.has(id)) continue;
      this.heroes.delete(id);
      this.asked.delete(id);
    }
    this.fighting = this.war && this.hostile.some((u) => u.hp > 0 && u.body && gap(u.body.root.position, me) < 45);
    // jang tinchigach yiqilgan yigitlar turadi
    const busy = this.fighting || army.groups.some((g) => g.engaged);
    this.calm = busy ? 0 : this.calm + dt;
    if (this.calm > 4) army.revive();

    this.button.hidden = !this.present;
    if (!this.button.hidden) {
      if (this.button.textContent !== this.label) this.button.textContent = this.label;
      this.button.classList.toggle("on", this.want);
    }
  }

  /** Do'st jangchisining soyasi: kelgan holatga silliq yetib boradi. */
  puppet(id, state, dt, now, me) {
    const [uid, k, x, z, yaw, hp, swing] = state, key = `${id}:${uid}`, kind = KINDS[k];
    let unit = this.puppets.get(key);
    if (unit && unit.kind !== kind) {
      this.army.dispose(unit);
      unit = null;
    }
    if (!unit) {
      unit = this.army.actor(kind, MEN[kind] ?? FOES[kind], kind in MEN ? 0 : 1);
      unit.at = { x, z, yaw };
      Object.assign(unit, { remote: id, uid, pos: new THREE.Vector3(x, height(x, z), z), heading: yaw, tx: x, tz: z, stamp: now, v: 0 });
      this.puppets.set(key, unit);
    }
    unit.hp = (unit.stats.hp * hp) / 100;
    unit.on = 0;
    if (unit.last !== state) {
      unit.v = Math.min(8, Math.hypot(x - unit.tx, z - unit.tz) / Math.max(0.08, now - unit.stamp));
      Object.assign(unit, { last: state, tx: x, tz: z, stamp: now });
    }
    if (!unit.body) return unit;
    const root = unit.body.root, p = unit.pos, k2 = Math.min(1, dt * 10);
    if (Math.hypot(x - p.x, z - p.z) > 8) p.set(x, height(x, z), z);
    else {
      p.x += (x - p.x) * k2;
      p.z += (z - p.z) * k2;
      p.y = height(p.x, p.z);
    }
    unit.heading += Math.atan2(Math.sin(yaw - unit.heading), Math.cos(yaw - unit.heading)) * k2;
    root.position.copy(p);
    root.rotation.set(0, unit.heading, 0);
    root.visible = gap(p, me) < 110;
    unit.speed = unit.v;
    unit.swing = swing > 0 ? Math.max(0.01, (1 - swing) * 0.85) : 0;
    if (unit.hp <= 0) {
      unit.fall = Math.min(1, unit.fall + dt * 1.8);
      unit.body.lie(dt, unit.fall * unit.fall);
    } else {
      unit.fall = 0;
      if (!unit.horse && swing > 0) unit.body.work("chopish", Math.min(1, swing));
      else if (!unit.horse) unit.body.animate(dt, unit.v);
    }
    if (unit.horse) this.army.saddle(unit, dt);
    return unit;
  }
}
