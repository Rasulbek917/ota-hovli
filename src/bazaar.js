// Gavjum bozor, qassoblar, chorva bozori, cho'ponlar, o'zingizning molingiz va so'yishxona.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { rig } from "./legs.js";
import { Hero, swing } from "./actors.js";
import { clay } from "./world.js";
import { paint } from "./material.js";
import { height, HOME } from "./layout.js";
import { add, bump, ITEMS, price, take } from "./life.js";
import { seasonOf } from "./fasl.js";
import * as talk from "./talk.js";
import { holidayOn } from "./events.js";

export const MARKET = { x0: 6, x1: 44, z0: 153, z1: 173 };
export const SHED = { x: 52, z: 17.6, door: { x: 52, z: 20.6 } };
const KINDS = ["sigir", "qoy", "echki", "tovuq"];
const AISLES = [37.2, 45.7]; // rastalar orasidagi yo'laklar

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;
const turnTo = (root, x, z, dt, rate = 7) => {
  const want = Math.atan2(x - root.position.x, z - root.position.z);
  root.rotation.y += Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y)) * Math.min(1, dt * rate);
};

// ---------------------------------------------------------------- chorva bozori hayvonlari
/** Echki modeli yo'q: qo'y modelidan ingichkaroq tanaga shox va soqol qo'shib yasaladi (fayl o'zgarmaydi). */
export function makeGoat(models) {
  const body = models.qoy.clone(true);
  const box = new THREE.Box3().setFromObject(body);
  body.scale.set(0.95, 0.96, 0.72);
  const goat = new THREE.Group();
  goat.add(body);
  const head = box.max.x * 0.95, top = box.max.y * 0.96;
  const cone = (r, h, x, y, z, tilt, flip = 0) => {
    // shox suyak rang, soqol to'q jigar
    const mesh = new THREE.Mesh(paint(new THREE.ConeGeometry(r, h, 6), null, flip ? 0x4a3526 : 0xb0a080, 0.6));
    mesh.position.set(x, y, z);
    mesh.rotation.set(flip, 0, tilt);
    goat.add(mesh);
  };
  for (const side of [-1, 1]) cone(0.035, 0.24, head - 0.16, top + 0.08, side * 0.07, 0.75);
  cone(0.045, 0.18, head - 0.04, top * 0.62, 0, 0, Math.PI);
  return goat;
}

export function marketAnimals() {
  const list = [];
  const put = (name, x, z, range) => list.push({ name, x, z, range, tied: true });
  for (const [x, z] of [[10, 164], [13.5, 167], [16, 163]]) put("sigir", x, z, 0.8);
  for (const [x, z] of [[21, 163], [23.5, 166], [26, 163.5], [28, 167], [24, 162]]) put("qoy", x, z, 1);
  for (const [x, z] of [[22, 168], [27, 165], [29, 162.5]]) put("echki", x, z, 1);
  for (const [x, z] of [[34, 163], [36, 165], [38, 162], [35, 167], [40, 166]]) put("tovuq", x, z, 1.4);
  put("xoroz", 39, 163, 1.4);
  return list;
}

