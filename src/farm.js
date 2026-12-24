// Egatlar, ekinlar, orilgan ot va pichan uyumlarining korinishi.
import * as THREE from "three";
import { clay } from "./world.js";
import { CELL, CROPS, Farm } from "./life.js";
import { height, HALF } from "./layout.js";

const LIMIT = 900;
const NEAR = 14; // shundan uzoqdagi tuplar yengil nusxada chiziladi
const up = new THREE.Vector3(0, 1, 0);

function meshOf(model) {
  let mesh;
  model.updateMatrixWorld(true);
  model.traverse((n) => { if (n.isMesh) mesh = n; });
  return mesh;
}

/** Modelning alohida bo'laklaridan (poya, barg) har ikkinchisini qoldiradi; material atributlari o'zgarmaydi. */
function thin(geometry) {
  const at = geometry.attributes.position, index = geometry.index ? [...geometry.index.array] : [...Array(at.count).keys()];
  if (index.length < 1500) return geometry;
  const root = [], seen = new Map();
  const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  const ids = index.map((v) => {
    const key = `${Math.round(at.getX(v) * 500)},${Math.round(at.getY(v) * 500)},${Math.round(at.getZ(v) * 500)}`;
    if (!seen.has(key)) { seen.set(key, root.length); root.push(root.length); }
    return seen.get(key);
  });
  for (let t = 0; t < ids.length; t += 3) for (let k = 1; k < 3; k++) root[find(ids[t + k])] = find(ids[t]);
  const order = new Map(), keep = [];
  for (let t = 0; t < ids.length; t += 3) {
    const part = find(ids[t]);
    if (!order.has(part)) order.set(part, order.size);
    if (order.get(part) % 2 === 0) keep.push(index[t], index[t + 1], index[t + 2]);
  }
  if (order.size < 6) return geometry; // bitta butun shakl: tashlab bo'lmaydi
  const light = geometry.clone();
  light.setIndex(keep);
  return light;
}

export class FarmView {
  /** lift(x, z): shu joyda yer usti qancha baland (shudgor otizlarda). */
  constructor(scene, models, lift) {
    this.lift = lift;
    this.layers = {};
    const make = (key, name, material) => {
      const source = meshOf(models[name]);
      const inst = new THREE.InstancedMesh(source.geometry, material, LIMIT);
      inst.count = 0;
      inst.receiveShadow = true;
      scene.add(inst);
      this.layers[key] = { inst, local: source.matrixWorld };
    };
    make("dry", "egat", clay());
    make("wet", "egat", clay(0xffffff, { bright: 0.5, roughness: 0.6 })); // sug'orilgan tuproq to'qroq
    for (const name of new Set(Object.values(CROPS).flatMap((c) => c.stages))) {
      const material = clay();
      make(name, name, material);
      make(name + "*", name, material);
      this.layers[name + "*"].inst.geometry = thin(this.layers[name].inst.geometry);
    }
    this.focus = new THREE.Vector3(1e9, 0, 0);
    make("weed", "nihol", clay(0xffffff)); // begona o't: ekin orasida to'da-to'da

    this.piles = [];
    this.pileMesh = new THREE.InstancedMesh(meshOf(models.pichan).geometry, clay(), 300);
    this.pileLocal = meshOf(models.pichan).matrixWorld;
    this.pileMesh.count = 0;
    this.pileMesh.frustumCulled = false;
    this.pileMesh.castShadow = this.pileMesh.receiveShadow = true;
    scene.add(this.pileMesh);
  }

