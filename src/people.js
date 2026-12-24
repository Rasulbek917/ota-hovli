// Qishloq odamlari: kochada yuradiganlar, sotuvchilar, dehqonlar va choyxonada otirganlar.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero, swing } from "./actors.js";
import { height, soriSeats, STREETS_X, STREETS_Z } from "./layout.js";
import { quality } from "./sifat.js";
import { OTCHI, TEMIRCHI } from "./usta.js";

const MEN = ["Sobir aka", "Eshmat buva", "Jamshid", "Toshpo‘lat ota", "Botir", "Ilhom aka", "Rustam", "Hamid ota", "Sardor", "Nodir aka"];
const WOMEN = ["Xolida opa", "Gulnora", "Zaynab xola", "Mohira", "Dilbar opa", "Saodat buvi"];
const BOYS = ["Bekzod", "Jasur", "Otabek", "Doniyor"], GIRLS = ["Madina", "Sevinch", "Zilola", "Robiya"];
export const CHILD = 0.62; // bolaning bo'yi (kattaga nisbatan)

export const LINES = [
  "Assalomu alaykum! Havo yaxshi bugun.",
  "Ekinni vaqtida sug‘orsang, hosil mo‘l bo‘ladi.",
  "Bozorda narx har kuni o‘zgaradi, shoshilmay soting.",
  "Kechasi salqin, uzun choponsiz yurmang.",
  "Asal qimmat, uyalaringizdan xabar oling.",
  "O‘tni chalg‘i bilan o‘ring, keyin panshaxada yig‘ing.",
  "Charchasangiz karavotda uxlab oling.",
  "Tog‘ tomonga otda borsangiz tezroq.",
  "Quduq suvi muzdek, ichib keting.",
];

const VENDORS = [
  { x: 14.2, z: 31.9, rot: 0, name: "Urug‘ sotuvchi", shop: ["urug_bugdoy", "urug_pomidor", "urug_sabzi", "urug_piyoz", "urug_karam", "urug_qovun", "kochat_urik", "kochat_tut"], goods: ["urug_qop", 4] },
  { x: 24.6, z: 31.9, rot: 0, name: "Novvoy xola", female: true, shop: ["non", "un"], goods: ["non", 5] },
  { x: 35, z: 31.9, rot: 0, name: "Kiyim sotuvchi", shop: ["telpak", "salla", "chopon"], goods: ["telpak", 2] },
  { x: 19.4, z: 40.4, rot: 0, name: "Olib sotar", shop: ["arqon", "niqob"] },
  { x: 40.2, z: 40.4, rot: 0, name: "Sabzavotchi opa", female: true, shop: ["non"], goods: ["qovun_", 0] },
  { x: 29.8, z: 51.1, rot: Math.PI, name: "Dallol aka", shop: [] },
];

// qo'shimcha rastalar: qassoblar, yangi sotuvchilar va chorva bozori
const STALLS = [
  { x: 45.4, z: 31.9, rot: 0, name: "Qassob Tohir aka", shop: ["gosht"], trade: "qassob" },
  { x: 50.6, z: 31.9, rot: 0, name: "Qassob Rahim aka", shop: ["gosht"], trade: "qassob" },
  { x: 9, z: 31.9, rot: 0, name: "Ko‘katchi Barno opa", female: true, shop: ["pomidor", "sabzi", "piyoz", "karam"], trade: "sabzavot" },
  { x: 14.2, z: 40.4, rot: 0, name: "Mevachi Akmal aka", shop: ["qovun", "asal"], trade: "meva" },
  { x: 29.8, z: 40.4, rot: 0, name: "Sutchi Gulsum xola", female: true, shop: ["sut", "tuxum"], trade: "sut" },
  { x: 45.4, z: 51.1, rot: Math.PI, name: "Attor Umar aka", shop: ["un", "asal"], trade: "choy" },
  { x: 14, z: 157, rot: Math.PI, name: "Chorvador Normat aka", shop: ["sigir", "echki"], trade: "chorva" },
  { x: 25, z: 157, rot: Math.PI, name: "Chorvador Salim ota", shop: ["qoy"], trade: "chorva" },
  { x: 37, z: 157, rot: Math.PI, name: "Parrandachi Zokir aka", shop: ["tovuq"], trade: "chorva" },
];

