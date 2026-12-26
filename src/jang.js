// Qo'shin: bozorda yigit yollanadi, ortingizdan yuradi va to'rt buyruqni bajaradi; qishloq chetida
// o'g'rilar to'dasi qarorgoh quradi. Dushman to'dalari (qarorgoh, qo'rg'on, lashkar) bitta qoidada jang qiladi. Jangda hech kim o'lmaydi: yiqilgani hushidan ketadi, g'olib tomon
// uni asir oladi. Har kuni maosh to'lanmasa, yigit ketib qoladi.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { Hero } from "./actors.js";
import { height } from "./layout.js";
import { CITY } from "./shahar-reja.js";
import { clay } from "./world.js";
import { retry } from "./yuklash.js";

export const MEN = {
  yigit: { name: "Yigit", hp: 70, power: 12, price: 25000, wage: 5000, note: "Yashil chopon, xanjar. Arzon, lekin zirhsiz." },
  sipoh: { name: "Sipoh", hp: 100, power: 17, price: 90000, wage: 14000, shield: true, note: "Ko‘k chopon, qilich va qalqon." },
  navkar: { name: "Navkar", hp: 130, power: 23, price: 180000, wage: 25000, shield: true, armor: 0.7, note: "Zanjirli sovut, dubulg‘a, qilich va qalqon." },
  suvori: { name: "Suvori", model: "navkar", hp: 150, power: 27, price: 420000, wage: 45000, shield: true, armor: 0.7, mounted: true, note: "Otliq navkar: otda yuradi va otdan turib chopadi." },
};
export const FOES = {
  qaroqchi: { name: "Qaroqchi", hp: 60, power: 8, bounty: 12000 },
  kallakesar: { name: "Kallakesar", hp: 85, power: 12, bounty: 20000 },
  ataman: { name: "To‘da boshi", hp: 150, power: 18, shield: true, armor: 0.8, bounty: 60000 },
  lashkar: { name: "Lashkar", hp: 95, power: 15, shield: true, bounty: 24000 },
  bek: { name: "Qora Bek", model: "ataman", hp: 280, power: 26, shield: true, armor: 0.7, bounty: 260000 },
};
const ORDERS = [
  ["yur", "Yur", "KeyY", "Y", "Ortimdan yuringlar!"],
  ["toxta", "To‘xta", "BracketLeft", "[", "Shu yerda turinglar!"],
  ["hujum", "Hujum", "KeyU", "U", "Hujum! Olg‘a!"],
  ["himoya", "Himoya", "BracketRight", "]", "Atrofimni o‘rab turinglar!"],
];
export const NAMES = ["Alisher", "Bekzod", "Davron", "Eldor", "Farrux", "G‘ayrat", "Husan", "Islom", "Jasur", "Kamol", "Lochin", "Mirzo", "Nodir", "Otabek", "Po‘lat", "Rustam", "Sanjar", "Temur", "Ulug‘bek", "Xurshid"];
const STAND = [[57, 41], [60, 37], [57, 50], [4, 41]]; // bozor chetidagi joy (bo'shi tanlanadi)
const PLAYER_POWER = 28;

const som = (n) => `${Math.round(n).toLocaleString("ru-RU")} so‘m`;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const rand = (a, b) => a + Math.random() * (b - a);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
/** a nuqtadan yaw tomonga qarab turgan odam b ni ko'ryaptimi (cos chegarasi). */
const faces = (a, yaw, b, min = 0.35) => {
  const d = gap(a, b) || 1;
  return ((b.x - a.x) * Math.sin(yaw) + (b.z - a.z) * Math.cos(yaw)) / d > min;
};

const loader = new GLTFLoader();
const up = new THREE.Vector3();
const looks = new Map();

/** Jangchi modeli: o'z teksturasi bilan, bir marta o'qiladi. */
function load(kind) {
  let found = looks.get(kind);
  if (!found) {
    found = retry(() => loader.loadAsync(`models/glb/j_${kind}.glb`)).then((gltf) => {
      gltf.scene.traverse((n) => {
        if (!n.isMesh) return;
        n.userData.keep = true;
        const m = n.material;
        m.side = THREE.DoubleSide;
        m.metalness = 0.5; // sahnada aks muhiti yo'q: to'liq metall qorayib ko'rinadi
        if (m.map) m.map.anisotropy = 4;
      });
      return gltf.scene;
    });
    looks.set(kind, found);
    found.catch(() => looks.delete(kind));
  }
  return found;
}

/** Qahramon qo'lidagi qilich (jang paytida chiqadi). */
function blade(hero) {
  const group = new THREE.Group();
  const part = (geometry, color, metal, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: metal ? 0.3 : 0.7 }));
    m.position.set(0, y, z);
    m.castShadow = true;
    group.add(m);
  };
  part(new THREE.BoxGeometry(0.012, 0.05, 0.66), 0xc3c8d0, 0.55, 0, 0.42);
  part(new THREE.ConeGeometry(0.026, 0.1, 4).rotateX(Math.PI / 2).scale(0.3, 1, 1), 0xc3c8d0, 0.55, 0, 0.8);
  part(new THREE.BoxGeometry(0.03, 0.17, 0.025), 0xa08850, 0.55, 0, 0.08);
  part(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 8).rotateX(Math.PI / 2), 0x4a2e1e, 0);
  for (const b of Object.values(hero.rig.bones)) { b.node.quaternion.copy(b.rest); b.node.position.copy(b.restPos); }
  hero.root.updateWorldMatrix(true, true);
  const hand = hero.rig.bones.handR.node, at = hand.getWorldPosition(new THREE.Vector3());
  hero.root.getWorldQuaternion(group.quaternion);
  group.position.set(0, -0.07, 0.01).applyQuaternion(group.quaternion).add(at);
  group.updateMatrixWorld(true);
  hand.attach(group);
  group.visible = false;
  return group;
}