// ---------------------------------------------------------------- suhbat namunalari
const HAGGLE = {
  umumiy: [
    ["Assalomu alaykum! Qancha turadi bu?", "Va alaykum assalom! Arzonga beraman, oling.", "Voy, qimmat-ku! Sal tushing.", "Mayli, siz uchun ozgina tushdim.", "Rahmat, barakasini bersin!"],
    ["Yangimi o‘zi?", "Bugungina keldi, ko‘rib oling!", "Unda ikkitasini bering.", "Savdo bersin, yana keling!"],
    ["Kechagidan qimmatlabdimi?", "Narx bozorniki, uka, mening qo‘limda emas.", "Keyingi safar arzon bering-a.", "Xo‘p, xo‘p, kelavering."],
  ],
  qassob: [
    ["Aka, bir kilo go‘sht bering.", "Qo‘ydanmi, molganmi?", "Qo‘ydan, yog‘i kamroq bo‘lsin.", "Mana, tarozida bir kilo yuz gramm!", "Barakasini bersin."],
    ["Sho‘rvaga suyakli bormi?", "Bor! Hozir chopib beraman.", "Mayda chopmang, katta-katta bo‘lsin.", "Aytganingizdek bo‘ladi."],
    ["Go‘sht bugungimi?", "Ertalab so‘yilgan, yap-yangi!", "To‘yga o‘n kilo kerak edi.", "Ertaga sahar kelib oling."],
  ],
  non: [
    ["Xola, issiq non bormi?", "Tandirdan hozir uzildi!", "To‘rtta bering.", "Oling, mehmonlaringiz to‘q bo‘lsin."],
    ["Patir qilasizlarmi?", "Payshanbada patir yopaman.", "Unda ikkita olib qo‘ying.", "Xo‘p, ismingizni yozib qo‘ydim."],
  ],
  chorva: [
    ["Aka, shu qo‘y qancha?", "Uch yuz ellik ming. Dumbasini ushlab ko‘ring!", "Uch yuzga bering.", "Bo‘lmaydi, uch yuz qirq — oxirgisi.", "Mayli, qo‘l tashlang!"],
    ["Sigiringiz sut beradimi?", "Kuniga o‘n besh litr!", "Tishini ko‘rsating-chi.", "Mana, yosh, sog‘lom.", "O‘ylab ko‘ray, yana kelaman."],
    ["Echki qancha?", "Ikki yuz ellik. Suti shifo!", "Bolasi bilan bormi?", "Bahorda bo‘ladi, hozircha o‘zi."],
  ],
};
const CALLS = {
  qassob: ["Go‘sht, yangi go‘sht! Bugun so‘yilgan!", "Qo‘y go‘shti, mol go‘shti, keling!", "Sho‘rvalik suyak, qiymalik lahm!"],
  non: ["Issiqqina non! Patir bor!", "Tandirdan uzilgan non, keling!"],
  chorva: ["Semiz qo‘y, sog‘in sigir! Keling, ko‘ring!", "Echki oling, suti shifo!", "Tuxum tug‘adigan tovuqlar bor!"],
  sabzavot: ["Ko‘kat! Yangi ko‘kat, rayhon!", "Pomidor, bodring, bog‘dan uzilgan!"],
  meva: ["Qovun asaldek, tatib ko‘ring!", "Olma, o‘rik, anor, keling!"],
  sut: ["Sut, qatiq, qaymoq!", "Ertalabki sut, yog‘liq qaymoq!"],
  choy: ["Ko‘k choy, qora choy, ziravorlar!", "Zira, murch, zarchava!"],
  temirchi: ["Qulf yasayman, o‘g‘ri ocholmaydi!", "Taqa, o‘roq, qulf! Ustaxonaga keling!"],
  otchi: ["Uchqur otlar bor, keling!", "Tishini ko‘ring, keyin savdolashamiz!"],
  umumiy: ["Keling, keling! Arzon beraman!", "Qaytib ketmang, ko‘rib o‘ting!", "Savdo bor, baraka bor!"],
};
const ASK = ["Uka, qassob qayerda, ko‘rmadingizmi?", "Uka, soat necha bo‘ldi?", "Chorva bozori shu tomondami?", "Bugun go‘sht necha pul ekan, eshitdingizmi?"];
const tradeOf = (p) => p.trade ?? (p.shop?.includes("non") ? "non" : "umumiy");

export class Bazaar {
  /** hooks: toast(matn, s), yaw() - kamera yo'nalishi, changed() */
  constructor({ scene, models, people, social, work, physics, life, herd, bubbles, sounds, hooks }) {
    Object.assign(this, { scene, models, people, social, work, physics, life, herd, bubbles, sounds, hooks });
    this.vendors = people.list.filter((p) => p.kind === "vendor");
    this.shoppers = people.list.filter((p) => p.kind === "shop");
    this.calls = new Map(this.vendors.map((v) => [v, 2 + Math.random() * 14]));
    this.owned = [];
    this.job = null; // so'yishxonadagi ish
    this.said = 6;
    this.lastDay = life.day;
    life.animals ??= [];
    this.materials = Object.fromEntries(KINDS.map((name) => [name, clay()]));
    this.buildMarket();
    this.buildButchers();
    this.buildShed();
    this.flocks = [
      this.flock("Cho‘pon Rahim ota", [[-22, 150.6], [0, 150.6], [0, 345], [6, 450]], { qoy: 9, echki: 3 }),
      this.flock("Cho‘pon Ismoil", [[58, 150.6], [64, 150.6], [64, 345], [84, 445]], { sigir: 6 }),
    ];
    for (const a of life.animals) this.spawn(a);
  }

  // ---------------------------------------------------------------- qurilmalar
  mesh(geometry, material, x, y, z, parent = this.scene) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  wall(name, x, z, rot, length, size) {
    const model = this.models[name].clone(true);
    const material = clay();
    model.traverse((n) => { if (n.isMesh) { n.material = material; n.castShadow = n.receiveShadow = true; } });
    model.position.set(x, 0, z);
    model.rotation.y = rot;
    model.scale.x = length / size[0];
    this.scene.add(model);
    this.physics.solid(length / 2, size[1] / 2, size[2], x, size[1] / 2, z, rot);
  }

