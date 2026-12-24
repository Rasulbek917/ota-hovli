// Tungi o'g'rilar: har kecha emas. Darvozani ochib kiradi, narsani olib tog' etagidagi manziliga ketadi.
// Ko'rib qolsangiz baqiring, quving yoki tuting; hovlingiz omborida qulf bo'lsa ocholmasligi mumkin.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero } from "./actors.js";
import { height, STREETS_Z } from "./layout.js";
import { paint } from "./material.js";
import { clay } from "./world.js";
import { take } from "./life.js";

/** G'arbdagi tog' etagi: o'g'rilarning manzili. */
export const CAMP = { x: -386, z: 40 }; // anhorning narigi (tog' tomondagi) qirg'og'i
const HOME_GATE = { x: 0, z: 7, rot: 0 };
const HOME_STORE = { x: -11, z: -10.5 };
const NEIGHBOUR_LOOT = ["bir qop bug‘doy", "gilam", "mis qozon", "ikki qop un", "egar-jabduq"];
const NAMES = ["O‘g‘ri Nurmat", "O‘g‘ri Ashur", "O‘g‘ri Berdi", "O‘g‘ri Tolib", "O‘g‘ri Sobit"];
const CRIES = ["O‘g‘ri! Ushlang!", "Hoy, odamlar, turinglar!", "Posbonni chaqiringlar!", "Ana, g‘arbga qochyapti!"];

const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