export class Villagers {
  constructor(scene, models, grid, soris) {
    this.scene = scene;
    this.grid = grid;
    this.list = [];
    let seed = 5;
    const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const shades = [0x808080, 0x969696, 0x6a6a6a, 0xa8a8a8, 0x585858];

    const hats = (this.hats = {});
    for (const name of ["telpak", "salla"]) models[name].traverse((n) => { if (n.isMesh) hats[name] = n; });

    const make = (kind, x, z, extra = {}) => {
      const female = extra.female ?? rnd() < 0.3;
      const model = clone(models[female ? "ayol" : "qishloqi"]);
      const body = new Hero(model, shades[Math.floor(rnd(0, shades.length))], true);
      let headwear = null;
      if (!female && !extra.child && rnd() < 0.45) headwear = rnd() < 0.5 ? hats.telpak : hats.salla;
      if (headwear) body.wear(headwear);
      body.root.scale.setScalar(extra.child ? CHILD : rnd(0.92, 1.04));
      body.root.position.set(x, height(x, z), z);
      body.root.rotation.y = extra.rot ?? rnd(0, 6.28);
      scene.add(body.root);
      const names = extra.child ? (female ? GIRLS : BOYS) : female ? WOMEN : MEN;
      const person = { body, kind, female, headwear, name: names[Math.floor(rnd(0, names.length))], t: rnd(0, 9), talk: 0, line: Math.floor(rnd(0, LINES.length)), ...extra };
      body.animate(0, 0);
      this.list.push(person);
      return person;
    };

    for (const v of VENDORS) make("vendor", v.x, v.z, { ...v, female: !!v.female });
    // choyxonada sorida otirganlar
    for (const [x, z, side] of [[-30, 32, 0], [-30, 32, 1], [-30, 39, 0], [-18, 45, 1], [-44, 45, 0], [-52, 40, 1]]) {
      const sori = soris.find((s) => s.x === x && s.z === z);
      if (!sori) continue;
      const spot = soriSeats(sori)[side];
      make("sit", spot.x, spot.z, { rot: spot.rot, seat: spot.y, female: false });
    }
    // egatda ishlayotgan dehqonlar
    for (const [x, z, rot] of [[47, -5, 1.6], [-44, 179, 0], [218, 30, -1.6], [-100, -128, 0], [70, 182, 3.14], [-210, 250, 1.6]])
      make("work", x, z, { rot, female: false });

    // kocha boylab yuradiganlar
    const nodes = [];
    for (const x of STREETS_X) for (const z of STREETS_Z) nodes.push({ x, z, links: [] });
    for (const a of nodes)
      for (const b of nodes) {
        const alongX = a.z === b.z && Math.abs(a.x - b.x) === 64;
        const zi = STREETS_Z.indexOf(a.z), zj = STREETS_Z.indexOf(b.z);
        const alongZ = a.x === b.x && Math.abs(zi - zj) === 1;
        // oz hovlingiz orqali kocha yoq
        if (alongZ && a.x === 0 && Math.min(a.z, b.z) === -38) continue;
        if (alongX || alongZ) a.links.push(b);
      }
    const busy = nodes.filter((n) => Math.abs(n.x) <= 128);
    for (let i = 0; i < 40; i++) {
      const from = busy[Math.floor(rnd(0, busy.length))];
      const to = from.links[Math.floor(rnd(0, from.links.length))];
      const k = rnd();
      make("walk", from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k, { from, to, speed: rnd(0.9, 1.5) });
    }
    // ota-onasi yonida yurgan bolalar
    for (const parent of this.list.filter((p) => p.kind === "walk").filter((_, i) => i % 3 === 0)) {
      const at = parent.body.root.position;
      make("walk", at.x + 0.8, at.z + 0.4, { child: true, female: rnd() < 0.5, follow: parent, from: parent.from, to: parent.to, speed: parent.speed });
    }
    // oxirida qo'shiladi: oldingi odamlarning tartibi (va ular bilan do'stligingiz) o'zgarmaydi
    for (const v of STALLS) make("vendor", v.x, v.z, { ...v, female: !!v.female });
    for (let i = 0; i < 22; i++) make("shop", 9 + rnd() * 44, rnd() < 0.5 ? 37.2 : 45.7, { speed: rnd(0.8, 1.3), female: rnd() < 0.45 });

    // gavjum qishloq: yana yo'lovchilar (ayrimlari bolasi bilan), xaridorlar va dehqonlar
    const centre = nodes.filter((n) => Math.abs(n.x) <= 64 && n.z >= -38 && n.z <= 86);
    for (let i = 0; i < 44; i++) {
      const pool = i % 3 ? centre : busy;
      const from = pool[Math.floor(rnd(0, pool.length))];
      const to = from.links[Math.floor(rnd(0, from.links.length))];
      const k = rnd();
      const parent = make("walk", from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k, { from, to, speed: rnd(0.8, 1.5) });
      if (i % 4 === 0) {
        const at = parent.body.root.position;
        make("walk", at.x + 0.8, at.z + 0.4, { child: true, female: rnd() < 0.5, follow: parent, from, to, speed: parent.speed });
      }
    }
    for (let i = 0; i < 16; i++) make("shop", 9 + rnd() * 44, rnd() < 0.5 ? 37.2 : 45.7, { speed: rnd(0.8, 1.3), female: rnd() < 0.5 });
    for (const [x, z, rot] of [[45, -11, 1.2], [-47, 172, 0.6], [215, 33, -1.2], [-96, -124, 0.4], [73, 179, 2.8], [-213, 246, 2.2], [44, -2, 2]]) make("work", x, z, { rot, female: rnd() < 0.3 });
    // tog' bag'rida pichan o'radiganlar (orim.js boshqaradi); oxirida qo'shiladi
    const haymen = ["Hamro aka", "Qodir", "Nurmat aka", "Sherzod", "Olim", "Baxtiyor aka", "Ravshan", "Tursun ota", "Ulug‘bek", "Davron"];
    haymen.forEach((name, i) => make("mow", -66 + (i % 3) * 1.6, 148 - i * 1.2, { female: false, name, gone: true }));
    // ishsiz, ozg'in kambag'allar: bozor va choyxona atrofida yurib, qarz so'rashadi
    const poorest = ["Mamat", "Qo‘ldosh aka", "Sattor", "Bo‘ri buva", "Hoshim", "Omon"];
    poorest.forEach((name, i) => {
      const from = nodes.find((n) => n.x === (i % 2 ? 0 : -64) && n.z === (i % 3 ? 24 : 86));
      const k = (i + 1) / 7, to = from.links[i % from.links.length];
      const one = make("walk", from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k, { female: false, name, from, to, speed: 0.7, poor: true });
      one.body.root.scale.set(0.8, 0.94, 0.8);
    });
    // temirchi va otchi (oxirida: oldingi odamlar o'zgarmaydi)
    for (const v of [TEMIRCHI, OTCHI]) make("vendor", v.x, v.z, { ...v, female: false });
  }

