// Derazalar: modeldagi xira "shisha" plastinkalar o'rniga shaffof oyna va ichkarisida ochilib-yopiladigan parda.
// Qo'shnilar pardasini kechqurun yopib, ertalab ochadi; o'z uyingiznikini o'zingiz boshqarasiz.
import * as THREE from "three";
import { HOUSES } from "./houses.js";
import { height } from "./layout.js";
import { paint, Surface } from "./material.js";
import { glass } from "./tabiat.js";

const CELL = 96, REACH = 1.5;
const FABRICS = [0xc4474e, 0xe8d3a8, 0x5d8a72, 0x7a5a94, 0xd9903c, 0x4f77a8, 0xf0ebe0, 0xb4566f];

/** Modeldagi shisha bo'laklarini olib tashlaydi va har birining o'rnini qaytaradi (model koordinatasida). */
export function cutPanes(models) {
  const found = {};
  for (const [name, house] of Object.entries(HOUSES)) {
    const panes = [];
    models[name]?.traverse((node) => {
      if (!node.isMesh || !node.geometry.attributes.surf2) return;
      const { position: p, surf2 } = node.geometry.attributes, index = node.geometry.index?.array;
      if (!index) return;
      const rest = [], glassy = [];
      for (let i = 0; i < index.length; i += 3) {
        const v = index[i];
        // materials.py dagi "shisha": gadir-budurlik 0.07, metall 0.35
        (Math.abs(surf2.getX(v) - 0.07) < 0.005 && Math.abs(surf2.getY(v) - 0.35) < 0.005 ? glassy : rest).push(index[i], index[i + 1], index[i + 2]);
      }
      if (!glassy.length) return;
      node.geometry.setIndex(rest);
      // bir-biriga tegib turgan uchburchaklar - bitta oyna
      const root = new Map();
      const key = (v) => `${Math.round(p.getX(v) * 500)},${Math.round(p.getY(v) * 500)},${Math.round(p.getZ(v) * 500)}`;
      const top = (k) => { while (root.get(k) !== k) { root.set(k, root.get(root.get(k))); k = root.get(k); } return k; };
      for (const v of glassy) if (!root.has(key(v))) root.set(key(v), key(v));
      for (let i = 0; i < glassy.length; i += 3) for (const j of [1, 2]) root.set(top(key(glassy[i + j])), top(key(glassy[i])));
      const boxes = new Map(), point = new THREE.Vector3();
      for (const v of glassy) {
        const k = top(key(v));
        (boxes.get(k) ?? boxes.set(k, new THREE.Box3()).get(k)).expandByPoint(point.fromBufferAttribute(p, v));
      }
      for (const box of boxes.values()) {
        const size = box.getSize(new THREE.Vector3()), at = box.getCenter(new THREE.Vector3());
        const axis = size.x < size.z ? "x" : "z", w = Math.max(size.x, size.z);
        if (w < 0.3 || size.y < 0.3) continue;
        // ichkari tomon: eng yaqin xona (bo'lmasa uyning o'rtasi)
        const gap = (r) => Math.hypot(Math.max(r.x0 - at.x, 0, at.x - r.x1), Math.max(r.z0 - at.z, 0, at.z - r.z1), Math.max(r.y0 - at.y, 0, at.y - r.y1));
        const room = [...house.rooms].sort((a, b) => gap(a) - gap(b))[0];
        const middle = room ? (axis === "x" ? (room.x0 + room.x1) / 2 : (room.z0 + room.z1) / 2) : 0;
        const inward = Math.sign(middle - at[axis]) || 1;
        // parda devorning ichki yuzasidan sal ichkarida turadi
        const face = room ? (inward > 0 ? room[`${axis}0`] : room[`${axis}1`]) : at[axis] + inward * 0.16;
        panes.push({ x: at.x, y: at.y, z: at.z, w, h: size.y, axis, inward, depth: Math.abs(face - at[axis]) + 0.05 });
      }
    });
    found[name] = panes;
  }
  return found;
}

/** Burmali mato bo'lagi: x 0..1 (chetdan o'rtaga), y -0.5..0.5. */
function cloth() {
  const g = new THREE.PlaneGeometry(1, 1, 14, 3).translate(0.5, 0, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, Math.sin(x * Math.PI * 9) * 0.032 * (0.7 + 0.3 * (0.5 - y)));
    if (y < -0.49) p.setY(i, y + Math.abs(Math.sin(x * Math.PI * 4.5)) * 0.025); // etak to'lqini
  }
  g.computeVertexNormals();
  return paint(g, "mato", 0xffffff, 1);
}