  /** Uch bo'limli qo'ra: mollar, qo'y-echki, tovuqlar. */
  buildMarket() {
    const side = (x0, z0, x1, z1) => {
      const length = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(length / 3.1)), rot = Math.atan2(-(z1 - z0), x1 - x0);
      for (let i = 0; i < n; i++) this.wall("panjara", x0 + ((x1 - x0) * (i + 0.5)) / n, z0 + ((z1 - z0) * (i + 0.5)) / n, rot, length / n, [3.12, 1.15, 0.08]);
    };
    for (const [a, b] of [[8, 18.5], [20, 30], [32, 42]]) {
      side(a, 170, b, 170);
      side(a, 160.5, a, 170);
      side(b, 160.5, b, 170);
      side(a, 160.5, a + 3.2, 160.5);
      side(b - 3.2, 160.5, b, 160.5);
    }
  }

  /** Qassob do'koni: osilgan go'sht, to'nka va pichoq. */
  buildButchers() {
    const wood = clay(0x84603e), meat = clay(0x9a3430, { roughness: 0.5 }), steel = clay(0xb8bec6, { roughness: 0.3, metalness: 0.4 });
    this.butchers = this.vendors.filter((v) => v.trade === "qassob");
    for (const v of this.butchers) {
      const bar = v.z + 1.7;
      for (const dx of [-1.25, 1.25]) this.mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 8), wood, v.x + dx, 1.15, bar);
      this.mesh(new THREE.BoxGeometry(2.6, 0.08, 0.08), wood, v.x, 2.28, bar);
      for (const [dx, size] of [[-0.75, 1], [-0.15, 1.25], [0.55, 0.9]]) {
        this.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6), steel, v.x + dx, 2.16, bar);
        const cut = this.mesh(new THREE.CapsuleGeometry(0.12, 0.3, 4, 10), meat, v.x + dx, 2.07 - 0.27 * size, bar);
        cut.scale.set(size, size, size * 0.7);
      }
      for (const [dx, dz] of [[-0.5, 0.1], [0.1, -0.1], [0.6, 0.15]]) {
        const cut = this.mesh(new THREE.CapsuleGeometry(0.09, 0.16, 4, 8), meat, v.x + dx, 1.19, v.z + 1.1 + dz);
        cut.rotation.z = Math.PI / 2;
      }
      this.mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.8, 12), wood, v.x + 1.05, 0.4, v.z);
      this.mesh(new THREE.BoxGeometry(0.34, 0.02, 0.08), steel, v.x + 1.05, 0.82, v.z);
      this.physics.solid(0.32, 0.4, 0.32, v.x + 1.05, 0.4, v.z);
      v.chop = 0;
    }
  }

  /** Qassob qo'lidagi satr: chopayotgandagina ko'rinadi. */
  cleave(v, t) {
    if (!v.knife) {
      v.knife = new THREE.Group();
      v.knife.rotation.order = "YXZ";
      const part = (w, h, d, y, z, material) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        mesh.position.set(0, y, z);
        mesh.castShadow = true;
        v.knife.add(mesh);
      };
      part(0.035, 0.18, 0.035, -0.03, 0, clay(0x5a3d26));
      part(0.012, 0.19, 0.11, -0.21, 0.035, clay(0xc3c9d0, { roughness: 0.3, metalness: 0.4 }));
      this.scene.add(v.knife);
    }
    v.knife.visible = true;
    v.body.hand(v.knife.position);
    v.knife.rotation.set(swing("belkurak", t), v.body.root.rotation.y, 0);
  }

  buildShed() {
    for (const [x, z, rot] of [[SHED.x, 15.5, 0], [SHED.x - 2.05, 17.6, Math.PI / 2], [SHED.x + 2.05, 17.6, Math.PI / 2]]) this.wall("loy_devor", x, z, rot, 4.1, [4, 1.75, 0.23]);
    // so'yilgan joyda qoladigan qon: sekin yoyiladi, keyin tuproqqa singib yo'qoladi
    const red = new THREE.MeshStandardMaterial({ color: 0x4a0806, roughness: 0.14, metalness: 0.15 });
    this.blood = new THREE.Group();
    for (const [dx, dz, r] of [[0, 0, 0.5], [0.34, 0.18, 0.27], [-0.3, 0.27, 0.2], [0.5, -0.22, 0.09], [-0.12, -0.45, 0.07], [0.68, 0.3, 0.06]]) {
      const spot = new THREE.Mesh(new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2), red);
      spot.position.set(dx, this.blood.children.length * 0.001, dz);
      this.blood.add(spot);
    }
    this.blood.visible = false;
    this.social.scene.add(this.blood);
    this.spilled = 0;
    this.autoIn = 6;
    const wood = clay(0x74522f);
    for (const dx of [-2, 2]) this.mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 8), wood, SHED.x + dx, 1.2, 19.7);
    this.mesh(new THREE.BoxGeometry(4.1, 0.09, 0.09), wood, SHED.x, 2.4, 19.7);
  }

  // ---------------------------------------------------------------- cho'ponlar
  flock(name, route, kinds) {
    const body = new Hero(clone(this.models.qishloqi), 0x5c5c5c, true);
    this.scene.add(body.root);
    body.animate(0, 0);
    const herder = this.social.character(`chopon:${name}`, { body, name, female: false, herder: true, indoors: false, role: "cho‘ponsan: ertalab mahallaning mol-qo‘yini tog‘ etagidagi yaylovga haydab borasan, kechqurun qaytarib kelasan" });
    this.social.extra.push(herder);
    this.physics.actor([[0, 0, 0.26]], 1.7, () => (body.root.visible ? body.root : null));
    const animals = Object.entries(kinds).flatMap(([kind, n]) => Array.from({ length: n }, () => ({ name: kind, model: this.animalModel(kind) })));
    const points = route.map(([x, z]) => ({ x, z }));
    let length = 0;
    const lengths = points.slice(1).map((p, i) => { const d = Math.hypot(p.x - points[i].x, p.z - points[i].z); length += d; return d; });
    return { herder, animals, points, lengths, length, t: Math.random() * 9 };
  }

  animalModel(kind) {
    const model = this.models[kind].clone(true);
    model.traverse((n) => { if (n.isMesh) { n.material = this.materials[kind]; n.castShadow = true; } });
    rig(model, kind);
    this.scene.add(model);
    return model;
  }

  /** Yo'l bo'ylab s metrdagi nuqta va yo'nalish. */
  along(f, s) {
    let rest = Math.max(0, Math.min(f.length, s)), i = 0;
    while (i < f.lengths.length - 1 && rest > f.lengths[i]) rest -= f.lengths[i++];
    const a = f.points[i], b = f.points[i + 1], k = rest / f.lengths[i];
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, dx: (b.x - a.x) / f.lengths[i], dz: (b.z - a.z) / f.lengths[i] };
  }

  /** 6-11: yaylovga, 11-15.5: o'tlaydi, 15.5-20.5: qaytadi, tunda qo'rada. */
  moveFlock(f, dt, hour, focus) {
    // qishda va yog'inda poda qo'rada qoladi; boshlanib qolsa yaylovdan qaytadi
    const air = this.env?.() ?? { temp: 20, rain: 0, snow: 0, season: 0, dir: 0 };
    const stay = air.season === 3 || air.rain > 0.3 || air.snow > 0.3;
    const want = stay || hour < 6 || hour >= 20.5 ? 0 : hour < 11 ? (hour - 6) / 5 : hour < 15.5 ? 1 : 1 - (hour - 15.5) / 5;
    const jumped = f.hour === undefined || Math.abs(hour - f.hour) > 0.4, pace = (dt / 150) * 1.6;
    const before = f.k ?? want;
    f.k = jumped ? want : before + Math.max(-pace, Math.min(pace, want - before));
    f.hour = hour;
    const k = f.k;
    const walking = Math.abs(k - before) > 1e-6, back = k < before, grazing = !walking && k > 0.99;
    const s = k * f.length, head = this.along(f, s), sign = back ? -1 : 1;
    const c = f.herder, root = c.body.root;
    const show = Math.hypot(head.x - focus.x, head.z - focus.z) < 130;
    for (const a of f.animals) a.model.visible = show;
    if (c.mode === "tinch") {
      root.visible = show;
      const x = grazing ? head.x - 5 : head.x, z = grazing ? head.z - 4 : head.z;
      root.position.set(x, height(x, z), z);
      if (show) {
        if (this.social.partner === c) turnTo(root, focus.x, focus.z, dt);
        else if (walking) turnTo(root, x + head.dx * sign, z + head.dz * sign, dt);
        else turnTo(root, head.x, head.z, dt);
        c.body.animate(dt, walking && this.social.partner !== c ? f.length / 150 : 0);
      }
    }
    if (!show) return;
    f.t += dt;
    f.animals.forEach((a, i) => {
      let x, z, yaw, hop = 0;
      if (walking) {
        const gap = 1.8 + Math.floor(i / 3) * 1.5, side = ((i % 3) - 1) * 1.15 + Math.sin(f.t * 0.6 + i * 2) * 0.25;
        const at = this.along(f, s - sign * gap);
        x = at.x - at.dz * side;
        z = at.z + at.dx * side;
        yaw = Math.atan2(-at.dz * sign, at.dx * sign);
        hop = Math.abs(Math.sin(f.t * 5 + i)) * 0.035;
      } else {
        const angle = i * 2.4, spread = grazing ? 3 + (i % 5) * 1.7 : 1.4 + (i % 4) * 0.9;
        const drift = grazing ? 0.9 : 0.15;
        x = head.x + Math.cos(angle) * spread + Math.sin(f.t * 0.11 + i) * drift;
        z = head.z + Math.sin(angle) * spread + Math.cos(f.t * 0.09 + i * 3) * drift;
        yaw = angle + Math.sin(f.t * 0.07 + i) * 2;
      }
      a.model.position.set(x, height(x, z) + hop, z);
      a.model.rotation.y = yaw;
    });
  }

  // ---------------------------------------------------------------- o'z molingiz
  spawn(data) {
    const model = this.animalModel(data.kind);
    model.position.set(data.x, height(data.x, data.z), data.z);
    this.owned.push({ data, model, t: Math.random() * 9 });
  }

  /** Bozordan sotib olindi: sotuvchi yonida paydo bo'ladi va arqonda ergashadi. */
  buy(kind, cost = price(kind, this.life.day, true)) {
    if (this.life.money < cost) return;
    this.life.money -= cost;
    bump(this.life, `bought_${kind}`);
    const at = this.social.player;
    const data = { kind, uid: `${kind}${Date.now()}${Math.floor(Math.random() * 1000)}`, x: at.x + 1.2, z: at.z + 0.6, follow: true };
    this.life.animals.push(data);
    this.spawn(data);
    this.hooks.toast(`${ITEMS[kind].name} sizniki! Arqonidan ushladingiz: uyga yoki so‘yishxonaga yetaklang (E — to‘xtatish).`, 7);
  }

  remove(animal) {
    this.scene.remove(animal.model);
    this.owned.splice(this.owned.indexOf(animal), 1);
    this.life.animals.splice(this.life.animals.indexOf(animal.data), 1);
  }

  sellAnimal(uid) {
    const animal = this.owned.find((a) => a.data.uid === uid);
    if (!animal) return;
    this.life.money += price(animal.data.kind, this.life.day, false);
    this.remove(animal);
  }

  moveOwned(dt, player) {
    let line = 0;
    for (const a of this.owned) {
      const { data, model } = a, p = model.position;
      a.t += dt;
      model.visible = Math.hypot(p.x - player.x, p.z - player.z) < 110 || data.follow;
      if (!data.follow || this.job?.animal === a) continue;
      line++;
      const dx = player.x - p.x, dz = player.z - p.z, d = Math.hypot(dx, dz), keep = 1 + line * 0.9;
      if (d > 30) p.set(player.x - 1.5, 0, player.z - 1.5);
      else if (d > keep) {
        const step = Math.min((d > keep + 3 ? 5.6 : 2.4) * dt, d - keep);
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
        this.work.world.grid.collide(p, data.kind === "tovuq" ? 0.2 : 0.4);
        model.rotation.y = Math.atan2(-dz, dx);
      }
      p.y = height(p.x, p.z) + (d > keep ? Math.abs(Math.sin(a.t * 6)) * 0.03 : 0);
      data.x = p.x;
      data.z = p.z;
    }
  }

  /** Har yangi kunda hovlidagi mol mahsulot beradi. */
  /** Qishda molga yem kerak: yetmasa o'sha kuni mahsulot bermaydi. */
  feed(kind) {
    if (seasonOf(this.life.day) !== 3) return true;
    if (kind !== "tovuq") return take(this.life, "pichan");
    // bir qop bug'doy uch tovuqqa yetadi
    if ((this.life.grain ?? 0) < 1) {
      if (!take(this.life, "bugdoy")) return false;
      this.life.grain = 3;
    }
    this.life.grain--;
    return true;
  }

  produce() {
    if (this.life.day === this.lastDay) return;
    this.lastDay = this.life.day;
    const home = this.owned.filter((a) => !a.data.follow && Math.abs(a.data.x - HOME.x) < 20 && a.data.z > -24 && a.data.z < 7);
    const got = {};
    let hungry = 0;
    for (const { data } of home) {
      if (!this.feed(data.kind)) { hungry++; continue; }
      const [item, n] = data.kind === "sigir" ? ["sut", 2] : data.kind === "echki" ? ["sut", 1] : data.kind === "tovuq" ? ["tuxum", 1] : [null, 0];
      if (!item) continue;
      add(this.life, item, n);
      got[item] = (got[item] ?? 0) + n;
    }
    const text = Object.entries(got).map(([id, n]) => `+${n} ${ITEMS[id].name}`).join(", ");
    if (text) this.hooks.toast(`Mollaringiz mahsulot berdi: ${text}`, 6);
    if (hungry) this.hooks.toast(`${hungry} ta molingiz och qoldi: qishda pichan (tovuqqa bug‘doy) kerak.`, 7);
  }

  // ---------------------------------------------------------------- so'yishxona
  nearby(at) {
    const own = this.owned.find((a) => Math.hypot(a.model.position.x - at.x, a.model.position.z - at.z) < 2.2);
    const led = this.owned.find((a) => a.data.follow);
    const atShed = Math.hypot(at.x - SHED.door.x, at.z - SHED.door.z) < 3.5;
    if (atShed && led && (!this.job || this.job.animal.temp)) {
      const fee = led.data.kind === "tovuq" ? 5000 : 20000;
      return [`E — ${ITEMS[led.data.kind].name.toLowerCase()}ni qassobga topshirish (so‘yish haqi ${som(fee)})`, () => this.slaughter(led, fee)];
    }
    if (!own || this.job?.animal === own) return null;
    const name = ITEMS[own.data.kind].name.toLowerCase();
    return own.data.follow
      ? [`E — ${name}ni shu yerda qoldirish`, () => { own.data.follow = false; this.hooks.changed(); }]
      : [`E — ${name}ni yetaklash`, () => { own.data.follow = true; this.hooks.changed(); }];
  }

  slaughter(animal, fee) {
    // qassob o'z moli bilan band bo'lsa, uni qoldirib sizga qaraydi
    if (this.job?.animal.temp) { this.scene.remove(this.job.animal.model); this.job.butcher.busy = false; this.job = null; }
    const butcher = this.butchers.find((v) => this.social.of(v)?.mode === "tinch");
    if (!butcher) return this.hooks.toast("Qassob hozir band.");
    if (this.life.money < fee) return this.hooks.toast("So‘yish haqiga pul yetmaydi.");
    this.life.money -= fee;
    animal.data.follow = false;
    this.walk(butcher, animal);
    this.hooks.toast(`${butcher.name}: Xo‘p, olib kiring. Bir ozdan keyin go‘shti tayyor bo‘ladi.`, 5);
  }

  /** Nuqtalar bo'ylab yuradi; true: yetib keldi. */
  follow(body, path, dt, speed) {
    const p = body.root.position, next = path[0];
    if (!next) return true;
    const dx = next.x - p.x, dz = next.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.2) path.shift();
    else {
      const step = Math.min(speed * dt, d);
      p.x += (dx / d) * step;
      p.z += (dz / d) * step;
      p.y = height(p.x, p.z);
      turnTo(body.root, next.x, next.z, dt);
    }
    body.animate(dt, speed);
    return !path.length;
  }

  butcherWork(dt, focus) {
    const job = this.job;
    if (!job) return;
    const { butcher, animal } = job, m = animal.model;
    butcher.busy = true;
    butcher.gone = false;
    job.t += dt;
    // hayvon so'yiladigan joyga kirib boradi
    const spot = { x: SHED.x + 0.3, z: SHED.z + 0.9 };
    if (job.stage === "lead" || job.stage === "enter") {
      const dx = spot.x - m.position.x, dz = spot.z - m.position.z, d = Math.hypot(dx, dz);
      if (d > 0.2) { m.position.x += (dx / d) * Math.min(1.8 * dt, d); m.position.z += (dz / d) * Math.min(1.8 * dt, d); m.rotation.y = Math.atan2(-dz, dx); }
    }
    if (job.stage === "lead") {
      if (this.follow(butcher.body, job.path, dt, 2.4) || job.t > 40) Object.assign(job, { stage: "enter", path: [{ x: spot.x - 0.2, z: spot.z - 1 }], t: 0 });
    } else if (job.stage === "enter") {
      if (this.follow(butcher.body, job.path, dt, 1.8)) Object.assign(job, { stage: "work", t: 0, sound: 0 });
    } else if (job.stage === "work") {
      butcher.body.root.rotation.y = Math.atan2(spot.x - butcher.body.root.position.x, spot.z - butcher.body.root.position.z);
      if (job.t < 2.2) butcher.body.animate(dt, 0);
      else {
        const t = (job.t % 1.4) / 1.4;
        butcher.body.work("belkurak", t);
        this.cleave(butcher, t);
      }
      // hayvon yonboshiga yiqiladi va qon oqadi
      const fall = Math.min(1, Math.max(0, (job.t - 2.4) / 0.7)), kind = animal.data.kind;
      m.rotation.order = "YXZ"; // yonboshiga: o'z bo'yi o'qi atrofida
      m.rotation.x = fall * fall * 1.5;
      m.position.y = height(m.position.x, m.position.z) + fall * (kind === "sigir" ? 0.3 : kind === "tovuq" ? 0.08 : 0.2);
      if (job.t > 2.4) {
        const yaw = m.rotation.y, neck = kind === "sigir" ? 0.9 : kind === "tovuq" ? 0.15 : 0.55;
        if (this.spilled <= 0) {
          this.blood.position.set(m.position.x + Math.cos(yaw) * neck, height(m.position.x, m.position.z) + 0.022, m.position.z - Math.sin(yaw) * neck);
          this.blood.rotation.y = Math.random() * 6.28;
          this.size = kind === "sigir" ? 1.5 : kind === "tovuq" ? 0.45 : 1;
          this.spilled = 60;
        }
      }
      if ((job.sound -= dt) <= 0) {
        job.sound = 1.6;
        this.sounds.playAt(job.t < 2.5 ? "sharpen" : "chop", SHED, focus, this.hooks.yaw(), 26);
      }
      if (job.t > 7) {
        if (animal.temp) this.scene.remove(m); // qassobning o'z moli: go'shti rastasiga ketadi
        else {
          const meat = ITEMS[animal.data.kind].meat;
          this.remove(animal);
          add(this.life, "gosht", meat);
          this.hooks.toast(`Tayyor: +${meat} kg go‘sht. Sotish yoki yeyish mumkin.`, 6);
          this.hooks.changed();
        }
        const out = this.work.nav.path(SHED.door, job.home) ?? [job.home];
        Object.assign(job, { stage: "back", path: [{ ...SHED.door }, ...out.map((p) => ({ ...p }))], t: 0 });
      }
    } else if (this.follow(butcher.body, job.path, dt, 2.2) || job.t > 40) {
      butcher.body.root.position.set(butcher.x, height(butcher.x, butcher.z), butcher.z);
      butcher.busy = false;
      this.job = null;
    }
  }

  /** Qon sekin yoyiladi va bir daqiqadan keyin yo'qoladi. */
  bleed(dt) {
    if (this.spilled <= 0) return (this.blood.visible = false);
    this.spilled -= dt;
    const grown = Math.min(1, (60 - this.spilled) / 4) * Math.min(1, this.spilled / 8);
    this.blood.visible = grown > 0;
    this.blood.scale.setScalar(Math.max(0.01, grown * this.size));
  }

  /** Qassob o'zi ham mol-qo'y so'yib turadi: ertalabdan kechgacha, bayramlarda tez-tez. */
  daily(dt, hour, player) {
    if (this.job || hour < 8 || hour > 17 || Math.hypot(player.x - SHED.door.x, player.z - SHED.door.z) > 45) return;
    if ((this.autoIn -= dt) > 0) return;
    this.autoIn = holidayOn(this.life.day) ? 25 : 100; // bayramda so'yish ko'payadi
    const butcher = this.butchers.find((v) => this.social.of(v)?.mode === "tinch" && !v.gone && !v.away);
    if (!butcher) return;
    const kind = Math.random() < 0.8 ? "qoy" : "sigir", model = this.animalModel(kind);
    model.position.set(SHED.door.x + 0.8, 0, SHED.door.z + 2.5);
    this.walk(butcher, { model, data: { kind }, temp: true });
  }

  walk(butcher, animal) {
    const root = butcher.body.root, way = this.work.nav.path(root.position, SHED.door) ?? [{ ...SHED.door }];
    this.job = { animal, butcher, t: 0, stage: "lead", path: way.map((p) => ({ ...p })), home: { x: butcher.x, z: butcher.z } };
  }

  // ---------------------------------------------------------------- xaridorlar va sotuvchilar
  /** Bitta gap: pufakcha, yaqinda bo'lsa vaqti-vaqti bilan ovoz ham. */
  line(person, text, player, seconds = 3.2) {
    this.bubbles.say(person.body, text, seconds);
    const p = person.body.root.position, d = Math.hypot(p.x - player.x, p.z - player.z);
    if (d > 9 || this.said > 0 || this.social.partner) return;
    this.said = 5.5;
    const c = this.social.of(person);
    const volume = 0.75 * (1 - d / 12);
    // aynan shu gapning yozuvi bo'lsa o'sha chalinadi: eshitilgani pufakchadagi bilan bir xil
    if (!this.sounds.line?.(text, volume)) talk.ambient(text, { female: c.female, voice: c.voice, volume });
  }

  free(person) {
    return !person.talk && !person.gone && this.social.of(person)?.mode === "tinch";
  }

  nextStall(s) {
    // har bir rasta oldida bitta xaridor; bo'sh rasta qolmasa yo'lakda aylanib yuradi
    const open = this.vendors.filter((v) => v.z < 100 && v.trade !== "temirchi" && v.trade !== "otchi" && v !== s.stall?.v && !this.shoppers.some((o) => o !== s && o.stall?.v === v));
    const p = s.body.root.position;
    if (!open.length || Math.random() < 0.25) {
      const z = pick(AISLES);
      const stroll = { x: 9 + Math.random() * 44, z };
      const gap = 11.6 + 5.2 * Math.max(0, Math.min(8, Math.round((p.x - 11.6) / 5.2)));
      const path = Math.abs(p.z - z) > 2 ? [{ x: gap, z: p.z }, { x: gap, z }, stroll] : [stroll];
      s.stall = { v: null, path, talk: null, i: 0, wait: 0, time: 0 };
      return;
    }
    const v = pick(open);
    const front = v.rot ? v.z - 2.6 : v.z + 2.7;
    const aisle = (z) => (z < 41.5 ? AISLES[0] : AISLES[1]);
    const path = [];
    // boshqa yo'lakka rastalar orasidagi tirqishdan o'tadi
    if (aisle(p.z) !== aisle(front)) {
      const gap = 11.6 + 5.2 * Math.max(0, Math.min(8, Math.round((p.x - 11.6) / 5.2)));
      path.push({ x: gap, z: aisle(p.z) }, { x: gap, z: aisle(front) });
    } else path.push({ x: p.x, z: aisle(front) });
    path.push({ x: v.x + (Math.random() - 0.5) * 1.2, z: front });
    s.stall = { v, path, talk: null, i: 0, wait: 0.8, time: 0 };
  }

  shop(s, dt, player) {
    if (!this.free(s)) return;
    s.busy = true;
    const body = s.body, p = body.root.position;
    if (!s.stall) this.nextStall(s);
    const job = s.stall;
    job.time += dt;
    if (job.path.length) {
      if (job.time > 45) job.path = [job.path.at(-1)];
      this.follow(body, job.path, dt, s.speed);
      return;
    }
    const { v } = job;
    if (!v) return this.nextStall(s);
    turnTo(body.root, v.x, v.z, dt);
    p.y = height(p.x, p.z);
    body.animate(dt, 0);
    if (!this.free(v)) return;
    job.talk ??= pick(HAGGLE[tradeOf(v)] ?? HAGGLE.umumiy);
    if ((job.wait -= dt) > 0) return;
    if (job.i >= job.talk.length) return this.nextStall(s);
    const seller = job.i % 2 === 1;
    this.line(seller ? v : s, job.talk[job.i], player);
    if (seller && v.trade === "qassob" && job.i === 3) v.chop = 1.8;
    job.i++;
    job.wait = 3;
  }

  vendor(v, dt, player) {
    let left = this.calls.get(v) - dt;
    if (left <= 0) {
      left = 11 + Math.random() * 16;
      const talking = this.shoppers.some((s) => s.stall?.v === v && !s.stall.path.length);
      if (!talking && this.free(v)) this.line(v, pick(CALLS[tradeOf(v)] ?? CALLS.umumiy), player);
    }
    this.calls.set(v, left);
    if (v.trade !== "qassob" || this.job?.butcher === v) return;
    v.chop = Math.max(0, v.chop - dt);
    if (!v.chop && Math.random() < dt / 9) v.chop = 1.8;
    if (v.chop && this.free(v)) {
      v.busy = true;
      v.body.root.rotation.y = Math.PI / 2; // to'nka tomonga
      v.body.root.position.y = height(v.x, v.z);
      const t = (v.chop % 0.9) / 0.9;
      v.body.work("belkurak", t);
      this.cleave(v, t);
      if (v.chop > 1.75) this.sounds.playAt("chop", v.body.root.position, player, this.hooks.yaw(), 18, 0.7);
    }
  }

  /** social.update dan keyin, people.update dan oldin chaqiriladi. */
  update(dt, player) {
    for (const v of this.butchers) if (v.knife) v.knife.visible = false;
    const hour = this.life.time * 24;
    const open = hour >= 7 && hour < 20;
    const near = Math.hypot(player.x - 30, player.z - 40);
    this.said -= dt;
    if (open && near < 80) for (const s of this.shoppers) this.shop(s, dt, player);
    else for (const s of this.shoppers) { s.busy = false; s.stall = null; }
    if (open) for (const v of this.vendors) if (Math.hypot(v.x - player.x, v.z - player.z) < 45) this.vendor(v, dt, player);
    // ba'zan yo'lovchi sizdan nimadir so'raydi
    if (open && near < 30 && !this.social.partner && Math.random() < dt / 70) {
      const s = this.shoppers.find((o) => this.free(o) && Math.hypot(o.body.root.position.x - player.x, o.body.root.position.z - player.z) < 7);
      if (s) {
        const text = pick(ASK);
        this.line(s, text, player, 5);
        this.social.remember(this.social.of(s), "assistant", text);
      }
    }
    for (const f of this.flocks) this.moveFlock(f, dt, hour, player);
    this.daily(dt, this.life.time * 24, player);
    this.butcherWork(dt, player);
    this.bleed(dt);
    this.moveOwned(dt, player);
    this.produce();
  }

  /** Tovush chiqaradigan hayvonlar. */
  animals() {
    return [...this.herd.list, ...this.flocks.flatMap((f) => f.animals), ...this.owned.map((a) => ({ name: a.data.kind, model: a.model }))];
  }
}
