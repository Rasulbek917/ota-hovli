// Hosil yuki: o'rilgan ekin yerga bog'lam bo'lib tushadi, belda yoki otda tashiladi.
// life.yuk = { back: {ekin: soni}, horse: {ekin: soni} }, life.ground = [{x, z, crop, n}], life.inv dagi ekin — uydagi omborda.
import { Surface, paint } from "./material.js";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { bump, CROPS, price } from "./life.js";
import { height } from "./layout.js";

export const BACK = 24; // belda ko'tariladigan eng ko'p yuk
export const HORSE = 96; // otga bog'lanadigan eng ko'p yuk

export const isCrop = (id) => Object.hasOwn(CROPS, id);
export const load = (life) => (life.yuk ??= { back: {}, horse: {} });
export const total = (bag) => Object.values(bag).reduce((a, b) => a + b, 0);
export const describe = (bag) => Object.entries(bag).map(([id, n]) => `${CROPS[id].name} ${n}`).join(", ");
const put = (bag, id, n) => { bag[id] = (bag[id] ?? 0) + n; };
const remove = (bag, id, n) => { bag[id] -= n; if (bag[id] <= 0) delete bag[id]; };

/** from dagi yukdan to ga sig'guncha ko'chiradi. Ko'chirilgan sonni qaytaradi. */
function move(from, to, room, ids = Object.keys(from)) {
  let moved = 0;
  for (const id of ids) {
    const n = Math.min(from[id] ?? 0, room - moved);
    if (n <= 0) continue;
    remove(from, id, n);
    put(to, id, n);
    moved += n;
  }
  return moved;
}

/** Yerdagi bog'lamlar (yaqinlari) */
export const around = (life, pos, reach = 1.8) => (life.ground ?? []).filter((g) => Math.hypot(g.x - pos.x, g.z - pos.z) < reach);

/** Yaqindagi bog'lamlarni belga (yoki otga) ortadi. Ko'tarilgan sonni qaytaradi. */
export function gather(life, pos, where) {
  const bag = load(life)[where], cap = where === "back" ? BACK : HORSE;
  let moved = 0;
  for (const g of around(life, pos, where === "back" ? 1.8 : 3)) {
    const n = Math.min(g.n, cap - total(bag));
    if (n <= 0) break;
    put(bag, g.crop, n);
    g.n -= n;
    moved += n;
  }
  life.ground = (life.ground ?? []).filter((g) => g.n > 0);
  return moved;
}

export const toHorse = (life) => move(load(life).back, load(life).horse, HORSE - total(load(life).horse));

/** Uydagi omborga tushirish (ot yonda bo'lsa undagi yuk ham). */
export function store(life, withHorse) {
  const yuk = load(life);
  let moved = move(yuk.back, life.inv, Infinity);
  if (withHorse) moved += move(yuk.horse, life.inv, Infinity);
  return moved;
}

/** Ombordagi ekinni bozorga olib borish uchun ortadi. */
export function takeOut(life, where) {
  const yuk = load(life)[where], cap = where === "back" ? BACK : HORSE;
  return move(life.inv, yuk, cap - total(yuk), Object.keys(life.inv).filter(isCrop));
}

/** Sotuvchi oldiga yetib kelgan miqdor (belda + yonidagi otda). */
export const sellable = (life, id, horseNear) => (load(life).back[id] ?? 0) + (horseNear ? load(life).horse[id] ?? 0 : 0);

/** Yukdan n dona oladi (avval beldan). */
export function takeLoad(life, id, n, horseNear) {
  if (sellable(life, id, horseNear) < n) return false;
  const yuk = load(life), fromBack = Math.min(n, yuk.back[id] ?? 0);
  if (fromBack) remove(yuk.back, id, fromBack);
  if (n > fromBack) remove(yuk.horse, id, n - fromBack);
  return true;
}

/** Olib kelingan hosilni sotish. */
export function sellLoad(life, id, n, horseNear) {
  if (!takeLoad(life, id, n, horseNear)) return false;
  life.money += price(id, life.day, false) * n;
  bump(life, `sold_${id}`, n);
  bump(life, "earned", price(id, life.day, false) * n);
  return true;
}