export class Windows {
  constructor(scene, map, panes, life) {
    this.life = life;
    life.pardalar ??= {};
    this.list = [];
    let own = 0;
    for (const item of map.items) {
      const list = panes[item.name];
      if (!list) continue;
      const c = Math.cos(item.rot), s = Math.sin(item.rot), k = item.scale ?? 1;
      const ground = height(item.x, item.z) + (item.y ?? 0);
      const seed = Math.abs(Math.round(item.x * 7.3 + item.z * 3.1));
      list.forEach((pane) => {
        const lx = pane.x, lz = pane.z;
        const n = pane.axis === "x" ? [pane.inward, 0] : [0, pane.inward];
        const x = item.x + (lx * c + lz * s) * k, z = item.z + (-lx * s + lz * c) * k;
        const nx = n[0] * c + n[1] * s, nz = -n[0] * s + n[1] * c;
        const mine = item.name === "uy_oila";
        const w = {
          x, y: ground + pane.y * k, z, nx, nz, w: pane.w * k, h: pane.h * k, depth: pane.depth * k,
          yaw: Math.atan2(nx, nz), mine, id: mine ? own++ : -1,
          color: mine ? 0xd9903c : FABRICS[seed % FABRICS.length], late: ((seed + this.list.length) % 9) / 10, // yopish vaqti har uyda biroz boshqacha
        };
        w.open = w.target = mine ? (life.pardalar[w.id] ?? 1) : 1;
        this.list.push(w);
      });
    }
    this.build(scene);
  }

  build(scene) {
    const pane = new THREE.PlaneGeometry(1, 1), fabric = cloth(), rod = paint(new THREE.BoxGeometry(1, 0.035, 0.035), "yogoch", 0x7a5838);
    const see = glass(), curtain = new Surface({ side: THREE.DoubleSide, transparent: true, opacity: 0.93, forceSinglePass: true }), wood = new Surface();
    const cells = new Map();
    for (const w of this.list) {
      const key = `${Math.floor(w.x / CELL)},${Math.floor(w.z / CELL)}`;
      (cells.get(key) ?? cells.set(key, []).get(key)).push(w);
    }
    const make = (geometry, material, count, order = 0) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.renderOrder = order;
      mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    };
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tone = new THREE.Color();
    this.place = (mesh, i, x, y, z, yaw, sx, sy, sz = 1) => mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromAxisAngle(up, yaw), s.set(sx, sy, sz)));
    for (const list of cells.values()) {
      const panes = make(pane, see, list.length, 4), curtains = make(fabric, curtain, list.length * 2, 2), rods = make(rod, wood, list.length);
      list.forEach((w, i) => {
        Object.assign(w, { mesh: curtains, at: i });
        this.place(panes, i, w.x, w.y, w.z, w.yaw, w.w, w.h);
        this.place(rods, i, w.x + w.nx * w.depth, w.y + w.h / 2 + 0.13, w.z + w.nz * w.depth, w.yaw, w.w + 0.36, 1);
        curtains.setColorAt(i * 2, tone.setHex(w.color));
        curtains.setColorAt(i * 2 + 1, tone);
        this.hang(w);
      });
      for (const mesh of [panes, curtains, rods]) mesh.computeBoundingSphere();
    }
  }

  /** Ikki tabaqani hozirgi ochiqlik darajasiga qo'yadi. open 1: ikki chetga yig'ilgan. */
  hang(w) {
    const half = (w.w + 0.22) / 2, width = half * (1.04 - 0.66 * w.open), height_ = w.h + 0.2;
    const tx = w.nz, tz = -w.nx; // deraza bo'ylab yo'nalish
    const x = w.x + w.nx * w.depth, z = w.z + w.nz * w.depth, y = w.y + 0.02;
    this.place(w.mesh, w.at * 2, x - tx * half, y, z - tz * half, w.yaw, width, height_, 1 + w.open);
    this.place(w.mesh, w.at * 2 + 1, x + tx * half, y, z + tz * half, w.yaw + Math.PI, width, height_, 1 + w.open);
    w.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Ichkaridan qo'l yetadigan eng yaqin deraza. */
  near(pos) {
    let best = null, d = REACH;
    for (const w of this.list) {
      const dx = pos.x - w.x, dz = pos.z - w.z;
      if (Math.abs(dx) > REACH || Math.abs(dz) > REACH || w.y < pos.y + 0.2 || w.y > pos.y + 2.6) continue;
      const side = dx * w.nx + dz * w.nz, along = Math.abs(dx * w.nz - dz * w.nx);
      if (side < 0.15 || along > w.w / 2 + 0.35) continue;
      if (side < d) { d = side; best = w; }
    }
    return best;
  }

  toggle(w) {
    w.target = w.target > 0.5 ? 0 : 1;
    if (w.mine) this.life.pardalar[w.id] = w.target;
  }

  update(dt, hour) {
    // qo'shnilar: kech kirsa parda yopiladi, tong otsa ochiladi
    const day = Math.floor(hour * 2);
    if (day !== this.slot) {
      this.slot = day;
      for (const w of this.list) {
        if (w.mine) continue;
        const want = hour >= 6.5 + w.late && hour < 20 + w.late ? 1 : 0;
        if (want !== w.planned) w.target = w.planned = want;
      }
    }
    for (const w of this.list) {
      if (w.open === w.target) continue;
      const step = dt * 1.6;
      w.open = Math.abs(w.target - w.open) <= step ? w.target : w.open + Math.sign(w.target - w.open) * step;
      this.hang(w);
    }
  }
}
