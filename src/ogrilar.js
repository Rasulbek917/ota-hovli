// Kunduzgi o'g'rilar: odatda hammadek yuradi, vaqti-vaqti bilan bozordan mol yoki cho'ntakdan pul uradi.
// Guvohlar baqiradi va eslab qoladi; o'g'ri qochadi, yashirinadi yoki taslim bo'ladi; posbon olib ketadi.
import * as THREE from "three";
import { height } from "./layout.js";
import { ITEMS, price } from "./life.js";
import { clay } from "./world.js";

const BAZAAR = { x: 30, z: 42 };
const JAIL_DAYS = 3, REWARD = 30000;
const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Thieves {
  /** hooks: toast(matn, s), changed(), honor(n), stall() */
  constructor({ scene, social, people, work, life, law, hooks }) {
    Object.assign(this, { social, people, work, life, law, hooks });
    life.ogri ??= { next: life.day + life.time + 0.2, jail: {}, news: null };
    // uch nafar oddiy ko'rinadigan yo'lovchi
    const men = social.villagers.filter((c) => c.person?.kind === "walk" && !c.person.child && !c.person.poor && !c.person.follow && !c.female);
    this.members = [...new Set([5, 17, 29].map((i) => men[i % men.length]).filter(Boolean))];
    this.act = null;
    this.sack = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8).scale(1, 1.15, 1), clay(0x9a7a4a));
    this.sack.castShadow = true;
    this.sack.visible = false;
    scene.add(this.sack);
    law.escort = (c, dt) => this.officerStep(c, dt);
    const before = social.onThief;
    social.onThief = (c) => (c === this.act?.c ? this.struck() : before?.(c));
  }

  get now() { return this.life.day + this.life.time; }

  /** Qamoqdagilar ko'chada ko'rinmaydi; muddati tugasa oddiy hayotga qaytadi. */
  prisoners() {
    const jail = this.life.ogri.jail;
    for (const c of this.members) {
      if (jail[c.id] === undefined) continue;
      const free = this.life.day >= jail[c.id];
      c.puppet = !free;
      Object.assign(c.person, { busy: !free, gone: !free, away: null });
      if (!free) c.body.root.visible = false;
      else {
        delete jail[c.id];
        this.hooks.changed();
      }
    }
  }

  victims(player) {
    return this.people.list.filter((p) => p.kind === "vendor" && !p.away && p.body.root.visible && gap(p.body.root.position, player) < 45);
  }

  /** O'g'irlik boshlanadi. false: hozir imkon yo'q. */
  start(player, pocket = Math.random() < 0.3) {
    if (this.act) return false;
    const c = pick(this.members.filter((m) => this.life.ogri.jail[m.id] === undefined && m.mode === "tinch" && !m.person.busy));
    if (!c) return false;
    const marks = this.victims(player);
    const victim = pocket && this.life.money > 20000 ? null : pick(marks);
    if (victim === undefined) return false;
    const p = c.body.root.position;
    // uzoqda bo'lsa, o'yinchi ko'rmaydigan tomondan yaqinroqqa keladi
    if (gap(p, player) > 40) {
      for (let i = 0; i < 24; i++) {
        const a = Math.random() * 6.283, x = player.x + Math.sin(a) * 24, z = player.z + Math.cos(a) * 24;
        if (!this.work.nav.free(x, z)) continue;
        p.set(x, height(x, z), z);
        break;
      }
    }
    c.puppet = true;
    Object.assign(c.person, { busy: true, away: null, errand: null, gone: false });
    c.path = null;
    this.act = { c, victim, stage: "bor", t: 0, grabs: 0, hits: 0, stun: 0, loot: null };
    return true;
  }

  end(free = true) {
    const act = this.act;
    if (!act) return;
    const { c } = act;
    c.thief = false;
    this.sack.visible = false;
    if (free) {
      c.puppet = false;
      Object.assign(c.person, { busy: false, gone: false });
      c.mode = "tinch";
    }
    this.act = null;
    this.life.ogri.next = this.now + 0.5 + Math.random() * 0.8;
    this.hooks.changed();
  }

  /** Narsa olindi: guvohlar baqiradi, o'g'ri qochadi. */
  grabbed(player) {
    const act = this.act, { c, victim } = act, p = c.body.root.position;
    if (victim) {
      const id = pick(victim.shop?.length ? victim.shop : ["non"]).replace("urug_", "");
      const item = ITEMS[id] ? id : "non";
      act.loot = { name: ITEMS[item].name, value: price(item, this.life.day, true), from: victim.name };
    } else {
      const sum = Math.min(60000, Math.ceil(this.life.money * 0.15));
      this.life.money -= sum;
      act.loot = { name: "pul", value: sum, from: "you" };
    }
    Object.assign(act, { stage: "qoch", t: 0 });
    c.thief = true;
    c.path = null;
    this.sack.visible = true;
    this.life.ogri.news = { day: this.life.day, name: c.name, what: act.loot.name, caught: false };
    this.hide(player);
    const who = victim ? `${victim.name} rastasidan ${act.loot.name.toLowerCase()}` : `cho‘ntagingizdan ${som(act.loot.value)}`;
    this.hooks.toast(`O‘g‘ri! ${c.name} ${who} olib qochdi. Quvib yeting va E bosing.`, 7);
    this.alarm(p, c, who);
  }

  /** Yaqindagilar ko'radi, baqiradi va keyin ham eslaydi. */
  alarm(at, thief, what) {
    const near = this.social.all().filter((o) => o !== thief && !o.child && !o.officer && !o.puppet && !o.asleep && o.mode === "tinch" && o.body.root.visible && gap(o.body.root.position, at) < 14)
      .sort((a, b) => gap(a.body.root.position, at) - gap(b.body.root.position, at));
    const cries = ["O‘g‘ri! Ushlang!", "Hoy, odamlar! Posbonni chaqiringlar!", "Ana, ana u qochyapti!"];
    near.slice(0, 6).forEach((o, i) => {
      if (o.person) o.person.talk = 3.5;
      o.body.root.rotation.y = Math.atan2(at.x - o.body.root.position.x, at.z - o.body.root.position.z);
      this.social.note(o, "ogri", `${thief.name} ${what} o‘g‘irlaganini o‘z ko‘zingiz bilan ko‘rdingiz`);
      if (i < cries.length) this.social.shout(o, cries[i], "gazabda", i === 0, i === 0);
    });
  }

  /** Qochib yashirinadigan darvoza: o'yinchidan nariroqdagisi. */
  hide(player) {
    const p = this.act.c.body.root.position;
    const gates = (this.people.gates ?? []).filter((g) => { const d = gap(g, p); return d > 30 && d < 75; }).sort((a, b) => gap(b, player) - gap(a, player));
    this.act.gate = gates[Math.floor(Math.random() * Math.min(3, gates.length))]?.inner ?? { x: p.x, z: p.z + 40 };
    this.act.door = { x: this.act.gate.x, z: this.act.gate.z };
  }

  surrender(text = "Bo‘ldi, taslim! Urmanglar, qaytaraman!") {
    const act = this.act;
    Object.assign(act, { stage: "taslim", t: 0 });
    Object.assign(act.c.person, { gone: false });
    act.c.body.root.visible = true;
    act.c.path = null;
    this.social.shout(act.c, text, "xafa");
    this.law.summon?.();
  }

  /** O'yinchi qo'lidan tutdi. */
  grab() {
    const act = this.act;
    act.player = true;
    // chaqqonrog'i birinchi safar qo'lingizdan chiqib ketadi
    if (++act.grabs === 1 && this.members.indexOf(act.c) % 2 === 0) {
      act.stun = 0.9;
      act.boost = 6;
      return this.social.shout(act.c, "Qo‘yib yubor! Men hech narsa olmadim!", "gazabda");
    }
    this.surrender();
  }

  /** O'yinchi musht urdi. */
  struck() {
    const act = this.act;
    if (!act || (act.stage !== "qoch" && act.stage !== "taslim")) return;
    if (act.stage === "taslim") return this.social.shout(act.c, "Urmang, qo‘limni ko‘tardim-ku!", "xafa");
    act.player = true;
    if (++act.hits >= 2) return this.surrender();
    act.stun = 1.4;
    this.social.shout(act.c, "Voy! Urmang!", "xafa");
  }

  /** E tugmasi. */
  prompt(at) {
    const act = this.act;
    if (!act) return null;
    const p = act.c.body.root.position;
    if (act.stage === "qoch" && act.stun <= 0 && gap(p, at) < 1.8) return ["E — o‘g‘rining qo‘lidan tutish", () => this.grab()];
    if (act.stage === "yashirin" && gap(act.door, at) < 3) return ["E — darvozadan chaqirib chiqarish", () => { act.player = true; this.surrender("Mayli, chiqdim… taslim bo‘ldim."); }];
    if (act.stage === "taslim" && gap(p, at) < 1.8) return ["E — nega bunday qildingiz, deb so‘rash", () => this.social.shout(act.c, pick(["Ro‘zg‘or og‘ir, ish topolmadim… Shaytonga hay berdim.", "Kechiring, boshqa qilmayman!", "Bolalarim och edi, uka."]), "xafa")];
    return null;
  }

  /** Posbonning kadri (law.act chaqiradi). true: posbon o'g'ri bilan band. */
  officerStep(officer, dt) {
    const act = this.act;
    if (!act || !["qoch", "taslim", "olib"].includes(act.stage)) return false;
    const p = officer.body.root.position, t = act.c.body.root.position;
    officer.speed = 0;
    if (act.stage === "qoch") {
      if (gap(p, t) > 22) return false;
      this.work.go(officer, t.x, t.z, dt, 4, 1);
      if (gap(p, t) < 1.4) this.surrender("Posbon aka, taslim bo‘ldim!");
    } else if (act.stage === "taslim") {
      if (gap(p, t) > 1.7) this.work.go(officer, t.x, t.z, dt, 2.8, 1.3);
      else {
        Object.assign(act, { stage: "olib", t: 0 });
        officer.path = null;
        this.social.shout(officer, "Qani, yur! Qilmishingga javob berasan.", "jahldor");
      }
    } else {
      const out = this.law.way.out;
      // o'g'ri orqada qolsa posbon kutadi
      if (gap(p, t) < 4) this.work.go(officer, out.x, out.z, dt, 1.5, 0.5);
      if ((gap(p, out) < 1.5 && gap(t, out) < 3) || act.t > 120) this.jail();
    }
    officer.body.animate(dt, officer.speed);
    return true;
  }

  jail() {
    const act = this.act, { c, loot } = act;
    this.life.ogri.jail[c.id] = this.life.day + JAIL_DAYS;
    if (this.life.ogri.news) this.life.ogri.news.caught = true;
    const back = loot.from === "you";
    if (back) this.life.money += loot.value;
    if (act.player) {
      this.life.money += REWARD;
      this.hooks.honor(1);
    }
    this.hooks.toast(`${c.name} ${JAIL_DAYS} kunga qamaldi. ${back ? `Pulingiz (${som(loot.value)}) qaytdi.` : `${loot.from}ga moli qaytarildi.`}${act.player ? ` Sizga ${som(REWARD)} suyunchi, obro‘yingiz oshdi.` : ""}`, 8);
    this.end(false);
    c.thief = false;
    c.person.gone = true;
    c.body.root.visible = false;
  }

  escaped() {
    const { loot, c } = this.act;
    this.hooks.toast(loot.from === "you" ? `${c.name} qochib ketdi: ${som(loot.value)} qaytmadi.` : `${c.name} izsiz yo‘qoldi. ${loot.from} zarar ko‘rdi.`, 6);
    this.end();
  }

  update(dt, player) {
    this.prisoners();
    const act = this.act;
    if (!act) {
      const hour = this.life.time * 24;
      if (this.now < this.life.ogri.next || hour < 8 || hour > 18 || gap(player, BAZAAR) > 45 || this.law.jailed) return;
      if (!this.start(player)) this.life.ogri.next = this.now + 0.05;
      return;
    }
    const { c } = act, body = c.body, root = body.root, p = root.position;
    act.t += dt;
    c.speed = 0;
    const face = (to) => (root.rotation.y = Math.atan2(to.x - p.x, to.z - p.z));
    root.visible = act.stage !== "yashirin" && gap(p, player) < 120;

    if (act.stage === "bor") {
      const v = act.victim?.body.root.position;
      const goal = v ? { x: v.x + Math.sin(act.victim.rot ?? 0) * 1.6, z: v.z + Math.cos(act.victim.rot ?? 0) * 1.6 } : player;
      // peshtaxta ustidan qo'l yetadi
      const near = gap(p, goal) < 1 || (v && gap(p, v) < 2.3);
      if (!near) this.work.go(c, goal.x, goal.z, dt, v ? 1.4 : 2, v ? 0.5 : 0.9);
      if (near || act.t > 30) {
        if (!near && !v) return this.end(); // o'yinchiga yetolmadi: fikridan qaytdi
        Object.assign(act, { stage: "ol", t: 0 });
      }
      body.animate(dt, c.speed);
    } else if (act.stage === "ol") {
      const to = act.victim?.body.root.position ?? player;
      if (!act.victim && gap(p, player) > 1.8) return this.end();
      face(to);
      body.work("uzat", Math.min(1, act.t / 1.4));
      if (act.t > 1.4) this.grabbed(player);
    } else if (act.stage === "qoch") {
      if (act.stun > 0) {
        act.stun -= dt;
        body.work("zarba", 1 - Math.max(0, act.stun));
      } else {
        act.boost = Math.max(0, (act.boost ?? 0) - dt);
        // uzoq quvilsa charchaydi
        const speed = act.boost > 0 ? 4.6 : act.t > 18 ? 2.6 : 3.6;
        const there = gap(p, act.gate) < 1 || this.work.go(c, act.gate.x, act.gate.z, dt, speed, 0.6);
        body.animate(dt, c.speed);
        if (there || act.t > 45) {
          if (gap(p, player) < 6) this.surrender("Qochar joy qolmadi… taslim!");
          else {
            Object.assign(act, { stage: "yashirin", t: 0, door: { x: p.x, z: p.z } });
            root.visible = false;
            this.sack.visible = false;
            c.person.gone = true;
          }
        }
      }
    } else if (act.stage === "yashirin") {
      if (act.t > 40) return this.escaped();
    } else if (act.stage === "taslim") {
      face(player);
      body.work("taslim", 1);
      if (act.t > 90) this.jail(); // hech kim kelmasa ham mahalla o'zi olib boradi
    } else if (act.stage === "olib") {
      const o = this.law.officer.body.root.position;
      if (gap(p, o) > 1.3) this.work.go(c, o.x, o.z, dt, 1.7, 1.1);
      body.animate(dt, c.speed);
      if (act.t > 120) this.jail();
    }
    if (this.act && this.sack.visible) {
      body.hand(this.sack.position);
      this.sack.position.y -= 0.12;
    }
  }
}
