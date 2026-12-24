// Yashirin reja: rais yoki posbonni miltiq bilan qo'rqitib yoki urib yiqitib, qo'l-oyog'ini bog'lash,
// yelkada yerto'laga olib borish, hamyonini olish. Odamlar topib olsa quvg'in boshlanadi.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero } from "./actors.js";
import { height, inYard } from "./layout.js";
import { paint } from "./material.js";
import { clay } from "./world.js";

export const CELLAR = { x: -16, z: -20.3 };
const DOOR = { x: CELLAR.x, z: CELLAR.z + 2.4 };
const KNOCK = { x: 0, z: 8.6 }; // darvozangiz oldi
const SLOT = [{ x: CELLAR.x - 0.55, z: CELLAR.z - 0.2 }, { x: CELLAR.x + 0.55, z: CELLAR.z - 0.2 }];
export const TARGETS = {
  rais: { short: "Rais", money: 1500000, spots: [{ x: -12, z: 58 }, { x: -22, z: 50 }, { x: -2, z: 58 }] },
  posbon: { short: "Posbon", money: 400000, spots: [{ x: -34, z: 28 }, { x: -28, z: 14 }, { x: 56, z: 58 }] },
};
export const CREW_PRICE = 50000;
const CREW_SHARE = 0.2; // har bir sherikning ulushi
const NAMES = ["Sherik Anvar", "Sherik Zafar"];
const AGAIN = 5; // bir odamning hamyoni necha kunda to'ladi

const som = (n) => `${Math.round(n).toLocaleString("ru-RU")} so‘m`;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angle = (d) => Math.atan2(Math.sin(d), Math.cos(d));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const el = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });

/** O'yin soati (kunlar bilan birga). */
export const hours = (life) => (life.day + life.time) * 24;
/** Qidiruv shom tushganda boshlanadi; sheriklar poylasa bir-ikki soat kechroq. */
export const searchHour = (life) => 19 + (life.reja?.crew ?? 0);
/** Rais yo'qolsa shomni kutishmaydi: bir daqiqacha (sheriklar poylasa ko'proq) o'tib butun qishloq oyoqqa turadi. */
export const raisKnown = (life) => 2.5 + (life.reja?.crew ?? 0) * 1.5;
/** since: asir yerto'laga qamalgan payt. Posbonni kamida bir soatdan keyingi shomda (yoki bir kun o'tib ketsa) qidirishadi. */
const searchDue = (life, since, rais) => {
  if (rais) return hours(life) - since >= raisKnown(life);
  const hour = (life.time * 24) % 24, waited = hours(life) - since;
  return waited >= 26 || (waited >= 1 && (hour >= searchHour(life) || hour < 1));
};
/** Reja bo'yicha nishon yolg'iz chiqadigan payt. */
export const lureTime = (life) => { const h = (life.time * 24) % 24; return h >= 20 && h < 23; };
/** Sheriklar ulushidan keyin o'zingizga qoladigan pul. */
export const myShare = (money, crew) => Math.round((money * (1 - CREW_SHARE * crew)) / 1000) * 1000;

export class Raid {
  /** hooks: toast, perform(tur, sekund, keyin), changed(), busy() - hushsiz/uxlayapti, open() - oyna */
  constructor({ scene, social, law, events, work, life, ui, physics, hero, hooks }) {
    Object.assign(this, { scene, social, law, events, work, life, ui, physics, hero, hooks });
    this.data = life.reja ??= { target: null, crew: 0, held: {}, robbed: {}, noticed: 0 };
    this.ropes = {};
    this.crew = [];
    this.searchers = [];
    this.clock = 0;
    this.check = 0;
    this.warned = -9;
    this.buildCellar();
    for (const [id, h] of Object.entries(this.data.held)) {
      if (h.state === "taslim") { delete this.data.held[id]; continue; }
      if (h.state === "yelka" || h.state === "hamroh") h.state = "bogliq";
      this.capture(id);
      this.tie(id);
    }
  }

  man(id) { return id === "rais" ? this.events.head : this.law.officer; }
  held(id) { return this.data.held[id]; }
  get carried() { return Object.keys(this.data.held).find((id) => this.data.held[id].state === "yelka") ?? null; }
  get carrying() { return !!this.carried; }
  get masked() { return (this.life.inv.niqob ?? 0) > 0; }
  get locked() { return (this.life.inv.qulf ?? 0) > 0; }

