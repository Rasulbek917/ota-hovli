// Ariqlar: oqar suv hamda tomorqadagi egat-ariq. Suv bosh ariqdan keladi, to'g'on ochilsa
// ariq bo'ylab oqib boradi va yaqinidagi ekinlarni sug'oradi. Belkurak bilan yangi ariq qaziladi.
import { Surface, paint } from "./material.js";
import * as THREE from "three";
import { bump, CELL, Farm, WET_TIME } from "./life.js";
import { height } from "./layout.js";
import { water as waterSurface } from "./tabiat.js";

const SPEED = 5; // suv bir soniyada shuncha katak yuradi
const REACH = 3; // ariqdan shuncha katak naridagi egat ham namlanadi
const HEAD = [26, 10]; // bosh ariqqa tutashgan katak
const OPEN_PART = 2; // to'g'ondan oldingi kataklarda suv doim bor
const LIMIT = 400; // eng ko'p ariq kataklari
export const DAM = { x: (HEAD[0] + 0.5) * CELL, z: (HEAD[1] - 1) * CELL };

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const key = (i, j) => `${i},${j}`;
const up = new THREE.Vector3(0, 1, 0);
const yawTo = (dx, dz) => Math.atan2(-dz, dx); // +x o'qini (dx, dz) tomonga buradi

/** Boshlang'ich ariq: bosh ariqdan tomorqa o'rtasiga va egatlar orasidan ikki tomonga. */
function startingCells() {
  const cells = [];
  for (let j = HEAD[1]; j >= -18; j--) cells.push(key(HEAD[0], j));
  for (let i = 20; i <= 37; i++) if (i !== HEAD[0]) cells.push(key(i, -12));
  return cells;
}

/** 1 m uzunlikdagi (x), 1 m enlik (z) yotiq tekislik; uv bir metrga mos. */
function strip() {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.6, uv.getY(i) * 0.6);
  return g;
}

export class Canal {
  /** source: bosh ariqdan suv kelyaptimi. */
  constructor(scene, farm, life, source) {
    this.source = source;
    this.farm = farm;
    this.life = life;
    life.canal ??= { cells: startingCells().filter((k) => !farm.cells.has(k)), open: false };
    this.cells = new Set(life.canal.cells);
    this.front = life.canal.open ? LIMIT : 0;
    this.tail = 0;
    this.tick = 0;
    this.served = new Set(); // shu ochilishda suv yetgan ekinlar (vazifa hisobi uchun)

    const water = waterSurface({ color: 0x5c8674, opacity: 0.86 });
    const instanced = (geometry, material, count) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    this.put = (mesh, x, y, z, yaw, sx, sy, sz) => {
      if (mesh.count >= mesh.instanceMatrix.count) return;
      mesh.setMatrixAt(mesh.count++, m.compose(p.set(x, y, z), q.setFromAxisAngle(up, yaw), s.set(sx, sy, sz)));
      mesh.instanceMatrix.needsUpdate = true;
    };

    this.bed = instanced(strip(), new THREE.MeshStandardMaterial({ color: 0x3e2e20, roughness: 1 }), LIMIT * 5);
    this.water = instanced(strip(), water, LIMIT * 5);
    this.bank = instanced(paint(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), "tuproq"), new Surface(), LIMIT * 8);