  nearest(pos, reach) {
    let best = null, d = reach;
    for (const p of this.list) {
      const k = Math.hypot(pos.x - p.body.root.position.x, pos.z - p.body.root.position.z);
      if (k < d) { d = k; best = p; }
    }
    return best;
  }

  /** Suhbat: odam sizga qaraydi. */
  speak(person, pos) {
    const root = person.body.root;
    person.talk = 4;
    if (person.kind !== "sit") root.rotation.y = Math.atan2(pos.x - root.position.x, pos.z - root.position.z);
    person.line = (person.line + 1) % LINES.length;
    return `${person.name}: ${LINES[person.line]}`;
  }

  /** Kechqurun uyiga yurib ketadi, ertalab qaytib chiqadi. true: hozir yo'lda (uy harakati). */
  nightly(p, index, hour, dist, dt) {
    const pos = p.body.root.position;
    // sotuvchilar ertaroq turadi: bozor ertalab ochiq bo'lsin
    const rise = p.kind === "vendor" ? 5.6 : 6 + (index % 11) * 0.12;
    const night = hour >= 20 + (index % 13) * 0.1 || hour < rise || this.shelter(p, index); // yomg'irda ham uyiga
    if (night && !p.away) {
      // eng yaqin darvoza: shu hovliga kirib ketadi
      let gate = null, d = Infinity;
      for (const g of this.gates) {
        const k = Math.hypot(g.x - pos.x, g.z - pos.z);
        if (k < d) { d = k; gate = g; }
      }
      if (!gate) return false;
      p.day = { x: pos.x, z: pos.z, rot: p.body.root.rotation.y };
      p.house = gate.inner;
      p.errand = null;
      p.away = "ketyapti";
      p.path = null;
    } else if (night && p.away === "qaytyapti") { p.away = "ketyapti"; p.path = null; }
    else if (!night && p.away === "ketyapti") { p.away = "qaytyapti"; p.path = null; }
    else if (!night && p.away === "uyda") { p.away = "qaytyapti"; p.path = null; p.gone = false; }
    if (!p.away) return false;
    if (p.away === "uyda") return true;

    const goal = p.away === "ketyapti" ? p.house : p.day;
    let done = dist > 45 || this.jumped; // uzoqdagilar yoki vaqt sakraganda (uyqu) yurishsiz
    if (done) pos.set(goal.x, height(goal.x, goal.z), goal.z);
    else if (!p.path) {
      // bir kadrda bittadan yo'l hisoblanadi
      if (this.budget > 0 && this.nav) {
        this.budget--;
        p.path = this.nav.path(pos, goal);
        if (!p.path) { p.path = []; pos.set(goal.x, height(goal.x, goal.z), goal.z); } // yo'l yo'q: devordan yurib o'tmaydi
      }
    } else if (!p.talk) {
      const next = p.path[0];
      if (!next) done = true;
      else {
        const dx = next.x - pos.x, dz = next.z - pos.z, d = Math.hypot(dx, dz);
        if (d < 0.2) p.path.shift();
        else {
          p.stride = 1.7 * this.hurry;
          const step = Math.min(d, p.stride * dt), root = p.body.root, want = Math.atan2(dx, dz);
          if (this.step(p, pos, dx / d, dz / d, step, 0.2, dt, dist < 90)) p.path = null; // devorga taqaldi: yo'lni qayta izlaydi
          root.rotation.y += Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y)) * Math.min(1, dt * 8);
        }
      }
    }
    if (done) {
      p.path = null;
      if (p.away === "ketyapti") { p.away = "uyda"; p.gone = true; }
      else { p.away = null; p.gone = false; p.body.root.rotation.y = p.day.rot; }
    }
    return true;
  }

  /** Bir qadam tashlaydi. true: devor qadamni yeb qo'yyapti (tiqilib yoki sirg'alib yuribdi). */
  step(p, pos, ux, uz, step, radius, dt, solid) {
    const wasX = pos.x, wasZ = pos.z;
    pos.x += ux * step;
    pos.z += uz * step;
    if (!solid) return false;
    this.grid.collide(pos, radius);
    const went = (pos.x - wasX) * ux + (pos.z - wasZ) * uz;
    p.jam = went < step * 0.4 ? (p.jam ?? 0) + dt : 0;
    if (p.jam < 0.35) return false;
    p.jam = 0;
    return true;
  }

  /** O'tib bo'lmaydigan tomondan qaytadi: biroz to'xtab, orqaga yuradi. */
  turnBack(p) {
    [p.from, p.to] = [p.to, p.from];
    p.wait = 1.5;
    p.check = 0;
  }

  /** Ob-havo yoki fasl tufayli ko'chada turmaydimi. */
  shelter(p, index) {
    const air = this.air;
    if (p.kind === "vendor") return false; // rasta soyaboni ostida qoladi
    if (p.kind === "work") return air.rain > 0.12 || air.snow > 0.2 || air.season === 3; // qishda dala ishi yo'q
    if (p.kind === "sit") return air.rain > 0.12 || air.snow > 0.2 || air.temp < 7;
    if (air.rain > 0.2 || air.snow > 0.75) return index % 4 !== 0;
    return air.temp < -3 && index % 3 === 0;
  }

  /** Sovuqda issiq kiyinadi: to'q qalin kiyim, erkaklar telpakda. */
  dress(p, warm) {
    p.warm = warm;
    p.body.model.traverse((n) => {
      const cloth = n.isSkinnedMesh && n.material.own?.uCloth.value;
      if (!cloth?.w) return;
      p.summer ??= cloth.clone();
      cloth.copy(p.summer);
      if (warm) cloth.set(p.summer.x * 0.5 + 0.012, p.summer.y * 0.45 + 0.008, p.summer.z * 0.45 + 0.01, 1);
    });
    if (!p.female && !p.child && this.hats.telpak) p.body.wear(warm ? this.hats.telpak : p.headwear);
  }

  /** Dehqonning qo'lidagi ketmon. */
  hoe(p, pitch) {
    if (!p.hoe) {
      p.hoe = this.tool?.("ketmon");
      if (!p.hoe) return;
    }
    if (!p.hoe.parent) this.scene.add(p.hoe);
    p.hoe.visible = true;
    p.body.hand(p.hoe.position);
    p.hoe.rotation.set(pitch, p.body.root.rotation.y, 0);
  }

  update(dt, focus, hour = 12) {
    this.air = this.env?.() ?? { temp: 20, rain: 0, snow: 0, season: 0 };
    this.hurry = this.air.rain > 0.2 ? 1.8 : 1; // yomg'irda qadam tezlashadi
    // issiq-sovuq chegarasi ikki xil: kiyim tez-tez almashib turmasin
    if (this.air.temp < 9) this.cold = true;
    else if (this.air.temp > 13) this.cold = false;
    let changes = 4;
    this.nearest = 9;
    this.budget = 1;
    this.jumped = this.hour !== undefined && Math.abs(hour - this.hour) > 0.4;
    this.hour = hour;
    for (let index = 0; index < this.list.length; index++) {
      const p = this.list[index];
      const { body } = p, pos = body.root.position;
      p.t += dt;
      p.talk = Math.max(0, p.talk - dt);
      if (p.hoe) p.hoe.visible = false;
      if (changes > 0 && !!p.warm !== !!this.cold) {
        changes--;
        this.dress(p, !!this.cold);
      }
      const dist = Math.hypot(pos.x - focus.x, pos.z - focus.z);
      if (p.kind === "mow") { this.mowing?.(p, dt, dist); continue; }
      let speed = 0;
      p.stride = 0;
      // bola ota-onasi bilan birga uyga kiradi va birga chiqadi
      const homing = !p.follow && !p.busy && this.nightly(p, index, hour, dist, dt);
      if (p.follow) p.gone = !!p.follow.gone;
      if (homing) speed = p.stride;
      else if (p.follow && !p.talk && !p.busy) {
        // bola ota-onasining yonidan yuradi, orqada qolsa yugurib yetib oladi
        const root = p.follow.body.root, side = root.rotation.y + 1.9;
        while (p.route?.length && Math.hypot(p.route[0].x - pos.x, p.route[0].z - pos.z) < 0.3) p.route.shift();
        if (p.route && !p.route.length) p.route = null;
        const tx = p.route?.[0].x ?? root.position.x + Math.sin(side) * 0.75, tz = p.route?.[0].z ?? root.position.z + Math.cos(side) * 0.75;
        const ex = tx - pos.x, ez = tz - pos.z, left = Math.hypot(ex, ez);
        p.wait = Math.max(0, (p.wait ?? 0) - dt);
        if (left > 0.25 && !p.wait) {
          speed = Math.min(3, left * 2);
          const want = Math.atan2(ex, ez);
          body.root.rotation.y += Math.atan2(Math.sin(want - body.root.rotation.y), Math.cos(want - body.root.rotation.y)) * Math.min(1, dt * 6);
          if (this.step(p, pos, ex / left, ez / left, speed * dt, 0.2, dt, dist < 90)) {
            // ota-onasi devor ortida qoldi: darvozadan aylanib boradi
            p.route = this.nav?.path(pos, root.position, true) ?? null;
            if (!p.route?.length) { p.route = null; p.wait = 2; }
          }
        }
      } else if (p.kind === "walk" && !p.follow && !p.talk && !p.busy && p.hi > 0) {
        // tanishi bilan salomlashib turibdi
        p.hi -= dt;
        body.root.rotation.y = Math.atan2(p.mate.x - pos.x, p.mate.z - pos.z);
      } else if (p.kind === "walk" && !p.follow && !p.talk && !p.busy && dist > 1 && this.purpose(p, dist)) {
        speed = this.errand(p, dt, dist);
      } else if (p.kind === "walk" && !p.follow && !p.talk && !p.busy && dist > 1) {
        // yolning ong tomonidan yuradi
        const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, len = Math.hypot(dx, dz);
        const gx = p.to.x - (dz / len) * 1.1, gz = p.to.z + (dx / len) * 1.1;
        const left = Math.hypot(gx - pos.x, gz - pos.z);
        p.wait = Math.max(0, (p.wait ?? 0) - dt);
        if ((p.check = (p.check ?? Math.random()) - dt) <= 0 && this.nav && dist < 90 && this.budget > 0) {
          p.check = 1;
          if (!p.route && !this.nav.clear(pos.x, pos.z, gx, gz)) {
            this.budget--;
            p.route = this.nav.path(pos, { x: gx, z: gz });
            // hovli ichida qamalib qolgani ko'rinmayotganda ko'chaga qaytariladi
            if (!p.route) {
              if (dist > 30) pos.set(p.from.x, height(p.from.x, p.from.z), p.from.z);
              else this.turnBack(p);
            }
          }
        }
        while (p.route?.length && Math.hypot(p.route[0].x - pos.x, p.route[0].z - pos.z) < 0.3) p.route.shift();
        if (p.route && !p.route.length) p.route = null;
        const ex = (p.route?.[0].x ?? gx) - pos.x, ez = (p.route?.[0].z ?? gz) - pos.z, ahead = Math.hypot(ex, ez) || 1;
        if (left < 1.2) {
          const choices = p.to.links.filter((n) => n !== p.from);
          const next = choices.length ? choices[Math.floor(Math.random() * choices.length)] : p.from;
          p.from = p.to;
          p.to = next;
          p.route = null;
          p.check = 0; // yangi tomonda devor bor-yo'qligi darhol tekshiriladi
        } else if (!p.wait) {
          speed = p.speed * this.hurry;
          const want = Math.atan2(ex, ez);
          body.root.rotation.y += Math.atan2(Math.sin(want - body.root.rotation.y), Math.cos(want - body.root.rotation.y)) * Math.min(1, dt * 5);
          if (this.step(p, pos, ex / ahead, ez / ahead, speed * dt, 0.25, dt, dist < 90)) {
            if (p.route) { p.route = null; this.turnBack(p); }
            else p.check = 0;
          }
        }
      }
      if (p.talk > 0 || p.hi > 0) body.chatting = 0.25; // gaplashayotganda qo'l va bosh harakati
      // yoningizdan o'tganda chetlab o'tadi: gavda va qo'llar ichma-ich kirmaydi
      if (dist < 1.5 && !p.gone && !p.busy && p.kind !== "sit" && p.kind !== "vendor") {
        const ax = pos.x - focus.x, az = pos.z - focus.z, k = Math.hypot(ax, az) || 1;
        if (speed > 0.1) {
          // yo'lining chap yoki o'ng tomoniga buriladi
          const yaw = body.root.rotation.y, side = Math.cos(yaw) * ax - Math.sin(yaw) * az >= 0 ? 1 : -1;
          pos.x += Math.cos(yaw) * side * (1.5 - dist) * dt * 1.6;
          pos.z -= Math.sin(yaw) * side * (1.5 - dist) * dt * 1.6;
        }
        if (dist < 0.75) {
          pos.x += (ax / k) * (0.75 - dist) * Math.min(1, dt * 8);
          pos.z += (az / k) * (0.75 - dist) * Math.min(1, dt * 8);
        }
      }
      body.tuck = THREE.MathUtils.clamp((1.3 - dist) / 0.5, 0, 1);
      if (body.root.visible && !p.gone) this.nearest = Math.min(this.nearest, dist);
      body.root.visible = dist < quality.sight && !p.gone;
      if (p.kind === "vendor" && !homing) {
        // sotuvchi vaqti-vaqti bilan orqasiga o'giriladi yoki chalg'itiladi
        p.distract = Math.max(0, (p.distract ?? 0) - dt);
        p.looking = !p.distract && (p.t % 15) < 10;
        if (!p.busy && !p.talk) {
          const want = p.looking ? p.rot : p.rot + Math.PI * 0.85;
          body.root.rotation.y += Math.atan2(Math.sin(want - body.root.rotation.y), Math.cos(want - body.root.rotation.y)) * Math.min(1, dt * 5);
        }
      }
      if (!body.root.visible || p.busy) continue; // busy: harakatni social.js boshqaradi
      pos.y = height(pos.x, pos.z) + (homing ? 0 : (p.seat ?? 0));
      if (homing) body.animate(dt, speed);
      else if (p.kind === "sit") body.sit(dt, true, undefined, !p.talk);
      else if (p.kind === "work" && !p.talk) {
        const t = (p.t % 1.7) / 1.7;
        body.work("ketmon", t);
        this.hoe(p, swing("ketmon", t));
      }
      else if (p.errand?.wait > 0 && p.errand.pose === "squat") body.squat((p.t % 1.6) / 1.6, 0.8);
      else body.animate(dt, p.child ? speed / CHILD : speed);
      if (p.kind === "work" && p.talk && !homing) this.hoe(p, -0.3); // gaplashayotganda ketmon qo'lida turadi
    }
    this.greetings(dt, focus, hour);
  }

  /** Yaqindagi yo'lovchida aniq ish bormi (yo'q bo'lsa beradi). Uzoqdagilar oddiy sayr qiladi. */
  purpose(p, dist) {
    if (p.errand) {
      if (dist < 70) return true;
      p.errand = null;
    }
    if (dist >= 60 || !this.places || !this.nav || p.idle > this.clock) return false;
    const pos = p.body.root.position;
    const near = this.places.filter((s) => { const d = Math.hypot(s.x - pos.x, s.z - pos.z); return d > 8 && d < 55; });
    if (!near.length) return false;
    const spot = near[Math.floor(Math.random() * near.length)];
    p.errand = { ...spot, x: spot.x + (Math.random() - 0.5) * 1.2, z: spot.z + (Math.random() - 0.5) * 0.6 };
    p.doing = `${spot.doing} ketyapsan`;
    return true;
  }

  /** Ish joyiga yuradi, yetgach bir oz shu ish bilan band bo'ladi. Tezlikni qaytaradi. */
  errand(p, dt, dist) {
    const e = p.errand, root = p.body.root, pos = root.position;
    const turn = (x, z, k) => {
      const want = Math.atan2(x - pos.x, z - pos.z);
      root.rotation.y += Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y)) * Math.min(1, dt * k);
    };
    if (e.wait !== undefined) {
      if (e.look) turn(e.look.x, e.look.z, 6);
      if ((e.wait -= dt) <= 0) p.errand = null;
      return 0;
    }
    if (!e.path) {
      // bir kadrda bittadan yo'l hisoblanadi
      if (this.budget > 0) {
        this.budget--;
        e.path = this.nav.path(pos, e);
        if (!e.path) { p.errand = null; p.idle = this.clock + 8; }
      }
      return 0;
    }
    const next = e.path[0];
    if (!next) {
      e.wait = 6 + Math.random() * 8;
      p.doing = e.doing;
      return 0;
    }
    const d = Math.hypot(next.x - pos.x, next.z - pos.z);
    if (d < 0.2) e.path.shift();
    else {
      const step = Math.min(d, p.speed * this.hurry * dt);
      turn(next.x, next.z, 8);
      if (this.step(p, pos, (next.x - pos.x) / d, (next.z - pos.z) / d, step, 0.2, dt, dist < 90)) { p.errand = null; p.idle = this.clock + 8; return 0; }
    }
    return p.speed * this.hurry;
  }

  /** Duch kelganlar salomlashadi; sizga ham obro'yingizga qarab gap qotishadi. */
  greetings(dt, focus, hour) {
    if (this.alarmed?.()) return; // vahimada salom-alik yo'q
    this.clock = (this.clock ?? 0) + dt;
    this.answers ??= [];
    for (const a of this.answers.splice(0).filter((a) => { if (a.at > this.clock) return true; this.say?.(a.body, a.text); return false; })) this.answers.push(a);
    if ((this.next ?? 0) > this.clock) return;
    this.next = this.clock + 0.6;
    const around = this.list.filter((p) => p.kind === "walk" && !p.follow && !p.busy && !p.talk && !p.away && p.body.root.visible
      && Math.hypot(p.body.root.position.x - focus.x, p.body.root.position.z - focus.z) < 22);
    const hello = hour < 11 ? "Assalomu alaykum, yaxshi yotib turdingizmi?" : hour < 17 ? "Assalomu alaykum, ishlar qalay?" : "Kechqurun xayrli bo‘lsin!";
    for (const a of around) {
      if ((a.met ?? 0) > this.clock) continue;
      const b = around.find((o) => o !== a && !((o.met ?? 0) > this.clock) && a.body.root.position.distanceTo(o.body.root.position) < 2);
      if (!b) continue;
      a.hi = b.hi = 4;
      a.mate = b.body.root.position;
      b.mate = a.body.root.position;
      a.met = b.met = this.clock + 45;
      this.say?.(a.body, hello);
      this.answers.push({ at: this.clock + 1.8, body: b.body, text: "Vaalaykum assalom, shukur!" });
      return;
    }
    if ((this.spoke ?? 0) > this.clock) return;
    const close = around.find((p) => !((p.seen ?? 0) > this.clock) && Math.hypot(p.body.root.position.x - focus.x, p.body.root.position.z - focus.z) < 2.4);
    if (!close) return;
    const honor = this.honor?.() ?? 0;
    const lines = this.poor?.() ? ["Voy, ozib ketibsiz-ku, ishlang, uka.", "Bechora yigit, rangi bir holatda…", "Ishlagan tishlaydi, uka."]
      : honor >= 3 ? ["Assalomu alaykum, barakalla, yaxshi yigit!", "Sizni duo qilib yuribmiz."]
      : honor <= -2 ? ["Huv, o‘sha yigit kelyapti…", "Hamyoningizga ehtiyot bo‘linglar."]
        : ["Assalomu alaykum, uka!", "Otangizni yaxshi bilardik.", "Hosil qalay bo‘lyapti?", "G‘ani boyga qarzni unutmang-a."];
    this.say?.(close.body, lines[Math.floor(Math.random() * lines.length)]);
    close.seen = this.clock + 90;
    this.spoke = this.clock + 14;
  }
}

export { VENDORS };