// ---------------------------------------------------------------- ko'rinishi
/** Bug'doy bog'lami: tik poyalar, o'rtasidan bog'langan (yerda yotadi). */
function sheafGeometry() {
  const parts = [];
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 0.012 + (i % 5) * 0.014, stalk = new THREE.CylinderGeometry(0.006, 0.008, 0.62, 4);
    stalk.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
    stalk.rotateZ(Math.cos(a) * r * 1.6);
    stalk.rotateX(Math.sin(a) * r * 1.6);
    parts.push(stalk.toNonIndexed());
    const ear = new THREE.ConeGeometry(0.018, 0.1, 4);
    ear.translate(Math.cos(a) * r * 1.9, 0.34, Math.sin(a) * r * 1.9);
    parts.push(ear.toNonIndexed());
  }
  const band = new THREE.TorusGeometry(0.075, 0.016, 5, 10).rotateX(Math.PI / 2);
  parts.push(band.toNonIndexed());
  return paint(mergeGeometries(parts), "somon", 0xfff0c8);
}

export class Cargo {
  /** hero va horse: yuk ularning ustida ko'rinadi. */
  constructor(scene, models, hero, horse, life) {
    this.life = life;
    const straw = new Surface();
    const cloth = new Surface(); // qop va chelak modeldagi rangida
    const sheaf = sheafGeometry();
    let source = null;
    models.qop.updateMatrixWorld(true);
    models.qop.traverse((n) => { if (n.isMesh) source = n; });
    const sack = source.geometry.clone().applyMatrix4(source.matrixWorld).scale(0.62, 0.55, 0.62).translate(0, -0.21, 0);
    this.make = (crop) => {
      const mesh = new THREE.Mesh(crop === "bugdoy" ? sheaf : sack, crop === "bugdoy" ? straw : cloth);
      mesh.castShadow = true;
      return mesh;
    };
    this.ground = new THREE.Group();
    this.back = new THREE.Group();
    this.horse = new THREE.Group();
    scene.add(this.ground);
    hero.root.add(this.back);
    horse.root.add(this.horse);
    this.seen = "";
    this.bucket = models.chelak.clone(true);
    this.bucket.traverse((n) => { if (n.isMesh) { n.material = cloth; n.castShadow = true; } });
    this.bucket.position.set(0.34, 0.42, 0.06);
    this.bucket.visible = false;
    hero.root.add(this.bucket);
  }

  /** Yuk o'zgargan bo'lsagina qayta quriladi. */
  update() {
    this.bucket.visible = !!this.life.bucket;
    const yuk = load(this.life), ground = this.life.ground ?? [];
    const now = JSON.stringify([yuk, ground]);
    if (now === this.seen) return;
    this.seen = now;
    this.ground.clear();
    for (const g of ground) {
      for (let k = 0; k < Math.min(4, Math.ceil(g.n / 3)); k++) {
        const mesh = this.make(g.crop), a = k * 2.1 + g.x;
        const x = g.x + (k ? Math.cos(a) * 0.22 : 0), z = g.z + (k ? Math.sin(a) * 0.22 : 0);
        if (g.crop === "bugdoy") {
          mesh.rotation.set(Math.PI / 2, 0, a);
          mesh.position.set(x, height(x, z) + 0.1 + k * 0.03, z);
        } else mesh.position.set(x, height(x, z) + 0.22, z);
        this.ground.add(mesh);
      }
    }
    const carried = (bag, per, most) => Object.entries(bag).flatMap(([crop, n]) => Array.from({ length: Math.ceil(n / per) }, () => crop)).slice(0, most);
    this.back.clear();
    carried(yuk.back, 9, 3).forEach((crop, k) => {
      const mesh = this.make(crop);
      if (crop === "bugdoy") mesh.rotation.z = Math.PI / 2 + (k - 1) * 0.12;
      mesh.position.set(0, 1.12 + k * 0.17, -0.25);
      this.back.add(mesh);
    });
    this.horse.clear();
    carried(yuk.horse, 18, 6).forEach((crop, k) => {
      const mesh = this.make(crop), side = k % 2 ? 1 : -1, row = Math.floor(k / 2);
      if (crop === "bugdoy") mesh.rotation.z = Math.PI / 2;
      mesh.position.set(-0.45 + (row % 2) * 0.1, 1.22 + Math.floor(row / 2) * 0.3 - (row % 2) * 0.28, side * 0.36);
      this.horse.add(mesh);
    });
  }
}