export class Army {
  /** hooks: toast(matn, s), changed(), hurt(n, x, z), sound(tur, nuqta, masofa), honor(n), say(body, matn), player(), down(), mounted(), indoors(), dry(x, z) */
  constructor({ scene, work, life, physics, ui, hero, hooks }) {
    Object.assign(this, { scene, work, life, physics, ui, hero, hooks });
    this.data = life.army ??= { men: [], order: "yur", day: life.day, captured: [], next: 0 };
    this.units = []; // sahnadagi yigitlar (data.men tartibida)
    this.groups = []; // dushman to'dalari
    this.guards = []; // bir joyda turadigan o'z askarlar (shahar va qo'rg'on soqchilari)
    this.clock = 0;
    this.serial = 0;
    this.remote = null; // do'st qo'shini (urush.js)
    this.sword = blade(hero);
    this.stand = null;
    this.bar = this.orderBar();
    this.setup();
  }

  get now() { return this.life.day + this.life.time; }
  get camp() { return this.groups.find((g) => g.kind === "camp") ?? null; }
  get foes() { return this.groups.flatMap((g) => g.foes); }
  get limit() { return this.hooks.limit?.() ?? 10; }
  /** Mening jangchilarim uradigan hamma nishon: to'dalar va (do'st bo'lsa) uning tomonidagi dushmanlar. */
  get hostiles() { return this.remote ? [...this.foes, ...this.remote.hostile] : this.foes; }
  get player() { return this.hooks.player(); }

  // ---------------------------------------------------------------- sahna
  async setup() {
    const spot = STAND.find(([x, z]) => this.open(x, z, 2.5)) ?? STAND[0];
    this.stand = { x: spot[0], z: spot[1] };
    this.banner(this.stand);
    for (const man of this.data.men) this.spawn(man);
    // bozorda yollanishni kutayotgan uch yigit
    const show = await Promise.all(["yigit", "sipoh", "navkar"].map((kind) => this.body(kind).catch(() => null)));
    this.waiting = show.filter(Boolean).map((body, i) => {
      const x = this.stand.x + (i - 1) * 0.25, z = this.stand.z + (i - 1) * 1.25;
      body.root.position.set(x, height(x, z), z);
      body.root.rotation.y = -Math.PI / 2;
      this.physics.actor([[0, 0, 0.28]], 1.75, () => (body.root.visible ? body.root : null));
      return body;
    });
  }

  banner({ x, z }) {
    const y = height(x, z), group = new THREE.Group();
    group.position.set(x + 0.9, y, z - 2.3);
    const add = (geometry, color, px, py) => {
      const m = new THREE.Mesh(geometry, clay(color));
      m.position.set(px, py, 0);
      m.castShadow = true;
      group.add(m);
    };
    add(new THREE.CylinderGeometry(0.045, 0.06, 3.2, 8), 0x5a4230, 0, 1.6);
    add(new THREE.BoxGeometry(0.03, 0.75, 1.05).translate(0, 0, 0.56), 0x8d2f28, 0, 2.7);
    add(new THREE.BoxGeometry(0.04, 0.07, 1.05).translate(0, 0, 0.56), 0xd9a53c, 0, 2.42);
    add(new THREE.SphereGeometry(0.08, 10, 8), 0xd9a53c, 0, 3.24);
    this.scene.add(group);
  }

  async body(kind) {
    const hero = new Hero(cloneSkinned(await load(kind)), 0x5e5e5e, true);
    this.scene.add(hero.root);
    return hero;
  }

  /** Yigit yoki o'g'ri: yo'l topish (work.go) kutadigan shakl. */
  actor(kind, stats, side) {
    const unit = { uid: ++this.serial, kind, side, stats, body: null, horse: null, ground: null, path: null, indoors: false, speed: 0, cool: rand(0, 0.8), swing: 0, stun: 0, fall: 0, hp: stats.hp, phase: Math.random() * 9 };
    this.body(stats.model ?? kind).then((body) => {
      if (unit.gone) return this.scene.remove(body.root);
      unit.body = body;
      const at = unit.at ?? this.behind(this.units.indexOf(unit));
      body.root.position.set(at.x, height(at.x, at.z), at.z);
      body.root.rotation.y = at.yaw ?? this.player.rotation.y;
      if (stats.mounted) {
        unit.horse = this.hooks.horse();
        unit.horse.root.position.copy(body.root.position);
        this.scene.add(unit.horse.root);
      }
      this.physics.actor([[0, 0, 0.27]], 1.75, () => (!unit.gone && unit.hp > 0 && body.root.visible ? body.root : null));
    }).catch(() => this.hooks.toast("Jangchi modeli yuklanmadi. Internetni tekshiring.", 5));
    return unit;
  }

  spawn(man) {
    const unit = this.actor(man.kind, MEN[man.kind], 0);
    unit.man = man;
    unit.hp = man.hp ?? MEN[man.kind].hp;
    if (unit.hp <= 0) unit.hp = Math.round(MEN[man.kind].hp * 0.4);
    this.units.push(unit);
    return unit;
  }

