// Temirchi ustaxonasi (qulf shu yerdan olinadi) va bozordagi otchi (ot sotib olinadi).
import * as THREE from "three";
import { height } from "./layout.js";
import { paint } from "./material.js";
import { clay } from "./world.js";
import { swing } from "./actors.js";

export const TEMIRCHI = { x: 73.6, z: 34.6, rot: 2.4, name: "Temirchi usta Hasan", shop: ["qulf", "arqon"], trade: "temirchi" };
export const OTCHI = { x: 55.6, z: 44.6, rot: -Math.PI / 2, name: "Otchi Ergash aka", shop: [], trade: "otchi" };

/** Sotuvdagi otlar: rasta yonida bog'log'lik turadi, boshi g'arbga (xaridor tomonga). */
export const OTLAR = [
  { id: "qongir", name: "Qo‘ng‘ir ot", note: "yuvosh, kundalik ishga", price: 400000, pace: 1, tint: [1, 1, 1], x: 58.8, z: 40.6, rot: -Math.PI / 2, range: 0 },
  { id: "saman", name: "Saman yo‘rg‘a", note: "ravon va tezroq", price: 750000, pace: 1.12, tint: [1.9, 3.3, 3.4], x: 58.8, z: 45.0, rot: -Math.PI / 2, range: 0 },
  { id: "qora", name: "Qora arg‘umoq", note: "eng uchqur", price: 1300000, pace: 1.26, tint: [0.09, 0.12, 0.15], x: 58.8, z: 49.4, rot: -Math.PI / 2, range: 0 },
];
/** Sotib olingan otlar o'yin qayta ochilganda hovlingizda turadi. */
const HOVLI = [[6.6, -0.6], [8.8, -0.6], [11, -0.6]];

const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;

export class Usta {
  /** hooks: toast(matn, s), sound(tur, joy, masofa), changed(), near(joy) */
  constructor({ scene, people, stable, physics, life, ui, social, hooks }) {
    Object.assign(this, { scene, people, stable, physics, life, ui, social, hooks });
    life.otlar ??= [];
    this.smith = people.list.find((p) => p.trade === "temirchi");
    this.dealer = people.list.find((p) => p.trade === "otchi");
    this.sale = stable.horses.slice(stable.horses.length - OTLAR.length);
    this.sale.forEach((horse, i) => this.prepare(horse, OTLAR[i]));
    this.forge();
    this.post();
    this.t = 0;
  }

  prepare(horse, data) {
    horse.pace = data.pace;
    horse.model.traverse((n) => { if (n.isMesh) n.material.tint?.(...data.tint); });
    const bought = this.life.otlar.indexOf(data.id);
    if (bought < 0) { horse.sale = data; return; }
    const [x, z] = HOVLI[bought % HOVLI.length];
    horse.root.position.set(x, height(x, z), z);
    horse.root.rotation.y = 0;
    horse.home.set(x, z);
  }

  /** "Ot chaqirish" uchun: oxirgi sotib olingan ot (bo'lmasa o'zingizning otingiz). */
  get mine() {
    const id = this.life.otlar.at(-1);
    const i = OTLAR.findIndex((o) => o.id === id);
    return i < 0 ? this.stable.horses[0] : this.sale[i];
  }