export class NightThieves {
  /** hooks: toast(matn, s), changed(), sound(tur, joy, masofa), honor(n), catch(o'g'ri) - rais oldiga olib ketish */
  constructor({ scene, social, people, work, life, law, homes, hooks }) {
    Object.assign(this, { scene, social, people, work, life, law, homes, hooks });
    life.tungi ??= { next: life.day, hour: 22.2 };
    this.raid = null;
    this.clock = 0;
    this.count = 0;
    this.thieves = [["tungi1", "O‘g‘ri Tesha", 0x17181b], ["tungi2", "O‘g‘ri Qosim", 0x241c16]].map(([id, name, shade]) => {
      const body = new Hero(clone(social.models.qishloqi), shade, true);
      if (people.hats?.telpak) body.wear(people.hats.telpak);
      body.animate(0, 0);
      body.root.visible = false;
      scene.add(body.root);
      const c = social.character(id, { body, name: life.tungi.names?.[this.count++] ?? name, female: false, indoors: false, puppet: true, jargon: true, role: "tunda hovlilarga kirib o‘g‘irlik qiladigan o‘g‘risan, tog‘ etagida yashirinasan" });
      c.sack = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8).scale(1, 1.2, 1), clay(0x9a7a4a));
      c.sack.castShadow = true;
      c.sack.visible = false;
      scene.add(c.sack);
      return c;
    });
    this.camp();
    const before = social.onThief;
    social.onThief = (c) => (this.thieves.includes(c) ? this.struck(c) : before?.(c));
    const escort = law.escort;
    law.escort = (officer, dt) => this.officerStep(officer, dt) || escort?.(officer, dt);
  }

  /** Haydalgan yoki jazolangan o'g'ri qaytmaydi: keyingi safar boshqa odam keladi. */
  replace(c) {
    const i = this.thieves.indexOf(c);
    if (i < 0) return;
    const t = this.life.tungi;
    t.new = (t.new ?? 0) + 1;
    (t.names ??= {})[i] = NAMES[(t.new - 1) % NAMES.length];
    c.name = t.names[i];
    delete this.social.rel[c.id];
  }

  camp() {
    const wood = clay(), at = (x, z) => height(CAMP.x + x, CAMP.z + z);
    const put = (geometry, x, up, z, material = wood) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(CAMP.x + x, at(x, z) + up, CAMP.z + z);
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    const stone = () => paint(new THREE.DodecahedronGeometry(0.16), "tosh", 0x6d6a64);
    for (let i = 0; i < 9; i++) put(stone(), Math.sin(i * 0.7) * 0.55, 0.08, Math.cos(i * 0.7) * 0.55).rotation.set(i, i * 2, 0);
    for (let i = 0; i < 3; i++) put(paint(new THREE.CylinderGeometry(0.06, 0.07, 0.75, 8), "yogoch", 0x3b2a1c), 0, 0.1, 0).rotation.set(Math.PI / 2, i * 1.05, 0, "YXZ");
    this.flame = put(new THREE.ConeGeometry(0.2, 0.55, 9), 0, 0.36, 0, new THREE.MeshStandardMaterial({ color: 0x3a1402, emissive: 0xff7a1a, emissiveIntensity: 3, transparent: true, opacity: 0.9 }));
    this.flame.castShadow = false;
    for (const [x, z] of [[-2.2, -1.6], [-2.6, 1.4]]) put(paint(new THREE.CylinderGeometry(0.16, 0.16, 1.7, 10), "yogoch", 0x5a4330), x, 0.16, z).rotation.z = Math.PI / 2;
    // o'g'irlangan narsalar uyumi
    this.pile = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const bag = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 9).scale(1, 1.1, 0.9), clay(0x9a7a4a));
      bag.position.set((i % 3) * 0.46, 0.26 + Math.floor(i / 3) * 0.36, Math.floor(i / 3) * 0.1);
      bag.castShadow = true;
      this.pile.add(bag);
    }
    this.pile.position.set(CAMP.x + 1.6, at(1.6, -1.8), CAMP.z - 1.8);
    this.pile.visible = false;
    this.scene.add(this.pile);
  }

  get hour() { return this.life.time * 24; }
  get active() { return !!this.raid; }

  /** Bosqinga shu kecha navbatmi (yarim tundan keyin ham o'sha kecha hisoblanadi). */
  due() {
    const t = this.life.tungi, hour = this.hour;
    return (this.life.day === t.next && hour >= t.hour) || (this.life.day === t.next + 1 && hour < 1.5);
  }

  schedule() {
    const t = this.life.tungi, base = this.hour < 6 ? this.life.day - 1 : this.life.day;
    t.next = base + 2 + Math.floor(Math.random() * 3); // har kecha emas
    t.hour = 22 + Math.random() * 1.4;
    this.hooks.changed();
  }

  target(player) {
    const gates = this.homes.gates.filter((g) => { const d = gap(g, player); return d > 14 && d < 110 && g.x < 40; });
    if (!gates.length || Math.random() < 0.5) return { home: true, gate: HOME_GATE, homeGate: null, spot: HOME_STORE };
    const g = pick(gates);
    const far = [4, 3, 2].map((d) => ({ x: g.x - Math.sin(g.rot) * d, z: g.z - Math.cos(g.rot) * d })).find((p) => this.work.nav.free(p.x, p.z));
    return { home: false, gate: g, homeGate: g, spot: far ?? g.inner };
  }

  start(player) {
    const goal = this.target(player), g = goal.gate;
    const out = { x: g.x + Math.sin(g.rot) * 2.4, z: g.z + Math.cos(g.rot) * 2.4 };
    const from = [15, -15, 9, -9, 0].map((s) => ({ x: out.x + Math.cos(g.rot) * s, z: out.z - Math.sin(g.rot) * s })).find((p) => this.work.nav.free(p.x, p.z)) ?? out;
    this.raid = { ...goal, out, stage: "kel", t: 0, loot: null, alarm: false, seen: false, caught: null, hits: new Map() };
    this.thieves.forEach((c, i) => {
      c.body.root.position.set(from.x + i * 0.9, height(from.x, from.z), from.z + i * 0.4);
      c.body.root.visible = true;
      Object.assign(c, { path: null, thief: true, mode: "tinch", free: true, speed: 0, way: null });
      c.sack.visible = false;
      if (!this.social.extra.includes(c)) this.social.extra.push(c);
    });
  }

  end() {
    for (const c of this.thieves) {
      c.body.root.visible = false;
      c.sack.visible = false;
      c.free = false;
      const i = this.social.extra.indexOf(c);
      if (i >= 0) this.social.extra.splice(i, 1);
    }
    if (this.raid?.homeGate) this.raid.homeGate.open = false;
    this.raid = null;
    this.pile.visible = false;
    this.schedule();
  }

  /** Hovlingizdan narsa olinadi. */
  steal() {
    const raid = this.raid, life = this.life;
    if (!raid.home) return (raid.loot = { name: pick(NEIGHBOUR_LOOT), money: 0, goods: [] });
    const money = Math.min(60000, Math.floor(life.money * 0.1));
    life.money -= money;
    const goods = [];
    const id = Object.keys(life.inv).find((k) => life.inv[k] > 0 && /otin|bugdoy|pomidor|sabzi|piyoz|karam|qovun|non|un\b/.test(k));
    if (id) {
      const n = Math.min(life.inv[id], 6);
      take(life, id, n);
      goods.push([id, n]);
    }
    raid.loot = { name: "omboringizdagi mol", money, goods };
    this.hooks.changed();
  }

  giveBack() {
    // suddan keyin qayta chaqirilsa hech narsa qo'shilmaydi
    const loot = this.raid?.loot;
    if (!loot || loot.returned) return "";
    loot.returned = true;
    this.life.money += loot.money;
    for (const [id, n] of loot.goods) this.life.inv[id] = (this.life.inv[id] ?? 0) + n;
    this.pile.visible = false;
    for (const c of this.thieves) c.sack.visible = false;
    this.hooks.changed();
    return this.raid.home ? "O‘g‘irlangan narsalaringiz qaytdi." : `Qo‘shnining ${loot.name} qaytarildi.`;
  }

  /** Baqiriq: qo'shnilar uyg'onadi, posbon chaqiriladi, o'g'rilar qochadi. */
  alarm(player) {
    const raid = this.raid;
    if (raid.alarm) return;
    raid.alarm = true;
    this.law.summon?.();
    this.hooks.toast("Siz: O‘g‘ri! Odamlar, o‘g‘ri!", 3);
    this.cry(player, 3);
    if (["kel", "och", "kir", "ol"].includes(raid.stage)) this.flee();
  }

  /** Qo'shnilarning ovozi: uyidan turib baqirishadi. */
  cry(at, count) {
    const voices = this.social.villagers.filter((c) => c.person?.kind === "walk" && !c.person.child && !c.person.poor);
    for (let i = 0; i < count; i++) {
      const c = voices[(i * 7 + 3) % voices.length];
      this.later(0.5 + i * 1.4, () => {
        this.hooks.toast(`${c.name}: ${CRIES[i % CRIES.length]}`, 3);
        this.social.speak(c, CRIES[i % CRIES.length], "gazabda", true);
      });
    }
  }

  later(t, run) { (this.queue ??= []).push({ t, run }); }

  flee() {
    const raid = this.raid;
    const inside = raid.stage === "kir" || raid.stage === "ol";
    Object.assign(raid, { stage: "qoch", t: 0 });
    const street = STREETS_Z.reduce((a, b) => (Math.abs(b - raid.out.z) < Math.abs(a - raid.out.z) ? b : a));
    // hovli ichida bo'lsa avval darvozadan chiqadi
    const route = [...(inside ? [{ x: raid.gate.x, z: raid.gate.z }, raid.out] : []), { x: raid.out.x, z: street }, { x: -192, z: street }, { x: -350, z: street }, { x: -357, z: 24 }, { x: -382, z: 24 }, { x: CAMP.x + 2.6, z: CAMP.z }]; // anhordan ko'prik orqali
    for (const c of this.thieves) {
      c.way = route.map((p) => ({ ...p }));
      c.path = null;
      c.settled = false;
    }
  }

  /** Bitta o'g'ri tutildi: qo'l ko'taradi. */
  surrender(c, text = "Bo‘ldi, taslim! Urmanglar, hammasini aytaman!") {
    const raid = this.raid;
    if (!raid || raid.caught) return;
    raid.caught = c;
    Object.assign(raid, { stage: "taslim", t: 0 });
    c.path = null;
    this.law.summon?.();
    this.social.shout(c, text, "xafa", true, true);
  }

  struck(c) {
    const raid = this.raid;
    if (!raid || !c.free) return;
    if (raid.caught === c) {
      c.stun = 0.7;
      return this.social.shout(c, "Urmang, qo‘limni ko‘tardim-ku!", "xafa");
    }
    const hits = (raid.hits.get(c) ?? 0) + 1;
    raid.hits.set(c, hits);
    this.alarm(this.social.player);
    if (hits >= 2) return this.surrender(c);
    c.stun = 1.3;
    this.social.shout(c, "Voy! Qo‘yib yubor!", "gazabda", true, true);
  }

  near(at, reach) {
    return this.thieves.find((c) => c.free && c.body.root.visible && gap(c.body.root.position, at) < reach) ?? null;
  }

  /** E tugmasi. */
  prompt(at) {
    const raid = this.raid;
    if (!raid) return null;
    if (this.pile.visible && raid.loot && !raid.loot.returned && gap(this.pile.position, at) < 2.2)
      return ["E — o‘g‘irlangan narsani qaytarib olish", () => this.hooks.toast(this.giveBack(), 6)];
    if (raid.caught) return null;
    const close = this.near(at, 1.9);
    if (close) return ["E — o‘g‘rining yoqasidan tutish", () => { this.alarm(at); this.surrender(close); }];
    if (!raid.alarm && raid.stage !== "lager" && this.near(at, 16)) return ["E — baqirish: “O‘g‘ri!”", () => this.alarm(at)];
    return null;
  }

  /** Posbonning kadri. true: posbon tungi o'g'ri bilan band. */
  officerStep(officer, dt) {
    const raid = this.raid;
    if (!raid || !(raid.alarm || raid.caught)) return false;
    const target = raid.caught ?? this.near(officer.body.root.position, 60);
    if (!target) return false;
    const p = officer.body.root.position, t = target.body.root.position;
    officer.speed = 0;
    officer.body.root.visible = true;
    if (gap(p, t) > 1.25) this.work.go(officer, t.x, t.z, dt, 4.1, 1);
    else if (!raid.caught) this.surrender(target, "Posbon aka, taslim! Urmang!");
    else if (raid.stage === "taslim") {
      Object.assign(raid, { stage: "yiqildi", t: 0 });
      officer.path = null;
      this.social.shout(officer, "Yotqiz! Qimirlama! Qo‘llaring orqaga!", "gazabda", true, true);
      this.cry(t, 2);
    }
    // o'g'ri yotganida posbon cho'kkalab bosib turadi
    if (raid.stage === "yiqildi" && gap(p, t) <= 1.25) {
      officer.body.root.rotation.y = turn(p, t);
      officer.body.squat(0.3, 1);
    } else officer.body.animate(dt, officer.speed);
    return true;
  }

  walk(c, goal, dt, speed, reach = 0.5) {
    const there = gap(c.body.root.position, goal) < reach || this.work.go(c, goal.x, goal.z, dt, speed, reach);
    return there;
  }

  update(dt, player) {
    this.clock += dt;
    for (let i = (this.queue?.length ?? 0) - 1; i >= 0; i--) if ((this.queue[i].t -= dt) <= 0) this.queue.splice(i, 1)[0].run();
    this.flame.scale.y = 1 + Math.sin(this.clock * 9) * 0.12 + Math.sin(this.clock * 23) * 0.08;
    this.flame.visible = !!this.raid;
    const raid = this.raid, hour = this.hour;
    if (!raid) {
      const t = this.life.tungi;
      if (this.law.jailed) return;
      if (this.due()) return this.start(player);
      // kecha uxlab o'tib ketgan bo'lsa: qulfsiz ombor zarar ko'radi
      if (this.life.day > t.next + 1 || (this.life.day === t.next + 1 && hour >= 5)) {
        const locked = (this.life.inv.qulf ?? 0) > 0;
        if (Math.random() < 0.5 && !locked && this.life.money > 20000) {
          const money = Math.min(40000, Math.floor(this.life.money * 0.08));
          this.life.money -= money;
          this.hooks.toast(`Kechasi o‘g‘rilar hovlingizga kirib ${som(money)} olib ketibdi. Temirchidan qulf oling!`, 8);
        }
        this.schedule();
      }
      return;
    }
    // tong otdi: qochib ulgurganlari yo'qoladi
    if (hour >= 5.3 && hour < 21 && !raid.caught) {
      if (raid.loot && !raid.loot.returned) this.hooks.toast("Tong otdi. O‘g‘rilar tog‘ oshib ketdi, mol qaytmadi.", 6);
      return this.end();
    }
    raid.t += dt;
    const lead = this.thieves[0];
    const seen = this.near(player, 22);
    if (seen && !raid.seen && raid.stage !== "lager" && !raid.caught) {
      raid.seen = true;
      this.hooks.toast("Qorong‘uda qop ko‘targan ikki kishi… O‘g‘rilar!", 5);
    }

    this.thieves.forEach((c, i) => {
      if (!c.free) return;
      const body = c.body, root = body.root, p = root.position;
      c.speed = 0;
      // juda uzoqdagisi chizilmaydi
      root.visible = gap(p, player) < 130;
      if (c.stun > 0 && !(raid.caught === c && raid.stage === "yiqildi")) {
        c.stun -= dt;
        return body.work("zarba", 1 - Math.max(0, c.stun));
      }
      if (raid.caught === c) {
        // tutilgan o'g'ri tipirchilaydi; urilsa bir zum tinchiydi
        if (raid.stage === "yiqildi") return body.lie(dt, Math.min(1, raid.t * 2.5), (raid.t % 6) < 3.5 ? 1 : 0.25);
        root.rotation.y = turn(p, player);
        return (raid.t % 5) < 2.5 ? body.work("tipir", raid.t % 1) : body.work("taslim", 1);
      }
      const side = { x: i * 0.9, z: i * 0.5 };
      if (raid.stage === "kel") {
        const there = this.walk(c, { x: raid.out.x + side.x, z: raid.out.z + side.z }, dt, 1.6, 0.8);
        if (there && i === 0) Object.assign(raid, { stage: "och", t: 0 });
      } else if (raid.stage === "och") {
        root.rotation.y = turn(p, raid.gate);
        if (i === 0) return body.work("uzat", Math.min(1, raid.t / 2.2));
      } else if (raid.stage === "kir") {
        const there = this.walk(c, { x: raid.spot.x + side.x, z: raid.spot.z + side.z }, dt, 1.5, 0.9);
        if (i === 0 && (there || raid.t > 30)) Object.assign(raid, { stage: "ol", t: 0 });
      } else if (raid.stage === "ol") {
        return body.work("uzat", (raid.t * 0.7) % 1);
      } else if (raid.stage === "qoch" || raid.stage === "taslim" || raid.stage === "yiqildi") {
        const next = c.way?.[0];
        if (!next) {
          if (raid.stage === "qoch") Object.assign(raid, { stage: "lager", t: 0 });
          return;
        }
        if (this.walk(c, next, dt, raid.alarm ? 3.6 - i * 0.2 : 2.6, 1)) { c.way.shift(); c.path = null; }
      } else if (raid.stage === "lager") {
        const spot = { x: CAMP.x + (i ? -1.3 : 1.3), z: CAMP.z + (i ? 0.6 : -0.4) };
        if (gap(p, spot) > 0.5 && !c.settled) return void (this.walk(c, spot, dt, 1.4, 0.4), body.animate(dt, c.speed));
        c.settled = true;
        root.rotation.y = turn(p, CAMP);
        return body.sit(dt, true);
      }
      body.animate(dt, c.speed);
    });

    if (raid.stage === "och" && raid.t > 2.2) {
      if (raid.home && this.hooks.closed?.()) {
        this.hooks.toast("O‘g‘rilar darvozangizni turtib ko‘rishdi — ilingan ekan, qaytib ketishdi.", 8);
        this.hooks.sound("darvoza", raid.gate, 45);
        return this.flee();
      }
      if (raid.homeGate) raid.homeGate.open = true;
      this.hooks.sound("darvoza", raid.gate, 45);
      this.hooks.sound("it", raid.gate, 60);
      if (gap(raid.gate, player) < 45) this.hooks.toast(raid.home ? "Darvozangiz g‘ijirladi, itlar hurdi!" : "Qo‘shni darvozasi g‘ijirladi, itlar hurdi!", 4);
      Object.assign(raid, { stage: "kir", t: 0 });
    } else if (raid.stage === "ol" && raid.t > 5) {
      if (raid.home && (this.life.inv.qulf ?? 0) > 0 && Math.random() < 0.75) {
        this.hooks.toast("Ombor qulflangan — o‘g‘rilar ocholmadi va quruq qaytdi!", 7);
        this.flee();
      } else {
        this.steal();
        for (const c of this.thieves) c.sack.visible = true;
        this.hooks.toast(raid.home ? "Omboringizdan narsa o‘g‘irlandi! O‘g‘rilar g‘arbga, tog‘ etagiga ketyapti." : `Qo‘shni hovlidan ${raid.loot.name} o‘g‘irlandi! O‘g‘rilar tog‘ tomonga ketyapti.`, 8);
        this.flee();
      }
    } else if (raid.stage === "lager" && raid.t < dt * 2) {
      for (const c of this.thieves) c.sack.visible = false;
      this.pile.visible = !!raid.loot && !raid.loot.returned;
      if (!this.pile.visible && !raid.loot) return this.end();
    } else if (raid.stage === "yiqildi" && raid.t > 6 && !raid.asked) {
      // soqchilar turg'izib, rais oldiga olib ketadi
      raid.asked = true;
      return this.hooks.catch(raid.caught);
    } else if (raid.stage === "taslim" && raid.t > 25) {
      // posbon yetib kela olmasa ham mahalla o'zi yotqizadi
      Object.assign(raid, { stage: "yiqildi", t: 0 });
    }

    for (const c of this.thieves) {
      if (!c.sack.visible || !c.free) continue;
      c.body.hand(c.sack.position);
      c.sack.position.y -= 0.1;
    }
  }
}