    // to'g'on: ikki qoziq va ko'tariladigan taxta
    const wood = new THREE.MeshStandardMaterial({ color: 0x6e4c2c, roughness: 0.85 });
    for (const side of [-0.45, 0.45]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.7, 0.14), wood);
      post.position.set(DAM.x + side, height(DAM.x, DAM.z) + 0.35, DAM.z);
      post.castShadow = true;
      scene.add(post);
    }
    this.gate = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.3, 0.07), wood);
    this.gate.castShadow = true;
    this.gate.position.set(DAM.x, height(DAM.x, DAM.z) + (this.open ? 0.5 : 0.15), DAM.z);
    scene.add(this.gate);

    this.rebuild();
  }

  get open() { return this.life.canal.open; }

  toggle() {
    this.life.canal.open = !this.open;
    if (this.open) { this.front = OPEN_PART; this.tail = 0; this.served.clear(); }
  }

  has(x, z) { return this.cells.has(Farm.index(x, z).join(",")); }

  /** Shu nuqtada suv oqyaptimi (ichish, leyka to'ldirish uchun). */
  wetAt(pos) {
    return SIDES.concat([[0, 0]]).some(([di, dj]) => {
      const [i, j] = Farm.index(pos.x, pos.z);
      return this.wet(key(i + di, j + dj));
    });
  }

  wet(k) {
    const d = this.dist.get(k);
    if (d === undefined) return false;
    if (d < OPEN_PART) return this.source();
    return d < this.front && d >= this.tail;
  }

  /** Belkurak bilan yangi ariq: faqat mavjud ariqqa tutashtirib qaziladi. */
  canDig(x, z) {
    const [i, j] = Farm.index(x, z);
    return !this.cells.has(key(i, j)) && !this.farm.cells.has(key(i, j)) && this.cells.size < LIMIT && SIDES.some(([di, dj]) => this.cells.has(key(i + di, j + dj)));
  }

  dig(x, z) {
    this.cells.add(Farm.index(x, z).join(","));
    this.save();
  }

  /** Ariqni ko'mish. false: bosh qismini ko'mib bo'lmaydi. */
  fill(x, z) {
    const k = Farm.index(x, z).join(",");
    if (!this.cells.has(k) || (this.dist.get(k) ?? 9) <= OPEN_PART) return false;
    this.cells.delete(k);
    this.save();
    return true;
  }

  save() {
    this.life.canal.cells = [...this.cells];
    this.rebuild();
  }

  /** Har katakning to'g'ondan uzoqligi (suv shu tartibda yetib boradi). */
  measure() {
    const start = key(...HEAD);
    this.dist = new Map(this.cells.has(start) ? [[start, 0]] : []);
    const queue = [...this.dist.keys()];
    for (let n = 0; n < queue.length; n++) {
      const [i, j] = queue[n].split(",").map(Number);
      for (const [di, dj] of SIDES) {
        const k = key(i + di, j + dj);
        if (!this.cells.has(k) || this.dist.has(k)) continue;
        this.dist.set(k, this.dist.get(queue[n]) + 1);
        queue.push(k);
      }
    }
    this.last = Math.max(0, ...this.dist.values()) + 1;
  }

  /** Ariqni qayta chizadi: tubi, ikki chekkasidagi uvat va suv. */
  rebuild() {
    this.measure();
    this.bed.count = this.water.count = this.bank.count = 0;
    const half = 0.32, arm = CELL / 2 - half;
    this.drawn = "";
    for (const k of this.cells) {
      const [i, j] = k.split(",").map(Number), [x, z] = Farm.centre(i, j), y = height(x, z);
      const d = this.dist.get(k), wet = this.wet(k);
      const links = SIDES.map(([di, dj]) => this.cells.has(key(i + di, j + dj)) || (i === HEAD[0] && j === HEAD[1] && dj === 1));
      const next = SIDES.find(([di, dj]) => this.dist.get(key(i + di, j + dj)) === d + 1);
      const prev = SIDES.find(([di, dj]) => this.dist.get(key(i + di, j + dj)) === d - 1) ?? [0, 1];
      const flow = next ? yawTo(next[0], next[1]) : yawTo(-prev[0], -prev[1]);
      const piece = (px, pz, yaw, length) => {
        this.put(this.bed, px, y + 0.015, pz, yaw, length, 1, half * 2);
        if (wet) this.put(this.water, px, y + 0.07, pz, yaw, length, 1, half * 2);
      };
      piece(x, z, flow, half * 2);
      SIDES.forEach(([di, dj], n) => {
        const across = yawTo(di, dj);
        if (!links[n]) return this.put(this.bank, x + di * (half + 0.07), y, z + dj * (half + 0.07), across, 0.14, 0.13, half * 2 + 0.28);
        const at = half + arm / 2, out = this.dist.get(key(i + di, j + dj)) > d;
        piece(x + di * at, z + dj * at, out ? across : yawTo(-di, -dj), arm);
        for (const side of [-1, 1]) this.put(this.bank, x + di * at + dj * side * (half + 0.07), y, z + dj * at + di * side * (half + 0.07), across, arm, 0.13, 0.14);
      });
    }
  }

  /** Yaqin egatlarni namlaydi. */
  irrigate() {
    for (const k of this.cells) {
      if (!this.wet(k) || (this.dist.get(k) ?? 0) < OPEN_PART) continue;
      const [i, j] = k.split(",").map(Number);
      for (let di = -REACH; di <= REACH; di++)
        for (let dj = -REACH; dj <= REACH; dj++) {
          const id = key(i + di, j + dj), cell = this.farm.cells.get(id);
          if (!cell?.crop) this.served.delete(id);
          else if (!this.served.has(id)) { this.served.add(id); bump(this.life, "watered"); }
          if (cell && cell.wet <= WET_TIME / 2) this.farm.water(...Farm.centre(cell.i, cell.j));
        }
    }
  }

  update(dt) {
    if (this.open && this.source()) { this.front = Math.min(this.last, this.front + SPEED * dt); this.tail = 0; }
    else if (this.front > 0) {
      // to'g'on yopilsa yoki bosh ariq qurisa, suv boshidan boshlab qurib boradi
      this.tail += SPEED * dt;
      if (this.tail >= this.front) this.front = this.tail = 0;
    }
    const y = height(DAM.x, DAM.z) + (this.open ? 0.5 : 0.15);
    this.gate.position.y += (y - this.gate.position.y) * Math.min(1, dt * 5);

    const shown = `${Math.floor(this.front)}:${Math.floor(this.tail)}:${this.source()}`;
    if (shown !== this.drawn) { this.rebuild(); this.drawn = shown; }
    if ((this.tick -= dt) <= 0) { this.tick = 0.5; this.irrigate(); }
  }
}