  dispose(unit) {
    unit.gone = true;
    if (unit.body) this.scene.remove(unit.body.root);
    if (unit.horse) this.scene.remove(unit.horse.root);
  }

  /** Bir joyda turadigan o'z askar. at: {x, z, yaw} */
  guard(kind, at, man) {
    const unit = this.actor(kind, MEN[kind], 0);
    unit.at = unit.home = at;
    unit.man = man;
    if (man) unit.hp = Math.max(1, man.hp ?? unit.hp);
    this.guards.push(unit);
    return unit;
  }

  unguard(unit) {
    this.dispose(unit);
    this.guards.splice(this.guards.indexOf(unit), 1);
  }

  // ---------------------------------------------------------------- yollash
  hire(kind) {
    const type = MEN[kind], men = this.data.men;
    if (men.length >= this.limit || this.life.money < type.price) return;
    this.life.money -= type.price;
    const used = new Set([...men, ...this.data.captured].map((m) => m.name)), name = pick(NAMES.filter((n) => !used.has(n))) ?? pick(NAMES);
    const man = { kind, name, hp: type.hp };
    men.push(man);
    const unit = this.spawn(man);
    unit.at = { x: this.stand.x - 1.4, z: this.stand.z + rand(-2, 2) };
    if (!this.data.next || this.data.next < this.now) this.data.next = this.now + 0.03;
    this.hooks.sound?.("pul", this.player.position);
    this.hooks.toast(`${name} (${type.name.toLowerCase()}) qo‘shiningizga qo‘shildi. Kunlik maoshi ${som(type.wage)}.`, 6);
    this.hooks.changed();
  }

  dismiss(man) {
    const i = this.data.men.indexOf(man);
    if (i < 0) return;
    this.data.men.splice(i, 1);
    this.dispose(this.units[i]);
    this.units.splice(i, 1);
    this.hooks.toast(`${man.name} xayrlashib ketdi.`, 4);
    this.hooks.changed();
  }

  get wages() { return this.data.men.reduce((sum, m) => sum + MEN[m.kind].wage, 0); }

  rows() {
    const ui = this.ui, out = [], men = this.data.men;
    const head = (text) => Object.assign(document.createElement("h3"), { textContent: text });
    const note = (text) => Object.assign(document.createElement("p"), { className: "note", textContent: text });
    out.push(note(`Qo‘shin: ${men.length}/${this.limit} · pulingiz ${som(this.life.money)} · kunlik maosh ${som(this.wages)}`));
    out.push(head("Yollash"));
    for (const [kind, type] of Object.entries(MEN)) {
      out.push(ui.row(`${type.name} — ${som(type.price)}`, `${type.note} Maosh: kuniga ${som(type.wage)}.`, "Yollash", men.length < this.limit && this.life.money >= type.price, () => this.hire(kind)));
    }
    if (men.length) {
      out.push(head("Qo‘shiningiz"));
      for (const man of men) out.push(ui.row(`${man.name} — ${MEN[man.kind].name.toLowerCase()}`, `Sog‘lig‘i ${Math.round(Math.max(0, man.hp))}/${MEN[man.kind].hp}`, "Bo‘shatish", true, () => this.dismiss(man)));
    }
    out.push(note(this.camp ? `O‘g‘rilar qarorgohi: ${this.where()}. Xaritada qizil belgi.` : men.length ? "Izquvarlar aytishicha, o‘g‘rilar tez orada yana paydo bo‘ladi." : "Kamida bitta yigit yollang: keyin o‘g‘rilar to‘dasiga qarshi chiqasiz."));
    if (this.data.captured.length) out.push(note(`O‘g‘rilar asirida: ${this.data.captured.map((m) => m.name).join(", ")}. To‘dani yengsangiz qaytadi.`));
    out.push(note("Buyruqlar: Y — yur, [ — to‘xta, U — hujum, ] — himoya. Telefonda tepadagi tugmalar."));
    return out;
  }

  talk() {
    this.ui.show("Yollanma yigitlar", () => this.rows());
  }

  prompt(at) {
    if (!this.stand || gap(at, this.stand) > 3.2) return null;
    return ["E — yollanma yigitlar bilan gaplashish", () => this.talk()];
  }