  put(geometry, x, up, z, material, turn = 0) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, height(x, z) + up, z);
    m.rotation.y = turn;
    m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  solid(x, z, hw, hh, hd) {
    this.physics.solid(hw, hh, hd, x, height(x, z) + hh, z);
  }

  forge() {
    const wood = clay(), iron = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.45, metalness: 0.85 });
    const brick = (g) => paint(g, "gisht", 0x8a4b32), timber = (g) => paint(g, "taxta", 0x6b5038);
    // ayvon: to'rt ustun va qiya tom
    for (const [x, z] of [[71, 33], [75.4, 33], [71, 37.2], [75.4, 37.2]]) {
      this.put(timber(new THREE.CylinderGeometry(0.08, 0.1, 2.5, 10)), x, 1.25, z, wood);
      this.solid(x, z, 0.09, 1.25, 0.09);
    }
    this.put(timber(new THREE.BoxGeometry(5.1, 0.09, 4.9)), 73.2, 2.56, 35.1, wood).rotation.x = -0.07;
    // o'choq: g'isht kursi, cho'g', mo'ri
    this.put(brick(new THREE.BoxGeometry(1.3, 0.85, 1)), 71.8, 0.425, 36.1, wood);
    this.solid(71.8, 36.1, 0.65, 0.45, 0.5);
    this.put(brick(new THREE.BoxGeometry(0.5, 2.4, 0.4)), 71.8, 1.9, 36.65, wood);
    this.coals = new THREE.MeshStandardMaterial({ color: 0x2a0c04, emissive: 0xff5a14, emissiveIntensity: 2.4, roughness: 1 });
    for (let i = 0; i < 9; i++) {
      const lump = this.put(new THREE.DodecahedronGeometry(0.09 + (i % 3) * 0.02), 71.55 + (i % 3) * 0.24, 0.88, 35.95 + Math.floor(i / 3) * 0.16, this.coals, i);
      lump.castShadow = false;
    }
    // sandon: to'nka ustida
    const ax = TEMIRCHI.x + Math.sin(TEMIRCHI.rot) * 0.74, az = TEMIRCHI.z + Math.cos(TEMIRCHI.rot) * 0.74;
    this.anvil = { x: ax, z: az };
    this.put(timber(new THREE.CylinderGeometry(0.23, 0.27, 0.55, 14)), ax, 0.275, az, wood);
    this.put(new THREE.BoxGeometry(0.3, 0.1, 0.2), ax, 0.6, az, iron, TEMIRCHI.rot);
    this.put(new THREE.BoxGeometry(0.56, 0.13, 0.22), ax, 0.715, az, iron, TEMIRCHI.rot + Math.PI / 2);
    this.put(new THREE.ConeGeometry(0.085, 0.26, 10), ax + Math.cos(TEMIRCHI.rot) * 0.4, 0.715, az - Math.sin(TEMIRCHI.rot) * 0.4, iron, TEMIRCHI.rot).rotation.z = -Math.PI / 2;
    this.glow = this.put(new THREE.BoxGeometry(0.3, 0.035, 0.05), ax, 0.8, az, this.coals, TEMIRCHI.rot);
    this.solid(ax, az, 0.26, 0.4, 0.26);
    // suv bochkasi, asbob taxtasi, tayyor qulf va taqalar
    this.put(timber(new THREE.CylinderGeometry(0.3, 0.27, 0.7, 16)), 75, 0.35, 36.4, wood);
    this.solid(75, 36.4, 0.3, 0.35, 0.3);
    this.put(timber(new THREE.BoxGeometry(2.2, 1, 0.06)), 73.6, 1.5, 37.2, wood);
    for (let i = 0; i < 5; i++) this.put(new THREE.TorusGeometry(0.09, 0.022, 8, 14, Math.PI * 1.55), 72.8 + i * 0.4, 1.75, 37.14, iron).rotation.z = -Math.PI * 0.28;
    for (let i = 0; i < 4; i++) {
      this.put(new THREE.BoxGeometry(0.16, 0.14, 0.07), 72.9 + i * 0.42, 1.25, 37.14, iron);
      this.put(new THREE.TorusGeometry(0.055, 0.016, 8, 12, Math.PI), 72.9 + i * 0.42, 1.32, 37.14, iron);
    }
    // bolg'a: ustaning qo'lida
    this.hammer = new THREE.Group();
    this.hammer.rotation.order = "YXZ";
    const handle = new THREE.Mesh(timber(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8)), wood);
    handle.rotation.x = Math.PI / 2;
    handle.position.z = 0.12;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.08), iron);
    head.position.z = 0.29;
    this.hammer.add(handle, head);
    this.hammer.visible = false;
    this.scene.add(this.hammer);
  }

  /** Ot bog'lanadigan yog'och to'sin. */
  post() {
    const wood = clay(), timber = (g) => paint(g, "taxta", 0x6b5038);
    for (const z of [38.6, 43, 47.4, 51.2]) {
      this.put(timber(new THREE.CylinderGeometry(0.07, 0.08, 1.15, 10)), 57.25, 0.57, z, wood);
      this.solid(57.25, z, 0.08, 0.57, 0.08);
    }
    this.put(timber(new THREE.BoxGeometry(0.09, 0.09, 12.6)), 57.25, 1.08, 44.9, wood);
  }

  /** Ot sotuvchisi shu yerdami. */
  get trading() { return this.dealer && !this.dealer.gone && !this.dealer.away; }

  nearby(horse) {
    if (!horse?.sale) return null;
    if (!this.trading) return ["Otchi uyiga ketgan, ertalab keling", () => this.hooks.toast("Ot sotuvda. Otchi Ergash aka ertalab keladi.", 4)];
    return [`E — ot savdosi: ${horse.sale.name}, ${som(horse.sale.price)}`, () => this.shop()];
  }

  shop() {
    this.ui.show(OTCHI.name, (life) => {
      const note = (t) => Object.assign(document.createElement("p"), { className: "note", textContent: t });
      const out = [note(`Hamyonda: ${som(life.money)}. “Ot — yigitning qanoti, uka. Tishini ko‘r, keyin savdolash!”`)];
      this.sale.forEach((horse, i) => {
        const o = OTLAR[i];
        out.push(this.ui.row(o.name, horse.sale ? `${o.note} · ${som(o.price)}` : "Sizniki", "Sotib olish", !!horse.sale && life.money >= o.price, () => this.buy(i)));
      });
      out.push(note("Sotib olingan otga E bilan minasiz, H bilan chaqirasiz."));
      return out;
    });
  }

  buy(i) {
    const horse = this.sale[i], o = OTLAR[i];
    if (!horse.sale || this.life.money < o.price) return;
    this.life.money -= o.price;
    this.life.otlar.push(o.id);
    delete horse.sale;
    this.hooks.sound("pul", this.dealer.body.root.position, 14);
    this.hooks.sound("ot_pishqirish", horse.root.position, 18);
    this.hooks.toast(`${o.name} endi sizniki! E bilan minib uyga haydang.`, 6);
    this.hooks.changed();
  }

  /** Temirchi ish ustida: bolg'a uradi, cho'g' lipillaydi. */
  update(dt, player) {
    this.t += dt;
    this.coals.emissiveIntensity = 2 + Math.sin(this.t * 7) * 0.35 + Math.sin(this.t * 17) * 0.2;
    const smith = this.smith;
    if (!smith) return;
    const root = smith.body.root;
    const here = !smith.gone && !smith.away && !smith.talk && this.social.of(smith)?.mode === "tinch" && Math.hypot(root.position.x - player.x, root.position.z - player.z) < 40;
    this.hammer.visible = here;
    this.glow.visible = here;
    if (!here) {
      if (this.holding) smith.busy = this.holding = false;
      this.beat = 0;
      return;
    }
    smith.busy = this.holding = true;
    root.rotation.y = TEMIRCHI.rot;
    root.position.set(TEMIRCHI.x, height(TEMIRCHI.x, TEMIRCHI.z), TEMIRCHI.z);
    // besh marta uradi, keyin temirga qarab bir nafas oladi
    this.beat = (this.beat ?? 0) + dt / 0.85;
    const n = this.beat % 7, t = n < 5 ? n % 1 : 0;
    smith.body.work("belkurak", t);
    smith.body.hand(this.hammer.position);
    this.hammer.rotation.set(swing("belkurak", t), TEMIRCHI.rot, 0);
    if (n < 5 && t > 0.55 && this.struck !== Math.floor(this.beat)) {
      this.struck = Math.floor(this.beat);
      this.hooks.sound("sandon", this.anvil, 24);
    }
  }
}