  // ---------------------------------------------------------------- yerto'la
  buildCellar() {
    const { x, z } = CELLAR, y = height(x, z), material = clay();
    const group = new THREE.Group();
    group.position.set(x, y, z);
    this.scene.add(group);
    const put = (geometry, set, tint, px, py, pz) => {
      const mesh = new THREE.Mesh(paint(geometry, set, tint), material);
      mesh.position.set(px, py, pz);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    const wall = (w, d, px, pz) => {
      put(new THREE.BoxGeometry(w, 2.1, d), "loy", 0xb59a78, px, 1.05, pz);
      this.physics.solid(w / 2, 1.05, d / 2, x + px, y + 1.05, z + pz);
    };
    wall(3.4, 0.3, 0, -1.4);
    wall(0.3, 2.8, -1.55, 0);
    wall(0.3, 2.8, 1.55, 0);
    wall(0.85, 0.3, -1.12, 1.4);
    wall(0.85, 0.3, 1.12, 1.4);
    put(new THREE.BoxGeometry(3.7, 0.22, 3.3), "taxta", 0x6b5038, 0, 2.2, 0);
    put(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), "tuproq", 0x8a6c4c, 0, 2.28, 0).scale.set(2.1, 0.85, 1.9);
    for (const px of [-0.74, 0.74]) put(new THREE.BoxGeometry(0.12, 2.05, 0.38), "taxta", 0x5a4130, px, 1.02, 1.4);
    put(new THREE.BoxGeometry(1.7, 0.16, 0.4), "taxta", 0x5a4130, 0, 2.06, 1.4);
    put(new THREE.BoxGeometry(1.4, 0.05, 1), "somon", 0xc2a45a, 0, 0.03, -0.7);
    // eshik: asir ichkarida va siz uzoqda bo'lsangiz yopiq turadi
    this.hinge = new THREE.Group();
    this.hinge.position.set(x - 0.68, y, z + 1.52);
    this.scene.add(this.hinge);
    const door = new THREE.Mesh(paint(new THREE.BoxGeometry(1.36, 1.95, 0.08), "taxta", 0x7a5a3c), material);
    door.position.set(0.68, 0.98, 0);
    door.castShadow = door.receiveShadow = true;
    this.hinge.add(door);
    // osma qulf
    const iron = new THREE.MeshStandardMaterial({ color: 0x8d8f92, metalness: 0.75, roughness: 0.4 });
    this.padlock = new THREE.Group();
    this.padlock.position.set(1.2, 1.05, 0.09);
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 16, Math.PI), iron);
    shackle.position.y = 0.06;
    this.padlock.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.06), iron), shackle);
    this.padlock.visible = false;
    this.hinge.add(this.padlock);
    this.swing = 1;
  }

  // ---------------------------------------------------------------- qo'lga olish
  capture(id) {
    const c = this.man(id);
    this.social.interrupt?.(c);
    if (id === "rais") this.life.summon = 0;
    Object.assign(c, { raid: "asir", mode: "tinch", path: null, punch: 0, down: 0, gesture: 0, reel: 0, stagger: 0, asleep: false });
    if (id === "posbon") {
      this.law.wanted = null; // o'zi bog'langan: hozircha quvadigan odam yo'q
      this.law.loot ??= [];
    }
    c.body.root.visible = true;
  }

  /** Qo'l va oyoqqa arqon o'raladi: suyakka biriktiriladi, holat almashsa birga yuradi. */
  tie(id) {
    this.ropes[id] ??= this.loops(this.man(id));
  }

  /** Istalgan odamning qo'l-oyog'iga arqon o'ramlari (yechish uchun qaytariladi). */
  loops(c) {
    const bones = c.body.rig?.bones;
    if (!bones) return [];
    const material = new THREE.MeshStandardMaterial({ color: 0xb89660, roughness: 0.95 });
    const a = new THREE.Vector3(), b = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1);
    c.body.root.updateWorldMatrix(true, true);
    return [["handL", "forearmL", 0.043], ["handR", "forearmR", 0.043], ["footL", "shinL", 0.062], ["footR", "shinR", 0.062]].map(([end, limb, radius]) => {
      bones[end].node.getWorldPosition(a);
      bones[limb].node.getWorldPosition(b);
      const loop = new THREE.Group();
      for (const shift of [-0.018, 0.018]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.014, 6, 14), material);
        ring.position.z = shift;
        loop.add(ring);
      }
      loop.position.copy(a).lerp(b, 0.08);
      loop.quaternion.setFromUnitVectors(z, b.sub(a).normalize());
      this.scene.add(loop);
      bones[limb].node.attach(loop);
      return loop;
    });
  }

  free(id, spot) {
    const c = this.man(id);
    for (const loop of this.ropes[id] ?? []) loop.parent?.remove(loop);
    delete this.ropes[id];
    delete this.data.held[id];
    Object.assign(c, { raid: null, mode: "tinch", path: null, timer: 0, hits: 0 });
    const at = spot ?? DOOR, root = c.body.root;
    root.position.set(at.x, height(at.x, at.z), at.z);
    root.rotation.set(0, 0, 0);
    c.body.animate(0, 0);
  }

  /** Yaqinda (devor to'smagan) uyg'oq katta odam ko'rib qoldimi. */
  seen(at, extra = 0) {
    const night = (this.life.time * 24) % 24, dark = night >= 20 || night < 5 ? 0.7 : 1;
    return this.law.witness(at, null, (this.masked ? 6 : 13) * dark + extra);
  }

  /** Kimdir ko'rdi: qidiruv darhol boshlanadi; niqobsiz bo'lsangiz posbon ham sizni qidiradi. */
  alarm(witness, what) {
    if (this.data.noticed) return;
    this.data.noticed = 1;
    this.social.shout(witness, pick(["Voy dod! Odamni bog‘lashyapti!", "Hoy, odamlar! Yordam bering!", "Ko‘rdim! Qo‘yib yubor uni!"]), "gazabda", true, true);
    if (this.masked) this.hooks.toast("Sizni ko‘rib qolishdi, lekin niqobda tanishmadi. Odamlar qidirishga tushdi!", 6);
    else this.law.report(what, 500000, witness);
    this.startSearch();
    this.hooks.changed();
  }

  /** Miltiq bilan qo'rqitish (F). Nishon rais yoki posbon bo'lsa true. */
  threaten() {
    if (this.life.tool !== "miltiq" || !this.life.inv.miltiq || this.carrying) return false;
    const at = this.hero.root.position, yaw = this.hero.root.rotation.y;
    const id = Object.keys(TARGETS).find((key) => {
      const c = this.man(key), p = c.body.root.position, d = gap(p, at);
      return !this.held(key) && c.body.root.visible && d < 8 && d > 0.4 && Math.abs(angle(Math.atan2(p.x - at.x, p.z - at.z) - yaw)) < 0.45
        && !this.physics.blocked({ x: at.x, y: at.y + 1.4, z: at.z }, { x: p.x, y: p.y + 1.2, z: p.z });
    });
    if (!id) return false;
    this.hooks.perform("miltiq", 1.2, () => {
      const c = this.man(id);
      if (c.body.root.visible && !this.held(id)) {
        this.capture(id);
        this.data.held[id] = { state: "taslim", t: 0 };
        this.social.shout(c, id === "rais" ? "Otma! Otma, bolam! Mana, qo‘lim tepada…" : "Miltiqni tushir! Bo‘ldi, qo‘l ko‘tardim!", "xafa");
        this.hooks.toast("Qimirlamay turibdi. Yaqinlashib E bilan qo‘l-oyog‘ini bog‘lang.", 5);
        const witness = this.seen(c.body.root.position);
        if (witness) this.alarm(witness, "miltiq o‘qtalganingizni ko‘rishdi");
      }
    });
    return true;
  }

  /** Bog'lasa bo'ladimi: taslim bo'lgan yoki urib yiqitilgan. */
  tieable(id) {
    const c = this.man(id), h = this.held(id);
    if (h) return h.state === "taslim";
    return c.body.root.visible && (c.mode === "yiqildi" || c.down > 0);
  }

  bind(id) {
    this.hooks.perform("ol", this.data.crew ? 2 : 4, () => {
      if (!this.tieable(id) || !(this.life.inv.arqon > 0)) return;
      const c = this.man(id), p = c.body.root.position;
      if (!--this.life.inv.arqon) delete this.life.inv.arqon;
      const knocked = !this.held(id);
      this.capture(id);
      if (knocked && this.social.crowd?.victim === c) this.social.crowd.end();
      this.data.held[id] = { state: "bogliq", x: p.x, z: p.z, yaw: c.body.root.rotation.y };
      this.pose(c, "bogliq", 0);
      this.tie(id);
      this.social.shout(c, "Nima qilyapsan?! Yech meni!", "gazabda");
      this.hooks.toast("Qo‘l-oyog‘i bog‘landi. E bilan yelkaga oling va yerto‘laga olib boring.", 6);
      const witness = this.seen(p);
      if (witness) this.alarm(witness, "odam bog‘lab qo‘yganingizni ko‘rishdi");
      this.hooks.changed();
    });
  }

  lift(id) {
    this.hooks.perform("ol", 1.2, () => {
      if (this.held(id)?.state !== "bogliq" || this.carrying) return;
      this.data.held[id] = { state: "yelka" };
      this.hooks.toast("Yelkaga oldingiz. Hovlingizning g‘arbiy burchagidagi yerto‘laga boring. Odamlarga ko‘rinmang!", 7);
      this.hooks.changed();
    });
  }

  drop() {
    const id = this.carried;
    if (!id) return;
    const at = this.hero.root.position, yaw = this.hero.root.rotation.y;
    let x = at.x + Math.sin(yaw) * 0.8, z = at.z + Math.cos(yaw) * 0.8;
    if (this.physics.blocked({ x: at.x, y: at.y + 0.6, z: at.z }, { x, y: at.y + 0.5, z })) [x, z] = [at.x, at.z];
    this.data.held[id] = { state: "bogliq", x, z, yaw };
    this.man(id).body.root.rotation.set(0, yaw, 0);
    this.hooks.changed();
  }

  store(id = this.carried) {
    if (!id) return;
    const slot = SLOT[Object.values(this.data.held).filter((h) => h.state === "yertola").length % SLOT.length];
    const by = this.held(id)?.by;
    this.data.held[id] = { state: "yertola", x: slot.x, z: slot.z, yaw: 0, since: hours(this.life), ...(by && { by }) };
    this.man(id).body.root.rotation.set(0, 0, 0);
    this.hooks.toast(`Qo‘l-oyog‘i bog‘liq holda yerto‘laga qamadingiz${this.locked ? ", eshikni qulfladingiz" : " (qulf yo‘q: temirchidan yoki do‘stingiz Sherzoddan oling)"}. ${id === "rais" ? "Bir daqiqacha o‘tib butun qishloq uni qidirishga tushadi" : `Shom tushganda (${searchHour(this.life)}:00) odamlar qidiradi`} — darvozalarni ilib qo‘ying. E — hamyoni.`, 10);
    this.hooks.changed();
  }

  // ---------------------------------------------------------------- yerto'ladagi ishlar
  menu() {
    this.ui.show("Yerto‘la", (life) => {
      const out = [el("p", "note", `Hamyoningizda: ${som(life.money)}${this.data.crew ? ` · sheriklar: ${this.data.crew}` : ""}`)];
      const ids = Object.keys(this.data.held).filter((id) => this.held(id).state === "yertola");
      if (!ids.length) out.push(el("p", "note", "Yerto‘la bo‘sh."));
      else out.push(el("p", "note", `${this.locked ? "Eshik qulflangan: odamlar buzishiga vaqt ketadi." : "Qulf yo‘q: topishsa darrov ochishadi."} ${this.held("rais") ? "Rais yo‘qligi tez bilinadi: butun qishloq qidiradi." : `Qidiruv shomda (${searchHour(life)}:00) boshlanadi.`}`));
      for (const id of ids) {
        const t = TARGETS[id], ready = this.ready(id);
        out.push(this.ui.row(`${t.short}ning hamyoni`, ready ? `${som(t.money)} · sizga ${som(myShare(t.money, this.data.crew))}` : "Bo‘sh: yaqinda olingan", "Olish", ready, () => this.rob(id)));
        out.push(this.ui.row(`${t.short}ni qo‘yib yuborish`, this.masked ? "Niqobda edingiz: sizni tanimaydi" : "Niqobsiz edingiz: posbonga sizni aytadi", "Yechish", true, () => this.release(id)));
      }
      return out;
    });
  }

  ready(id) { return this.data.robbed[id] === undefined || this.life.day - this.data.robbed[id] >= AGAIN; }

  rob(id) {
    if (!this.ready(id) || !this.held(id)) return;
    const mine = myShare(TARGETS[id].money, this.data.crew);
    this.data.robbed[id] = this.life.day;
    this.life.money += mine;
    this.law.take({ money: mine }); // qo'lga tushsangiz qaytarib olinadi
    this.social.shout(this.man(id), "Hamma pulimni olding-a! Buning javobini berasan!", "gazabda");
    this.hooks.toast(`Hamyonidan ${som(mine)} oldingiz.${this.data.crew ? " Sheriklar ulushini oldi." : ""}`, 6);
    this.hooks.changed();
    this.ui.refresh();
  }

  release(id) {
    if (!this.held(id)) return;
    const hired = this.held(id).by === "sherzod", masked = this.masked || hired, c = this.man(id);
    this.free(id);
    if (!Object.keys(this.data.held).length) this.stopSearch();
    if (masked) {
      this.social.shout(c, "Kim edi u? Yuzini ko‘rmadim…", "xafa");
      this.hooks.toast(`${TARGETS[id].short}ni qo‘yib yubordingiz. ${hired ? "Uni niqobli sherigingiz olib kelgan edi, sizni ko‘rmadi." : "Niqobda edingiz, sizni tanimadi."}`, 6);
    } else this.law.report(`${TARGETS[id].short.toLowerCase()}ni bog‘lab qamaganingiz uchun`, 500000);
    this.ui.close();
    this.hooks.changed();
  }

  // ---------------------------------------------------------------- qidiruv va quvg'in
  /** Qidiruvchilar boradigan joy: yashirilgan asir (yoki uni ko'tarib ketayotgan siz). */
  goal() {
    const h = Object.values(this.data.held)[0];
    if (!h) return null;
    if (h.state === "yertola") return DOOR;
    return h.state === "bogliq" || h.state === "hamroh" ? h : this.hero.root.position;
  }

  /** Darvozalar ilingan va asir hovli ichida bo'lsa, odamlar faqat darvozagacha kela oladi. */
  barred() {
    const g = this.goal();
    return !!g && !!this.hooks.closed?.() && inYard(g);
  }

  startSearch() {
    this.data.noticed = 1;
    // rais yo'qolsa uch kishi emas, butun qishloq qidiradi (vahima.js)
    if (this.panic && this.held("rais")) return this.panic.start();
    const goal = this.barred() ? KNOCK : this.goal();
    if (!goal || this.searchers.length) return;
    const far = (c) => gap(c.body.root.position, goal);
    // yo'l uzunligi: devorni aylanib yuradigan bo'lsa to'g'ri masofadan ancha uzun chiqadi
    const walk = (from) => {
      let at = from, sum = 0;
      for (const next of this.work.nav.path(from, goal) ?? []) { sum += gap(at, next); at = next; }
      return gap(at, goal) < 2 ? sum : Infinity;
    };
    const men = this.social.villagers
      .filter((c) => !c.raid && c.mode === "tinch" && !c.child && !c.female && !c.herder && !c.asleep && !c.person?.kind?.startsWith("vendor"))
      .sort((a, b) => far(a) - far(b)).slice(0, 3);
    const start = Math.random() * Math.PI * 2;
    for (const [i, c] of men.entries()) {
      // uzoqdagilar yaqinroqdan kirib keladi: yo'li 18–40 m bo'lgan joy tanlanadi
      const now = walk(c.body.root.position);
      if (now > 40 || far(c) < 14) {
        let best = null, length = now;
        for (let k = 0; k < 16; k++) {
          const turn = start + i * 0.5 + k * 0.8, r = k < 8 ? 24 : 18, x = goal.x + Math.sin(turn) * r, z = goal.z + Math.cos(turn) * r;
          if (!this.work.nav.free(x, z)) continue;
          const way = walk({ x, z });
          if (way < length) [best, length] = [{ x, z }, way];
          if (way <= 40) break;
        }
        if (best) c.body.root.position.set(best.x, height(best.x, best.z), best.z);
      }
      Object.assign(c, { raid: "qidiruv", path: null, indoors: false });
      if (c.person) c.person.busy = true;
      this.work.hold(c);
      this.searchers.push(c);
    }
    if (this.searchers.length) {
      const who = Object.keys(this.data.held).map((id) => TARGETS[id].short).join(" va ");
      this.hooks.toast(`${who} yo‘qolgani bilindi: odamlar qidirib kelyapti! To‘xtating yoki asirni yechib yuboring.`, 8);
      this.social.shout(this.searchers[0], `${who}! Qayerdasiz?`, "xafa", true, true);
    }
  }

  stopSearch() {
    this.panic?.stop();
    for (const c of this.searchers) {
      if (c.raid !== "qidiruv") continue;
      c.raid = null;
      c.path = null;
      this.work.assign(c, ["uyga"]);
      c.pause = 0;
    }
    this.searchers = [];
    this.data.noticed = 0;
    this.again = null;
    this.knocked = this.waited = this.breaking = 0;
  }

  search(dt) {
    if (!this.goal()) return;
    if (this.panic && this.held("rais")) {
      if (!this.panic.active && !this.panic.fighting) this.panic.start();
      return;
    }
    const barred = this.barred(), goal = barred ? KNOCK : this.goal();
    // urilgan yoki boshqa ishga o'tgan odam qidiruvdan chiqadi
    this.searchers = this.searchers.filter((c) => c.raid === "qidiruv");
    if (!this.searchers.length) {
      // hammasini to'xtatdingiz: bir ozdan keyin boshqalar keladi
      this.again ??= hours(this.life) + 2;
      if (hours(this.life) >= this.again) { this.again = null; this.startSearch(); }
      return;
    }
    let atGate = null, atDoor = null;
    for (const c of this.searchers) {
      const p = c.body.root.position;
      if (c.person) c.person.busy = true;
      c.body.root.visible = gap(p, this.hero.root.position) < 80;
      c.speed = 0;
      this.work.go(c, goal.x, goal.z, dt, 2.4, 0.6);
      c.body.animate(dt, c.speed);
      if (gap(p, goal) >= (barred ? 3.2 : 1.8)) continue;
      if (barred) { atGate = c; continue; }
      // qulfni buzishga vaqt ketadi
      if (goal !== DOOR || !this.locked) return this.found(c);
      atDoor = c;
    }
    if (atDoor) {
      if (!this.breaking) {
        this.hooks.toast("Ular yerto‘la qulfini buzishyapti! Yarim daqiqa bor.", 7);
        this.social.shout(atDoor, "Qulf osilgan! Bolta olib keling, buzamiz!", "gazabda");
      }
      if ((this.breaking = (this.breaking ?? 0) + dt) > 30) return this.found(atDoor);
    }
    if (barred) {
      // darvozadan kira olmaydi: taqillatib, baqirib, oxiri qaytib ketadi
      this.waited = (this.waited ?? 0) + dt;
      if (atGate) {
        if (!this.knocked) {
          this.hooks.toast("Odamlar darvozangiz oldiga kelishdi! Ochmang — birozdan keyin ketishadi.", 7);
          this.hooks.knock?.(KNOCK);
        }
        this.knocked = (this.knocked ?? 0) + dt;
      }
      if (this.knocked > 40 || this.waited > 150) {
        this.data.turned = hours(this.life);
        this.stopSearch();
        this.hooks.toast("Odamlar darvozadan qaytib ketishdi. Ertaga shomda yana kelishadi.", 8);
        this.hooks.changed();
        return;
      }
    }
    if ((this.shoutIn = (this.shoutIn ?? 5) - dt) <= 0) {
      this.shoutIn = 7;
      const lines = barred ? ["Darvozani oching! Raisni qidiryapmiz!", "Uyda bormisiz? Javob bering!", "Qorong‘i tushdi, ochib qo‘ying darvozani!"] : ["Shu atrofda bo‘lishi kerak!", "Hovlilarni bir-bir qaranglar!", "Eshityapsizmi? Javob bering!"];
      this.social.shout(pick(this.searchers), pick(lines), "xafa");
      if (barred && this.knocked) this.hooks.knock?.(KNOCK);
    }
  }

  /** Odamlar topib oldi: asirlar yechiladi, sizni quvishadi. */
  found(witness) {
    const ids = Object.keys(this.data.held);
    const who = ids.map((id) => TARGETS[id].short.toLowerCase()).join(" va ");
    const mine = this.carried;
    for (const id of ids) {
      const h = this.held(id);
      this.free(id, h.state === "bogliq" || h.state === "hamroh" ? h : h.state === "yelka" ? this.hero.root.position : DOOR);
    }
    const men = this.panic?.active ? this.panic.members : this.searchers;
    this.stopSearch();
    this.social.shout(witness, "Topdik! Ana u! Ushlanglar!", "gazabda", true, true);
    this.law.report(`${who}ni bog‘lab ${mine ? "olib ketayotganingiz" : "qamaganingiz"} ochildi`, 800000, witness);
    this.law.mob();
    if (this.panic) this.panic.attack(men, witness);
    else for (const c of men) {
      this.social.relation(c).a = 95;
      this.social.fight(c);
    }
    this.hooks.toast("Odamlar topib olishdi! Qoching yoki yashirining, bo‘lmasa qamoqqa tushasiz.", 8);
    this.hooks.changed();
  }

  // ---------------------------------------------------------------- sheriklar
  member(i) {
    if (this.crew[i]) return this.crew[i];
    const body = new Hero(clone(this.social.models.qishloqi), i ? 0x34302a : 0x232830, true);
    this.scene.add(body.root);
    const at = this.hero.root.position;
    body.root.position.set(at.x - 1, at.y, at.z - 1);
    body.animate(0, 0);
    const c = this.social.character(`sherik${i}`, { body, name: NAMES[i], female: false, indoors: false, puppet: true, raid: "sherik", role: "yigitning yashirin sherigisan: ehtiyotkor, kam gapirasan" });
    this.social.extra.push(c);
    return (this.crew[i] = c);
  }

  follow(dt) {
    const hero = this.hero.root, yaw = hero.rotation.y;
    for (let i = 0; i < NAMES.length; i++) {
      if (i >= this.data.crew) {
        if (this.crew[i]) this.crew[i].body.root.visible = false;
        continue;
      }
      const c = this.member(i), p = c.body.root.position, side = i ? 1.1 : -1.1;
      c.body.root.visible = !this.law.jailed;
      const x = hero.position.x - Math.sin(yaw) * 1.7 + Math.cos(yaw) * side, z = hero.position.z - Math.cos(yaw) * 1.7 - Math.sin(yaw) * side;
      const d = gap(p, hero.position);
      if (d > 30) { p.set(x, height(x, z), z); c.path = null; }
      c.speed = 0;
      if (gap(p, { x, z }) > 0.9) this.work.go(c, x, z, dt, d > 5 ? 5 : 2.5, 0.5);
      else c.body.root.rotation.y += angle(yaw - c.body.root.rotation.y) * Math.min(1, dt * 3);
      c.body.animate(dt, c.speed);
    }
  }

  // ---------------------------------------------------------------- reja oynasi (qurol sotuvchida)
  lure(id) {
    if (!TARGETS[id] || this.data.target !== id || this.held(id) || !lureTime(this.life)) return null;
    return (this.spots ??= {})[id] ??= TARGETS[id].spots.find((s) => this.work.nav.free(s.x, s.z)) ?? TARGETS[id].spots[0];
  }

  plan() {
    this.ui.show("Yashirin reja", (life) => {
      const title = (t) => el("h3", "", t), note = (t) => el("p", "note", t);
      const have = (id) => life.inv[id] ?? 0;
      const out = [note("“Gap shu yerda qoladi. Nishonni tanla, anjomni bozordan ol, kechasi ish qilamiz.”"), title("Nishon")];
      for (const [id, t] of Object.entries(TARGETS)) {
        const on = this.data.target === id;
        out.push(this.ui.row(`${t.short} — hamyonida ${som(t.money)}`, on ? "Tanlangan: 20:00–23:00 da yolg‘iz chiqadi" : "20:00–23:00 da yolg‘iz qoladi", on ? "Bekor qilish" : "Tanlash", true, () => {
          this.data.target = on ? null : id;
          this.hooks.changed();
          this.ui.refresh();
        }));
      }
      out.push(title("Sheriklar"));
      out.push(this.ui.row(`Sherik yollash (${this.data.crew}/2)`, `${som(CREW_PRICE)} · pulning 20% ini oladi, poylaydi va tez bog‘laydi`, "Yollash", this.data.crew < 2 && life.money >= CREW_PRICE, () => {
        life.money -= CREW_PRICE;
        this.data.crew++;
        this.hooks.changed();
        this.ui.refresh();
      }));
      if (this.data.crew) out.push(this.ui.row("Sheriklarga javob berish", "Ular uyiga ketadi", "Ketsin", true, () => { this.data.crew = 0; this.hooks.changed(); this.ui.refresh(); }));
      out.push(title("Anjomlar (bozorda “Olib sotar”da)"));
      out.push(note(`Arqon: ${have("arqon") ? `${have("arqon")} ta` : "yo‘q — busiz bog‘lab bo‘lmaydi"} · Niqob: ${have("niqob") ? "bor" : "yo‘q — tanib qolishadi"} · Qulf: ${have("qulf") ? "bor" : "yo‘q — tezroq topishadi"} · Miltiq: ${have("miltiq") ? "bor" : "yo‘q — urib yiqitishga to‘g‘ri keladi"}`));
      out.push(title("Ish tartibi"));
      for (const line of [
        "1. Kechqurun nishonning oldiga boring (xaritada qizil belgi).",
        "2. Miltiqni tanlab (0) unga qarab F bosing yoki mushtlab yiqiting (G).",
        "3. E — qo‘l-oyog‘ini bog‘lang, yana E — yelkaga oling.",
        "4. Hovlingizning g‘arbiy burchagidagi yerto‘laga olib boring, E — qamang.",
        "5. Yerto‘lada E — hamyonini oling. Odamlar kelib qolmasin!",
        "6. Rais yo‘qolsa butun qishloq uyma-uy qidiradi, eshik va darvozalarni sindiradi. Darvozani iling (E) — bu vaqt yutadi.",
        "7. Topishsa hamma hujum qiladi: G — urish, F — yiqilganning puli, C — pusib yashirinish. Sherzod yoningizda turadi.",
      ]) out.push(note(line));
      return out;
    });
  }

  // ---------------------------------------------------------------- E tugmasi
  nearby(at) {
    const mine = this.carried;
    if (mine) {
      if (gap(at, DOOR) < 1.8 || gap(at, CELLAR) < 1.4) return [`E — ${TARGETS[mine].short.toLowerCase()}ni yerto‘laga qamash`, () => this.store()];
      return ["E — yelkadan yerga qo‘yish", () => this.drop()];
    }
    for (const id of Object.keys(TARGETS)) {
      const c = this.man(id), h = this.held(id), name = TARGETS[id].short.toLowerCase();
      if (h?.state === "yertola" || gap(at, c.body.root.position) > 2.2) continue;
      if (h?.state === "bogliq") return [`E — ${name}ni yelkaga olish`, () => this.lift(id)];
      if (!this.tieable(id)) continue;
      if (!(this.life.inv.arqon > 0)) return ["Bog‘lash uchun arqon kerak (bozorda “Olib sotar”da)", () => {}];
      return [`E — ${name}ning qo‘l-oyog‘ini bog‘lash`, () => this.bind(id)];
    }
    if (Object.values(this.data.held).some((h) => h.state === "yertola") && (gap(at, DOOR) < 2 || gap(at, CELLAR) < 1.6)) return ["E — asir: hamyoni yoki qo‘yib yuborish", () => this.menu()];
    return null;
  }

  status() {
    if (this.carrying) return `Yelkada: ${TARGETS[this.carried].short} — yerto‘laga olib boring`;
    const inside = Object.entries(this.data.held).find(([, h]) => h.state === "yertola");
    if (inside) {
      if (this.data.noticed) return "Odamlar asirni qidiryapti!";
      return inside[0] === "rais" ? "Yerto‘lada: Rais · qishloq uni hali sezmadi" : `Yerto‘lada: ${TARGETS[inside[0]].short} · qidiruv shomda (${searchHour(this.life)}:00)`;
    }
    const t = TARGETS[this.data.target];
    return t && lureTime(this.life) ? `Reja: ${t.short} hozir yolg‘iz (xaritada qizil belgi)` : "";
  }

  /** Xaritadagi qizil belgi. */
  mark() {
    return this.carrying ? CELLAR : this.lure(this.data.target);
  }

  // ---------------------------------------------------------------- har kadr
  pose(c, state, dt) {
    const b = c.body;
    b.time += dt;
    b.enter(state);
    const a = { head: [0.15, Math.sin(b.time * 0.9) * 0.3] };
    let drop = 0;
    for (const [side, o] of [["L", 1], ["R", -1]]) {
      if (state === "taslim") {
        a[`upperarm${side}`] = [0, 0, o * 2.5];
        a[`forearm${side}`] = [-0.2, 0, o * 0.5];
      } else {
        a[`thigh${side}`] = [-1.5, o * 0.03];
        a[`shin${side}`] = [0.12];
        a[`upperarm${side}`] = [0.45, 0, o * 0.06];
        a[`forearm${side}`] = [-0.2, 0, -o * 0.75];
        drop = 0.82;
      }
    }
    b.apply(a, drop);
    b.settle();
  }

  update(dt) {
    this.clock += dt;
    this.follow(dt);
    const hero = this.hero.root;
    if (this.law.jailed && Object.keys(this.data.held).length) {
      for (const id of Object.keys(this.data.held)) this.free(id);
      this.stopSearch();
      this.data.crew = 0;
    }
    if (this.carrying && this.hooks.busy()) this.drop();

    for (const [id, h] of Object.entries(this.data.held)) {
      const c = this.man(id), root = c.body.root;
      if (h.state === "hamroh" && this.porter) {
        // Sherzod yelkasida
        const porter = this.porter.root, yaw = porter.rotation.y;
        Object.assign(h, { x: porter.position.x, z: porter.position.z });
        root.visible = porter.visible;
        root.position.set(porter.position.x - Math.sin(yaw) * 0.08, porter.position.y + 1.4, porter.position.z - Math.cos(yaw) * 0.08);
        root.rotation.set(0, yaw + Math.PI / 2, 0);
        c.body.lie(dt);
        for (const [side, o] of [["L", 1], ["R", -1]]) {
          this.porter.rig.pose(`upperarm${side}`, -0.5, 0, o * 1.7);
          this.porter.rig.pose(`forearm${side}`, -1.5, 0, -o * 0.3);
        }
        continue;
      }
      if (h.state === "yelka") {
        const yaw = hero.rotation.y;
        // saqlangan o'yin yuklanganda qayerda qolgani ma'lum bo'lsin
        Object.assign(h, { x: hero.position.x, z: hero.position.z, yaw });
        root.visible = true;
        root.position.set(hero.position.x - Math.sin(yaw) * 0.08, hero.position.y + 1.4, hero.position.z - Math.cos(yaw) * 0.08);
        root.rotation.set(0, yaw + Math.PI / 2, 0);
        c.body.lie(dt);
        // qahramon qo'llari bilan ushlab turadi
        for (const [side, o] of [["L", 1], ["R", -1]]) {
          this.hero.rig.pose(`upperarm${side}`, -0.5, 0, o * 1.7);
          this.hero.rig.pose(`forearm${side}`, -1.5, 0, -o * 0.3);
        }
        continue;
      }
      if (h.state === "taslim") {
        h.t += dt;
        root.visible = true;
        root.rotation.y = Math.atan2(hero.position.x - root.position.x, hero.position.z - root.position.z);
        this.pose(c, "taslim", dt);
        if (gap(root.position, hero.position) > 9 || h.t > 30) {
          const escaped = root.position.clone();
          this.free(id, escaped);
          this.social.shout(c, "Yordam bering! Qurollik odam!", "gazabda", true, true);
          if (!this.masked) this.law.report("odamga qurol o‘qtalganingiz uchun", 250000);
          this.hooks.toast("Qochib ketdi!", 4);
        }
        continue;
      }
      root.visible = gap(root.position, hero.position) < 80;
      root.position.set(h.x, height(h.x, h.z), h.z);
      root.rotation.set(0, h.yaw, 0);
      this.pose(c, "bogliq", dt);
    }

    const held = Object.values(this.data.held);
    if ((this.check -= dt) <= 0) {
      this.check = 1;
      if (held.length && !this.data.noticed) {
        const inside = held.find((h) => h.state === "yertola");
        const quiet = this.data.turned !== undefined && hours(this.life) - this.data.turned < 18; // bugun kelib ketishdi
        const rais = this.held("rais")?.state === "yertola" ? this.held("rais") : null;
        if (rais && searchDue(this.life, rais.since, true)) this.startSearch();
        else if (!rais && inside && !quiet && searchDue(this.life, inside.since)) this.startSearch();
        // ochiqda yotgan yoki yelkadagi asirni o'tgan-ketgan ko'rib qoladi
        for (const h of held) {
          if (h.state === "yertola" || h.state === "taslim" || h.by) continue; // Sherzod ishini o'zi poylaydi
          const witness = this.seen(h.state === "yelka" ? hero.position : { x: h.x, y: hero.position.y, z: h.z });
          if (witness) this.alarm(witness, "odam olib ketayotganingizni ko‘rishdi");
        }
      }
      // sheriklar poylaydi: odam yaqinlashsa oldindan ogohlantiradi
      if (this.data.crew && !this.data.noticed && held.some((h) => h.state !== "yertola") && this.clock - this.warned > 8 && this.seen(hero.position, 8)) {
        this.warned = this.clock;
        this.social.shout(this.member(0), "Ehtiyot bo‘l, odam kelyapti!", "jahldor", false);
        this.hooks.toast("Sherik: ehtiyot bo‘l, odam yaqinlashyapti!", 3);
      }
      // nishon yolg'iz chiqqanda bir marta xabar beriladi
      if (this.data.target && this.lure(this.data.target) && this.told !== this.life.day) {
        this.told = this.life.day;
        this.hooks.toast(`Reja vaqti: ${TARGETS[this.data.target].short} hozir yolg‘iz. Xaritadagi qizil belgiga boring.`, 7);
      }
    }
    // bilingandan keyin qidiruv (saqlangan o'yin yuklanganda ham) davom etadi
    if (held.length && this.data.noticed) this.search(dt);
    else if (!held.length && (this.data.noticed || this.searchers.length)) this.stopSearch();

    const open = !held.some((h) => h.state === "yertola") || gap(hero.position, CELLAR) < 5 ? 1 : 0;
    this.swing += (open - this.swing) * Math.min(1, dt * 4);
    this.hinge.rotation.y = -this.swing * 2.3;
    this.padlock.visible = this.locked && held.some((h) => h.state === "yertola") && this.swing < 0.3;
  }
}