  // ---------------------------------------------------------------- buyruqlar
  orderBar() {
    const bar = document.createElement("div");
    bar.id = "army";
    bar.hidden = true;
    for (const [id, label, , key] of ORDERS) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.order = id;
      b.append(label, Object.assign(document.createElement("kbd"), { textContent: key }));
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); this.order(id); });
      bar.append(b);
    }
    const count = document.createElement("span");
    bar.prepend(count);
    this.count = count;
    document.getElementById("hud").append(bar);
    return bar;
  }

  order(id) {
    if (!this.data.men.length || this.hooks.down()) return;
    this.data.order = id;
    this.units.forEach((u) => { u.path = null; u.hold = u.body ? { x: u.body.root.position.x, z: u.body.root.position.z } : null; });
    this.hooks.say?.(this.hero, ORDERS.find((o) => o[0] === id)[4]);
    this.hooks.changed();
  }

  key(code) {
    const found = ORDERS.find((o) => o[2] === code);
    if (!found || !this.data.men.length) return false;
    this.order(found[0]);
    return true;
  }

  // ---------------------------------------------------------------- o'g'rilar qarorgohi
  /** (x, z) atrofida r radiusda to'siq yo'qmi. */
  open(x, z, r) {
    for (let dx = -r; dx <= r; dx += 1.25) for (let dz = -r; dz <= r; dz += 1.25) {
      if (Math.hypot(dx, dz) <= r && !this.work.nav.free(x + dx, z + dz)) return false;
    }
    return !this.hooks.dry || this.hooks.dry(x, z);
  }

  makeCamp() {
    const from = this.stand ?? { x: 30, z: 42 };
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * Math.PI * 2, d = rand(75, 135);
      const x = from.x + Math.sin(a) * d, z = from.z + Math.cos(a) * d;
      // suv bo'yida emas: ariq ortidagi odamga yo'l qidirish qimmat, jang ham tiqilib qoladi
      const wet = [0, 1, 2, 3, 4, 5, 6, 7].some((n) => this.hooks.dry && !this.hooks.dry(x + Math.sin(n * 0.785) * 12, z + Math.cos(n * 0.785) * 12));
      const town = x > CITY.x0 - 15 && x < CITY.x1 + 15 && z > CITY.z0 - 15 && z < CITY.z1 + 15;
      if (town || wet || gap({ x, z }, this.player.position) < 45 || !this.open(x, z, 7)) continue;
      return this.pitch(x, z);
    }
    this.data.next = this.now + 0.02;
  }

  /** Gulxan, qoplar va o'g'rilar. */
  pitch(x, z) {
    const group = new THREE.Group(), y = height(x, z);
    group.position.set(x, y, z);
    const add = (geometry, color, px, pz, up = 0, ry = 0) => {
      const m = new THREE.Mesh(geometry, clay(color));
      m.position.set(px, height(x + px, z + pz) - y + up, pz);
      m.rotation.y = ry;
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      return m;
    };
    for (let i = 0; i < 8; i++) add(new THREE.DodecahedronGeometry(0.13), 0x6c675f, Math.cos(i * 0.785) * 0.55, Math.sin(i * 0.785) * 0.55, 0.05);
    for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.055, 0.055, 0.8, 7).rotateZ(Math.PI / 2), 0x3b2716, 0, 0, 0.1, i * 1.05);
    const fire = new THREE.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: 0.85 });
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 7), fire);
    this.flame.position.y = 0.4;
    group.add(this.flame);
    const sack = new THREE.LatheGeometry([[0, 0], [0.24, 0.01], [0.3, 0.16], [0.27, 0.36], [0.13, 0.5], [0.06, 0.55], [0.11, 0.64], [0, 0.62]].map(([r, h]) => new THREE.Vector2(r, h)), 9);
    for (const [px, pz, ry] of [[2.6, 1.2, 0], [2.9, 0.5, 2], [-2.4, -1.7, 4]]) add(sack, 0x8d7246, px, pz, 0, ry);
    // chodir: ikki yog'och va tashlangan mato
    add(new THREE.ConeGeometry(1.5, 1.7, 4, 1, true).rotateY(Math.PI / 4), 0x6f5a41, -3.2, 2.4, 0.85);
    this.scene.add(group);
    const size = Math.min(10, Math.max(2, this.data.men.length + 1));
    const kinds = Array.from({ length: size }, (_, i) => (i === 0 && this.data.men.length >= 3 ? "ataman" : i % 2 ? "kallakesar" : "qaroqchi"));
    this.addGroup({ kind: "camp", x, z, kinds, prop: group, seated: true });
    this.hooks.toast(`Xabar keldi: o‘g‘rilar to‘dasi (${size} kishi) ${this.where()} qarorgoh qurdi. Xaritada qizil belgi.`, 9);
  }

  /** Yangi dushman to'dasi: aylana bo'lib turadi. leash - shuncha uzoqlashsangiz jang tugaydi. */
  addGroup({ kind, x, z, kinds, prop = null, seated = false, radius = 1.9, leash = 60, sight = 17, ...more }) {
    const group = { kind, x, z, prop, leash, sight, engaged: false, size: kinds.length, foes: [], ...more };
    kinds.forEach((type, i) => {
      const foe = this.actor(type, FOES[type], 1);
      const a = (i / kinds.length) * Math.PI * 2 + 0.4, r = radius + (i % 2) * 0.7;
      const at = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
      foe.offset = { x: at.x - x, z: at.z - z };
      foe.at = foe.home = { ...at, yaw: turn(at, { x, z }) };
      foe.seated = seated && i % 3 === 1;
      foe.group = group;
      group.foes.push(foe);
    });
    this.groups.push(group);
    return group;
  }

  removeGroup(group) {
    const i = this.groups.indexOf(group);
    if (i < 0) return;
    if (group.prop) this.scene.remove(group.prop);
    group.foes.forEach((f) => this.dispose(f));
    this.groups.splice(i, 1);
  }

  where(at = this.camp) {
    if (!at) return "";
    const p = this.player.position, dx = at.x - p.x, dz = at.z - p.z;
    const sides = ["janubda", "janubi-sharqda", "sharqda", "shimoli-sharqda", "shimolda", "shimoli-g‘arbda", "g‘arbda", "janubi-g‘arbda"];
    return `${Math.round(Math.hypot(dx, dz))} m ${sides[(Math.round(Math.atan2(dx, dz) / (Math.PI / 4)) + 8) % 8]}`;
  }

  /** Xaritada qarorgoh belgisi. point(x, z) -> ekran nuqtasi. */
  mark(ctx, point, r) {
    if (!this.camp) return;
    const [x, y] = point(this.camp.x, this.camp.z);
    ctx.save();
    ctx.fillStyle = "#e0392b";
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  clearCamp() {
    if (this.camp) this.removeGroup(this.camp);
  }

  // ---------------------------------------------------------------- jang
  /** Qahramon oldidagi tirik o'g'ri (urish tugmasi uchun). */
  foe(pos, yaw) {
    let best = null, near = 2.1;
    for (const f of this.hostiles) {
      if (!f.body || f.hp <= 0) continue;
      const p = f.body.root.position, d = gap(pos, p);
      if (d < near && (d < 0.9 || faces(pos, yaw, p))) { best = f; near = d; }
    }
    return best;
  }

  /** Qahramon qilichi tegdi. */
  strike(foe) {
    if (!foe || foe.hp <= 0 || gap(this.player.position, foe.body.root.position) > 2.4) return;
    if (foe.group) foe.group.engaged = true;
    this.damage(foe, PLAYER_POWER * rand(0.85, 1.2), this.player.position);
  }

  /** Otda chopib o'tib urish: oldi va o'ng tomondagi hamma dushmanga, tezlik qancha katta bo'lsa shuncha kuchli. */
  charge(yaw, speed) {
    const p = this.player.position;
    let hit = 0;
    for (const f of this.hostiles) {
      if (!f.body || f.hp <= 0 || hit >= 2) continue;
      const q = f.body.root.position;
      if (gap(p, q) > 3.4 || !faces(p, yaw, q, -0.4)) continue;
      if (f.group) f.group.engaged = true;
      this.damage(f, PLAYER_POWER * rand(0.9, 1.2) * (1 + Math.min(12, speed) / 9), p);
      hit++;
    }
  }

  get armed() {
    const near = (f) => f.hp > 0 && f.body && gap(f.body.root.position, this.player.position) < 22;
    return this.groups.some((g) => g.won === undefined && g.foes.some(near)) || !!this.remote?.hostile.some(near);
  }

  damage(unit, amount, from) {
    // do'stning jangchisi: sog'lig'ini egasi hisoblaydi
    if (unit.remote) {
      this.hooks.sound?.(Math.random() < 0.6 ? "qilich" : "musht", unit.body.root.position, 40);
      return this.remote.hit(unit, amount);
    }
    const p = unit.body.root.position, front = faces(p, unit.body.root.rotation.y, from, 0.3);
    const guard = unit.side === 0 && (this.data.order === "himoya" || !!unit.home);
    const block = front ? (unit.stats.shield ? (guard ? 0.7 : 0.35) : guard ? 0.3 : 0.08) : 0;
    if (Math.random() < block) return this.hooks.sound?.("qalqon", p, 40);
    this.hooks.sound?.(Math.random() < 0.6 ? "qilich" : "musht", p, 40);
    unit.hp -= amount * (unit.stats.armor ?? 1);
    if (unit.man) unit.man.hp = Math.max(0, unit.hp);
    if (unit.hp <= 0) {
      unit.hp = 0;
      unit.swing = unit.stun = unit.fall = 0;
      this.hooks.say?.(unit.body, unit.side ? "Voy… taslim!" : "Oh… yiqildim!");
    } else {
      unit.stun = 0.35;
      unit.swing = 0;
    }
  }

  /**
   * work.go ustidan: devor ortidagi nishonga yo'l qidirish qimmat, shuning uchun bir kadrda
   * ko'pi bilan ikki kishi yangi yo'l qidiradi; qolganlari eski yo'lida davom etadi.
   */
  walk(unit, x, z, dt, speed, reach) {
    const p = unit.body.root.position, path = unit.path;
    if (!(path?.wait > 0) && (!path || Math.hypot(path.x - x, path.z - z) > 1) && !this.work.nav.clear(p.x, p.z, x, z)) {
      if (this.budget > 0) this.budget--;
      else if (path?.points.length) { x = path.x; z = path.z; }
      else { unit.speed = 0; return false; }
    }
    return this.work.go(unit, x, z, dt, unit.horse ? speed * 2 : speed, reach);
  }

  /** Bitta jangchining kadri: nishonga yaqinlashadi va uradi. */
  fight(unit, target, at, dt) {
    const body = unit.body, p = body.root.position;
    const d = gap(p, at);
    if (unit.swing > 0) {
      const t = 1 - unit.swing / 0.85;
      body.root.rotation.y = turn(p, at);
      body.work("chopish", Math.min(1, t));
      unit.swing -= dt;
      if (!unit.hit && t > 0.55) {
        unit.hit = true;
        if (d < (unit.horse ? 2.9 : 2.1)) {
          const power = unit.stats.power * rand(0.8, 1.2);
          if (target) this.damage(target, power, p);
          else this.hooks.hurt(Math.max(3, Math.round(power * 0.55)), p.x, p.z);
        }
      }
      if (unit.swing <= 0) unit.cool = rand(0.5, 1.3);
      return;
    }
    if (d > (unit.horse ? 2 : 1.35)) {
      // yaqinlashganda raqibning o'z tomonidagi bo'sh joyiga boradi: ustma-ust tiqilmaydi
      const side = d < 6 ? Math.atan2(p.x - at.x, p.z - at.z) + Math.sin(unit.phase * 7) * 0.9 : 0;
      this.walk(unit, at.x + (d < 6 ? Math.sin(side) * 0.9 : 0), at.z + (d < 6 ? Math.cos(side) * 0.9 : 0), dt, d > 6 ? 4.6 : 2.6, d < 6 ? 0.2 : 1.1);
      body.animate(dt, unit.speed);
      return;
    }
    body.root.rotation.y = turn(p, at);
    if (unit.cool <= 0) {
      unit.swing = 0.85;
      unit.hit = false;
    } else if (unit.stats.shield) body.work("qalqon", 1);
    else body.animate(dt, 0);
  }

  /** Umumiy holatlar: model yo'q, yiqilgan yoki zarbadan gandiraklayapti. */
  busy(unit, dt) {
    const body = unit.body;
    if (!body) return true;
    unit.speed = 0;
    unit.cool -= dt;
    if (unit.hp <= 0) {
      unit.fall = Math.min(1, unit.fall + dt * 1.8);
      body.lie(dt, unit.fall * unit.fall);
      return true;
    }
    if (unit.stun > 0) {
      unit.stun -= dt;
      body.work("zarba", 1 - Math.max(0, unit.stun) / 0.35);
      return true;
    }
    return false;
  }

  /** Eng yaqin tirik raqib. */
  nearest(list, from, reach, around = from) {
    let best = null, near = Infinity;
    for (const f of list) {
      if (!f.body || f.hp <= 0) continue;
      const p = f.body.root.position;
      if (gap(p, around) > reach) continue;
      const d = gap(p, from);
      if (d < near) { best = f; near = d; }
    }
    return best;
  }

  /**
   * Raqib tanlash: hamma bitta odamga yopirilmaydi, yakkama-yakka taqsimlanadi.
   * Tanlangan raqibidan u yiqilmaguncha yoki boshqasi ancha qulay bo'lmaguncha voz kechmaydi.
   */
  pickFoe(unit, list, reach, around) {
    const p = unit.body.root.position;
    let best = null, low = Infinity;
    for (const f of list) {
      if (!f.body || f.hp <= 0) continue;
      const q = f.body.root.position;
      if (gap(q, around) > reach) continue;
      const score = gap(q, p) + (f.on ?? 0) * 3 - (f === unit.target ? 1.5 : 0);
      if (score < low) { best = f; low = score; }
    }
    unit.target = best;
    if (best) best.on = (best.on ?? 0) + 1;
    return best;
  }

  /** i-yigitning saf o'rni: qahramonning ikki qanotida, kamera bilan orasini to'smaydi. */
  behind(i) {
    const who = this.player, p = who.position, yaw = who.rotation.y;
    const back = 0.7 + Math.floor(i / 2) * 1.2, side = (i % 2 ? 1 : -1) * 1.75;
    return { x: p.x - Math.sin(yaw) * back + Math.cos(yaw) * side, z: p.z - Math.cos(yaw) * back - Math.sin(yaw) * side };
  }

  soldier(unit, i, dt, far) {
    if (this.busy(unit, dt)) return;
    const body = unit.body, p = body.root.position, player = this.player.position;
    const order = this.hooks.indoors?.() ? "toxta" : this.data.order; // uy ichiga ergashib kirmaydi
    if (order !== "toxta") unit.hold = null;
    // juda uzoqda qolib ketsa (ot, uzoq yo'l) yoniga yetib keladi
    if (order !== "toxta" && gap(p, player) > far) {
      const at = this.behind(i);
      if (this.work.nav.free(at.x, at.z)) {
        p.set(at.x, height(at.x, at.z), at.z);
        unit.path = null;
      }
    }
    const reach = order === "hujum" ? 35 : order === "himoya" ? 4.5 : order === "toxta" ? 2.3 : 3.2;
    const target = this.pickFoe(unit, this.hostiles, reach, order === "himoya" ? player : p);
    if (target) return this.fight(unit, target, target.body.root.position, dt);
    let goal;
    if (order === "toxta") goal = unit.hold ??= { x: p.x, z: p.z };
    else if (order === "himoya") {
      const a = this.player.rotation.y + (i / Math.max(1, this.units.length)) * Math.PI * 2;
      goal = { x: player.x + Math.sin(a) * 2.1, z: player.z + Math.cos(a) * 2.1 };
    } else goal = this.behind(i);
    const d = gap(p, goal);
    if (d > (unit.moving ? 0.35 : 1.1)) {
      unit.moving = true;
      const speed = d > 7 ? 5.6 : d > 3 ? 3.6 : 1.7;
      if (this.walk(unit, goal.x, goal.z, dt, speed, 0.3)) unit.moving = false;
      body.animate(dt, unit.speed);
      return;
    }
    unit.moving = false;
    const look = order === "himoya" ? Math.atan2(p.x - player.x, p.z - player.z) : this.player.rotation.y;
    if (order === "himoya") body.root.rotation.y = look;
    else if (d < 1.1) body.root.rotation.y += Math.atan2(Math.sin(look - body.root.rotation.y), Math.cos(look - body.root.rotation.y)) * Math.min(1, dt * 3);
    if (order === "himoya" && unit.stats.shield) body.work("qalqon", 1);
    else body.animate(dt, 0);
  }

  bandit(foe, dt, player, chase) {
    if (this.busy(foe, dt)) return;
    const body = foe.body, p = body.root.position;
    if (chase) {
      const allies = this.remote?.allies ?? [];
      const man = this.pickFoe(foe, this.guards.length || allies.length ? [...this.units, ...this.guards, ...allies] : this.units, 30, p);
      const toPlayer = this.hooks.down() ? Infinity : gap(p, player);
      // yaqinroq nishon: yigit yoki qahramonning o'zi
      if (man && gap(p, man.body.root.position) < toPlayer + 0.5) return this.fight(foe, man, man.body.root.position, dt);
      if (toPlayer < 40) return this.fight(foe, null, player, dt);
    }
    const home = foe.home;
    if (gap(p, home) > (foe.group.kind === "band" ? 0.3 : 0.6)) {
      this.walk(foe, home.x, home.z, dt, 1.6, 0.4);
      body.animate(dt, foe.speed);
      return;
    }
    body.root.rotation.y = home.yaw;
    foe.hp = Math.min(foe.stats.hp, foe.hp + dt * 2);
    if (foe.seated) body.sit(dt, true);
    else body.animate(dt, 0);
  }

  /** Qahramon hushidan ketdi: o'g'rilar pulni olib, yiqilgan yigitlarni asir qiladi. */
  playerDown() {
    const fought = this.groups.filter((g) => g.engaged);
    if (!fought.length) return;
    const loot = Math.round(this.life.money * 0.2);
    this.life.money -= loot;
    const taken = this.capture();
    this.hooks.toast(`Dushman ustun keldi: ${som(loot)} olib qochishdi${taken ? `, ${taken} asirga tushdi` : ""}. Kuch yig‘ib, qaytadan boring.`, 9);
    for (const group of fought) {
      group.onLose?.();
      if (group.kind === "camp") this.data.next = this.now + 0.6;
      this.removeGroup(group);
    }
    this.hooks.changed();
  }

  /** Yiqilgan yigitlar asirga tushadi. Qaytaradi: ismlar. */
  capture() {
    const fallen = this.units.filter((u) => u.hp <= 0);
    for (const u of fallen) {
      const i = this.units.indexOf(u);
      this.data.captured.push(...this.data.men.splice(i, 1));
      this.units.splice(i, 1);
      this.dispose(u);
    }
    return fallen.map((u) => u.man.name).join(", ");
  }

  /** Yiqilganlar turadi. */
  revive() {
    for (const u of [...this.units, ...this.guards]) {
      if (u.hp > 0) continue;
      u.hp = Math.round(u.stats.hp * 0.4);
      if (u.man) u.man.hp = u.hp;
      u.fall = 0;
      u.path = null;
    }
  }

  win(group) {
    const bounty = group.foes.reduce((sum, f) => sum + f.stats.bounty, 0);
    this.life.money += bounty;
    this.hooks.honor(2);
    const back = this.data.captured.splice(0, Math.max(0, this.limit - this.data.men.length));
    for (const man of back) {
      man.hp = Math.round(MEN[man.kind].hp * 0.5);
      this.data.men.push(man);
      this.spawn(man);
    }
    this.revive();
    group.won = 14;
    group.engaged = false;
    if (group.kind === "camp") this.data.next = this.now + 1.2;
    this.hooks.sound?.("pul", this.player.position);
    this.hooks.toast(`G‘alaba! Dushman asirga olindi. Mukofot ${som(bounty)}, obro‘yingiz oshdi.${back.length ? ` Asirdagi ${back.map((m) => m.name).join(", ")} ozod bo‘ldi.` : ""}`, 10);
    if (group.helper) this.remote?.share(group.helper, bounty);
    group.onWin?.();
    this.hooks.won?.(group);
    this.hooks.changed();
  }

  payday() {
    if (this.life.day === this.data.day) return;
    this.data.day = this.life.day;
    if (!this.data.men.length) return;
    let paid = 0;
    const left = [];
    for (const man of [...this.data.men]) {
      const wage = MEN[man.kind].wage;
      if (this.life.money >= wage) {
        this.life.money -= wage;
        paid += wage;
        man.hp = MEN[man.kind].hp; // tunda dam olib tiklanadi
        const unit = this.units[this.data.men.indexOf(man)];
        if (unit) unit.hp = man.hp;
      } else {
        left.push(man.name);
        this.dismiss(man);
      }
    }
    this.hooks.toast(left.length ? `Maosh yetmadi: ${left.join(", ")} ketib qoldi.` : `Yigitlarga kunlik maosh berildi: ${som(paid)}.`, 7);
    this.hooks.changed();
  }

  update(dt) {
    const player = this.player.position;
    this.budget = 2;
    this.payday();
    for (const [i, body] of (this.waiting ?? []).entries()) {
      body.root.visible = gap(body.root.position, player) < 70;
      if (body.root.visible) body.animate(dt, 0);
      if (body.root.visible && i === 0) body.root.rotation.y = -Math.PI / 2;
    }
    const men = this.data.men.length;
    this.bar.hidden = !men && !this.remote?.present;
    if (!this.bar.hidden) {
      this.count.textContent = `${this.units.filter((u) => u.hp > 0).length}/${men}`;
      for (const b of this.bar.querySelectorAll("button[data-order]")) b.classList.toggle("on", b.dataset.order === this.data.order);
    }

    // xon topshiriq bergan bo'lsa, qo'shinsiz ham qarorgoh paydo bo'ladi
    const task = this.life.realm?.task;
    if (!this.camp && (men || (task?.type === "camp" && !task.done)) && this.data.next && this.now >= this.data.next && !this.hooks.down()) {
      const hour = this.life.time * 24;
      if (hour >= 6 && hour < 19) this.makeCamp();
    }

    this.clock += dt;
    if (this.camp) this.flame.scale.set(1, 0.85 + 0.25 * Math.sin(this.clock * 11) + 0.1 * Math.sin(this.clock * 23), 1);
    for (const group of [...this.groups]) {
      const d = gap(player, group);
      if (group.won !== undefined) {
        if ((group.won -= dt) <= 0) this.removeGroup(group);
        continue;
      }
      if (!group.foes.every((f) => f.body)) continue;
      if (!group.engaged && !this.hooks.down() && (d < group.sight || (d < group.leash && group.foes.some((f) => f.hp < f.stats.hp)))) {
        group.engaged = true;
        const lead = group.foes.find((f) => f.hp > 0);
        if (lead) this.hooks.say?.(lead.body, pick(["Kim u? Qurolga!", "Hoy, ushlanglar!", "Taslim bo‘l, bo‘lmasa o‘zing tur!"]));
      }
      if (group.engaged && d > group.leash) {
        // jangdan qochildi: yiqilganlar asirda qoladi
        group.engaged = false;
        const taken = this.capture();
        this.revive();
        this.hooks.toast(`Jangdan chekindingiz.${taken ? ` ${taken} asirga tushdi.` : ""}`, 7);
        this.hooks.changed();
      }
      if (group.foes.every((f) => f.hp <= 0)) this.win(group);
    }
    const fighting = this.groups.some((g) => g.engaged) || !!this.remote?.fighting;
    // jang ketmayotgan paytda sekin tiklanish
    if (!fighting) {
      for (const u of this.units) if (u.hp > 0 && u.hp < u.stats.hp) u.man.hp = u.hp = Math.min(u.stats.hp, u.hp + dt * 0.8);
    }

    const all = [...this.units, ...this.guards, ...this.foes];
    for (const u of this.remote?.all ?? []) u.on = 0;
    for (const u of all) {
      u.on = 0;
      // otliqning mantiqi yerdagi nuqtada yuradi (kadr oxirida egarga qaytariladi)
      if (u.horse && u.ground) {
        u.body.root.position.copy(u.ground);
        u.body.root.rotation.set(0, u.yaw, 0);
      }
    }
    const far = this.hooks.mounted() ? 30 : 38;
    this.units.forEach((u, i) => this.soldier(u, i, dt, far));
    for (const u of this.guards) this.sentry(u, dt, player);
    for (const f of this.foes) {
      if (!f.body) continue;
      f.body.root.visible = gap(f.body.root.position, player) < 110;
      if (f.body.root.visible || f.group.engaged) this.bandit(f, dt, player, f.group.engaged);
      // ko'rinmaydigan lashkar safi markaz bilan birga siljiydi
      else if (f.group.kind === "band") f.body.root.position.set(f.home.x, height(f.home.x, f.home.z), f.home.z);
    }
    this.separate(dt);
    for (const u of all) if (u.horse) this.saddle(u, dt);
    this.sword.visible = this.armed && !this.hooks.down();
  }

  /** Soqchi: yaqin kelgan dushmanga tashlanadi, bo'lmasa o'z o'rnida turadi. */
  sentry(unit, dt, player) {
    const body = unit.body;
    if (!body) return;
    body.root.visible = gap(body.root.position, player) < 110;
    if (!body.root.visible || this.busy(unit, dt)) return;
    const p = body.root.position, home = unit.home;
    const target = this.pickFoe(unit, this.hostiles, 20, home);
    if (target) return this.fight(unit, target, target.body.root.position, dt);
    if (gap(p, home) > 0.5) {
      this.walk(unit, home.x, home.z, dt, 1.7, 0.4);
      return body.animate(dt, unit.speed);
    }
    body.root.rotation.y = home.yaw;
    body.animate(dt, 0);
  }

  /** Otliqni otga o'tqazadi. Yiqilgan bo'lsa yerda yotadi, ot yonida turadi. */
  saddle(unit, dt) {
    if (!unit.body) return;
    const root = unit.body.root, horse = unit.horse;
    const ground = (unit.ground ??= new THREE.Vector3());
    ground.copy(root.position);
    unit.yaw = root.rotation.y;
    horse.root.visible = root.visible;
    if (unit.hp <= 0) {
      horse.animate(dt, 0);
      return;
    }
    horse.root.position.copy(ground);
    horse.root.rotation.y = root.rotation.y;
    horse.animate(dt, unit.speed);
    unit.body.ride(unit.speed, horse.phase, horse.gait, 0, unit.swing > 0 ? 1 - unit.swing / 0.85 : undefined);
    const seat = (unit.seat ??= new THREE.Vector3()), turned = (unit.quat ??= new THREE.Quaternion());
    horse.seat(seat, turned, unit.body.hipHeight + 0.73);
    root.position.copy(seat).sub(up.set(0, unit.body.hipHeight, 0).applyQuaternion(turned));
    root.quaternion.copy(turned);
  }

  /** Jangchilar bir-birining ichiga kirib ketmaydi. */
  separate(dt) {
    const all = [...this.units, ...this.guards, ...this.foes, ...(this.remote?.all ?? [])].filter((u) => u.body && u.hp > 0);
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i].body.root.position, b = all[j].body.root.position;
        const room = all[i].horse || all[j].horse ? 1.7 : 0.85;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d >= room || d < 1e-4) continue;
        const push = ((room - d) / d) * Math.min(0.5, dt * 6);
        a.x -= dx * push; a.z -= dz * push;
        b.x += dx * push; b.z += dz * push;
      }
    }
  }
}