  draw(farm, focus) {
    if (focus && Math.hypot(focus.x - this.focus.x, focus.z - this.focus.z) > 4) {
      this.focus.copy(focus);
      farm.dirty = true;
    }
    if (!farm.dirty) return;
    farm.dirty = false;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (const layer of Object.values(this.layers)) layer.inst.count = 0;
    // tint: sog' - oq, so'lgan - sarg'ish, qurigan - qo'ng'ir
    const HEALTHY = new THREE.Color(1, 1, 1), WILT = new THREE.Color(1.9, 1.15, 0.35), DEAD = new THREE.Color(0.85, 0.45, 0.2), WEED = new THREE.Color(0.55, 0.85, 0.35);
    const push = (key, x, y, z, turn, sx, sy, sz, tint = HEALTHY) => {
      const { inst, local } = this.layers[key];
      if (inst.count >= LIMIT) return;
      m.compose(p.set(x, y, z), q.setFromAxisAngle(up, turn), s.set(sx, sy, sz)).multiply(local);
      inst.setColorAt(inst.count, tint);
      inst.setMatrixAt(inst.count++, m);
    };
    for (const cell of farm.cells.values()) {
      const [x, z] = Farm.centre(cell.i, cell.j);
      const y = height(x, z) + this.lift(x, z);
      push(cell.wet > 0 ? "wet" : "dry", x, y, z, 0, CELL / 2, 1, CELL / 2);
      if ((cell.weed ?? 0) > 0.3)
        for (let k = 0; k < 4; k++) {
          const a = cell.i * 3.7 + cell.j * 1.9 + k * 1.7, size = 0.35 + cell.weed * 0.45;
          push("weed", x + Math.sin(a) * 0.45, y + 0.05, z + Math.cos(a * 1.3) * 0.45, a, size, size * 1.5, size, WEED);
        }
      if (!cell.crop) continue;
      const info = CROPS[cell.crop], stage = Farm.stage(cell);
      const name = info.stages[stage];
      const count = stage === 2 || (stage === 1 && cell.crop === "bugdoy") ? info.per : 1;
      const size = stage === 0 ? 0.7 + cell.g : stage === 1 ? 0.75 + cell.g * 0.4 : 1;
      const far = Math.hypot(x - this.focus.x, z - this.focus.z) > NEAR;
      for (let k = 0; k < count; k++) {
        const off = count === 1 ? [0, 0] : [(k - 0.5) * 0.5, (k - 0.5) * 0.34];
        const turn = name === "nihol" || name === "bugdoy_yosh" ? 0 : ((cell.i * 7 + cell.j * 13 + k) % 8) * (HALF / 2);
        const fit = name === "nihol" ? 0.55 : name === "bugdoy_yosh" ? 0.6 : 1;
        // suvsiz yoki sovuq urgan ekin egilib, rangi o'zgaradi
        const droop = cell.dead ? 0.45 : (cell.wilt ?? 0) > 0.35 ? 1 - cell.wilt * 0.35 : 1;
        push(far ? name + "*" : name, x + off[0], y + 0.06, z + off[1], turn, size * fit, size * fit * droop, size * fit, cell.dead ? DEAD : droop < 1 ? WILT : HEALTHY);
      }
    }
    for (const { inst } of Object.values(this.layers)) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere(); // kadrdan tashqaridagi qatlam chizilmaydi
    }
  }

  addPile(x, z, amount) {
    const near = this.piles.find((p) => Math.hypot(p.x - x, p.z - z) < 1);
    if (near) near.n += amount;
    else this.piles.push({ x, z, n: amount });
    this.drawPiles();
  }

  /** Atrofdagi uyumlarni yigib oladi, nechta boganini qaytaradi. */
  gather(x, z, reach) {
    let total = 0;
    this.piles = this.piles.filter((p) => {
      if (Math.hypot(p.x - x, p.z - z) > reach) return true;
      total += p.n;
      return false;
    });
    this.drawPiles();
    return total;
  }

  drawPiles() {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    this.pileMesh.count = Math.min(this.piles.length, 300);
    for (let i = 0; i < this.pileMesh.count; i++) {
      const pile = this.piles[i], k = Math.min(1.5, 0.55 + pile.n * 0.09);
      m.compose(p.set(pile.x, height(pile.x, pile.z), pile.z), q.setFromAxisAngle(up, i * 1.7), s.set(k, k, k)).multiply(this.pileLocal);
      this.pileMesh.setMatrixAt(i, m);
    }
    this.pileMesh.instanceMatrix.needsUpdate = true;
  }
}
