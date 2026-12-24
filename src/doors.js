// Ochiladigan eshiklar. Model fayllariga tegilmaydi: yuklangan uydagi eshik tabaqasi
// uchburchaklari xotirada ajratib olinadi va oshiq-moshiq atrofida aylantiriladi.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { paint } from "./material.js";
import { HOUSES } from "./houses.js";
import { height } from "./layout.js";
import { clay } from "./world.js";

const UP = new THREE.Vector3(0, 1, 0);
const OPEN = (95 * Math.PI) / 180;
const SEEN = 60; // shu masofadan uzoqda eshik chizilmaydi (uy ham sodda shaklga otadi)
const TRIM = 32; // kesaki, tutqich va ilgaklar shu masofagacha chiziladi

// ---------------------------------------------------------------- kesaki, tutqich, ilgak
const cache = new Map();
const once = (key, make) => cache.get(key) ?? cache.set(key, make()).get(key);
const plank = (w, h, d, x, y, z, tint = 0xb89878) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), "taxta", tint);
const iron = (g) => paint(g, "temir", 0x4a4642, 0.5, 0.6);

/** Ichki tomondagi kesaki (ikki yon yog'och, tepa to'sin, ostona). Model tashqi kesakini allaqachon chizadi. */
function frameShape(w, h, depth) {
  return once(`frame|${w}|${h}|${depth.toFixed(2)}`, () => {
    const z = -depth - 0.022; // ichki devor yuzasidan sal chiqib turadi
    const parts = [
      plank(0.09, h + 0.08, 0.045, -w / 2 - 0.045, (h + 0.08) / 2, z, 0xa48466),
      plank(0.09, h + 0.08, 0.045, w / 2 + 0.045, (h + 0.08) / 2, z, 0xa48466),
      plank(w + 0.26, 0.11, 0.055, 0, h + 0.055, z, 0x977759),
      plank(w, 0.035, depth + 0.05, 0, 0.012, -depth / 2 - 0.02, 0x8d7258), // ostona
    ];
    return mergeGeometries(parts);
  });
}

/** Tabaqaning ichki yuzi: ko'ndalang taxtalar, qiya tirgak, temir ilgaklar va halqa tutqich. side: ichki tomon ishorasi. */
function leafShape(len, h, y0, side) {
  return once(`leaf|${len}|${h}|${side}`, () => {
    const z = side * 0.047, parts = [];
    for (const y of [0.24, h - 0.24]) parts.push(plank(len - 0.08, 0.11, 0.028, len / 2, y, z));
    const run = len - 0.12, rise = h - 0.6, brace = new THREE.BoxGeometry(Math.hypot(run, rise), 0.09, 0.022);
    brace.rotateZ(Math.atan2(rise, run)).translate(len / 2, h / 2, side * 0.044);
    parts.push(paint(brace, "taxta", 0xae8e70));
    for (const y of [0.24, h - 0.24]) {
      // oshiq-moshiq: tabaqadagi temir tasma va o'q
      parts.push(iron(new THREE.BoxGeometry(Math.min(0.34, len * 0.55), 0.045, 0.012).translate(Math.min(0.17, len * 0.275) + 0.012, y, side * 0.067)));
      parts.push(iron(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 8).translate(0.004, y, side * 0.052)));
    }
    // tutqich: toshga o'rnatilgan halqa
    parts.push(iron(new THREE.BoxGeometry(0.07, 0.09, 0.012).translate(len - 0.11, 1.06, side * 0.04)));
    parts.push(iron(new THREE.TorusGeometry(0.052, 0.011, 8, 18).translate(len - 0.11, 1.0, side * 0.064)));
    return mergeGeometries(parts).translate(0, y0, 0);
  });
}

/** Qo'sh tabaqa o'rtasidagi yoriqni yopadigan qoplama taxta (tashqi tomonda). */
const batten = (len, h, y0, side) => once(`batten|${len}|${h}|${side}`, () => plank(0.075, h - 0.02, 0.022, len - 0.005, y0 + h / 2, -side * 0.046, 0x977759));

/** Har bir uy modelini devor va eshik tabaqalariga ajratadi. models ichidagi nusxa almashtiriladi. */
export function carveDoors(models) {
  const cut = {};
  for (const [name, house] of Object.entries(HOUSES)) {
    const model = models[name];
    if (!model) continue;
    const leaves = house.doors.flatMap((d) => d.leaves);
    const picked = leaves.map(() => ({ position: [], normal: [], uv: [], surf: [], surf2: [] }));
    // har bir tabaqaning ozgaruvchilari oldindan
    const frames = leaves.map((l) => {
      const turn = l.turn + (l.modelled ?? 0);
      return { l, c: Math.cos(turn), s: Math.sin(turn), edge: l.edge ?? 0.012, turn };
    });
    const inside = ({ l, c, s, edge }, x, y, z) => {
      if (y < l.y0 - 0.006 || y > l.y0 + l.h + 0.006) return false;
      const dx = x - l.x, dz = z - l.z;
      const along = dx * c - dz * s, across = dx * s + dz * c;
      return along >= -edge && along <= l.len + edge && Math.abs(across) <= l.depth;
    };

    const body = new THREE.Group();
    model.updateMatrixWorld(true);
    model.traverse((node) => {
      if (!node.isMesh) return;
      const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
      const p = geometry.attributes.position, n = geometry.attributes.normal;
      const index = geometry.index ? geometry.index.array : Array.from({ length: p.count }, (_, i) => i);
      const rest = [];
      for (let i = 0; i < index.length; i += 3) {
        const tri = [index[i], index[i + 1], index[i + 2]];
        const k = frames.findIndex((f) => tri.every((v) => inside(f, p.getX(v), p.getY(v), p.getZ(v))));
        if (k < 0) { rest.push(...tri); continue; }
        for (const v of tri)
          for (const [key, list] of Object.entries(picked[k])) {
            const from = geometry.attributes[key];
            for (let part = 0; part < from.itemSize; part++) list.push(from.getComponent(v, part));
          }
      }
      geometry.setIndex(rest);
      body.add(new THREE.Mesh(geometry));
    });
    models[name] = body;

    cut[name] = picked.map((data, k) => {
      if (!data.position.length) {
        console.warn(`${name}: ${k}-eshik tabaqasi modeldan topilmadi (model olchami ozgarganmi?)`);
        return null;
      }
      const g = new THREE.BufferGeometry();
      for (const [key, size] of [["position", 3], ["normal", 3], ["uv", 2], ["surf", 4], ["surf2", 3]]) g.setAttribute(key, new THREE.Float32BufferAttribute(data[key], size));
      // oshiq-moshiqni boshlangich nuqtaga, tabaqani +x boylab yotqizamiz
      const { l, turn } = frames[k];
      g.translate(-l.x, 0, -l.z);
      g.rotateY(-turn);
      return g;
    });
  }
  return cut;
}

/** Eshik tekisligidan ichki devor yuzasigacha (uy o'qlarida) yoki null (orqasida xona yo'q). */
function innerDepth(house, spec) {
  const ix = -Math.sin(spec.turn), iz = -Math.cos(spec.turn); // ichkariga
  for (const r of house.rooms) {
    if (Math.abs(spec.y0 - r.y0) > 0.15) continue;
    const along = Math.abs(iz) > 0.5;
    if (along ? spec.x < r.x0 - 0.2 || spec.x > r.x1 + 0.2 : spec.z < r.z0 - 0.2 || spec.z > r.z1 + 0.2) continue;
    const face = along ? (iz < 0 ? r.z1 : r.z0) : ix < 0 ? r.x1 : r.x0;
    const depth = (face - (along ? spec.z : spec.x)) * (along ? iz : ix);
    if (depth > -0.05 && depth < 0.45) return Math.max(0.02, depth);
  }
  return null;
}

export class Doors {
  constructor(scene, cut, items, physics) {
    this.list = [];
    this.houses = [];
    const materials = {};
    const trim = clay();
    for (const item of items) {
      const house = HOUSES[item.name];
      if (!house || !cut[item.name]) continue;
      const ground = height(item.x, item.z) + item.y, k = item.scale;
      const c = Math.cos(item.rot), s = Math.sin(item.rot);
      const at = (x, z) => [item.x + (x * c + z * s) * k, item.z + (-x * s + z * c) * k];
      this.houses.push({ item, ground, c, s, k, rooms: house.rooms, reach: 9 * k });
      materials[item.name] ??= clay();
      let leafAt = 0;
      for (const spec of house.doors) {
        const [x, z] = at(spec.x, spec.z);
        const turn = item.rot + spec.turn;
        const door = {
          x, z, y: ground + spec.y0 * k, width: spec.w * k,
          nx: Math.sin(turn), nz: Math.cos(turn), // tashqi tomonga
          open: !!spec.startsOpen, t: spec.startsOpen ? 1 : 0, side: 1, angle: spec.angle ?? OPEN,
          leaves: [],
        };
        for (const leaf of spec.leaves) {
          const geometry = cut[item.name][leafAt++];
          if (!geometry) continue;
          const mesh = new THREE.Mesh(geometry, materials[item.name]);
          const [hx, hz] = at(leaf.x, leaf.z);
          mesh.position.set(hx, ground, hz);
          mesh.scale.setScalar(k);
          mesh.castShadow = mesh.receiveShadow = true;
          scene.add(mesh);
          // ichki yuz qaysi tomonda: eshik ichkarisiga qaragan yo'nalish tabaqa o'qlarida
          const side = -Math.round(Math.cos(leaf.turn - spec.turn)) || -1;
          const extra = new THREE.Mesh(leafShape(leaf.len, leaf.h, leaf.y0, side), trim);
          extra.receiveShadow = true;
          mesh.add(extra);
          if (spec.leaves.length > 1 && leaf === spec.leaves[0]) mesh.add(new THREE.Mesh(batten(leaf.len, leaf.h, leaf.y0, side), trim));
          const collider = physics.door((leaf.len * k) / 2, (leaf.h * k) / 2, 0.035);
          door.leaves.push({ mesh, collider, hx, hz, turn: item.rot + leaf.turn, swing: leaf.swing, len: leaf.len * k, half: (leaf.len * k) / 2, y: ground + (leaf.y0 + leaf.h / 2) * k });
        }
        // ichki kesaki: eshik tekisligidan xona devorigacha bo'lgan chuqurlik
        const depth = innerDepth(house, spec);
        if (depth !== null) {
          const frame = new THREE.Mesh(frameShape(spec.w, spec.leaves[0].h, depth), trim);
          frame.position.set(x, door.y, z);
          frame.rotation.y = turn;
          frame.scale.setScalar(k);
          frame.receiveShadow = true;
          scene.add(frame);
          door.frame = frame;
        }
        this.place(door);
        this.list.push(door);
      }
    }
  }

  /** Ochilganda devor, ustun yoki jihozga kirib ketmasin: har ikki tomonga eng katta bo'sh burchakni topadi. */
  fit(obstacles) {
    const close = (door, o) => Math.abs(o.x - door.x) < 8 && Math.abs(o.z - door.z) < 8 && o.flag !== "keep" && o.flag !== "cam";
    const inside = (o, x, y, z) => {
      if (y < o.base || y > o.base + o.h) return false;
      const dx = x - o.x, dz = z - o.z;
      if (o.r !== undefined) return Math.hypot(dx, dz) < o.r - 0.01;
      const c = Math.cos(o.rot), s = Math.sin(o.rot);
      return Math.abs(dx * c - dz * s) < o.hw - 0.025 && Math.abs(dx * s + dz * c) < o.hd - 0.025;
    };
    let limited = 0;
    for (const door of this.list) {
      const near = obstacles.filter((o) => close(door, o));
      door.limit = {};
      for (const side of [1, -1]) {
        let free = 0;
        for (let a = 0.09; a <= door.angle + 0.001; a += 0.087) {
          const hit = door.leaves.some((leaf) => {
            const turn = leaf.turn + leaf.swing * side * a, c = Math.cos(turn), s = Math.sin(turn);
            for (let r = 0.18; r <= leaf.len; r += 0.12)
              for (const y of [door.y + 0.3, door.y + 1.1, door.y + 1.7])
                if (near.some((o) => inside(o, leaf.hx + c * r, y, leaf.hz - s * r))) return true;
            return false;
          });
          if (hit) break;
          free = a;
        }
        door.limit[side] = Math.min(door.angle, free);
        if (free < door.angle - 0.1) limited++;
      }
    }
    return limited;
  }

  place(door) {
    const q = new THREE.Quaternion(), angle = door.limit?.[door.side] ?? door.angle;
    for (const leaf of door.leaves) {
      const turn = leaf.turn + leaf.swing * door.side * angle * door.t;
      leaf.mesh.rotation.y = turn;
      q.setFromAxisAngle(UP, turn);
      leaf.collider.set(leaf.hx + Math.cos(turn) * leaf.half, leaf.y, leaf.hz - Math.sin(turn) * leaf.half, q);
    }
  }

  /** Yaqindagi eshik (balandlik ham hisobga olinadi: ikki qavatli uy). */
  nearest(pos, reach = 1.35) {
    let best = null, d = reach;
    for (const door of this.list) {
      if (Math.abs(pos.y - door.y) > 1.1) continue;
      const k = Math.hypot(pos.x - door.x, pos.z - door.z);
      if (k < d) { d = k; best = door; }
    }
    return best;
  }

  /** Ochadi yoki yopadi. Eshik doim odamdan nariga ochiladi. false: yopishga joy yoq. */
  toggle(door, pos, force = false) {
    if (door.locked && !force && !door.open) return false; // ichkaridan ilingan
    this.creak?.(door);
    const along = (pos.x - door.x) * door.nx + (pos.z - door.z) * door.nz;
    if (door.open) {
      const across = Math.abs((pos.x - door.x) * door.nz - (pos.z - door.z) * door.nx);
      if (Math.abs(along) < 0.42 && across < door.width / 2 + 0.3) return false;
      door.open = false;
    } else {
      door.open = true;
      door.side = along < 0 ? -1 : 1;
      // odamdan nariga ochilganda devor yoki jihozga tiralsa, ikkinchi tomonga ochiladi
      if ((door.limit?.[door.side] ?? door.angle) < 1.2 && (door.limit?.[-door.side] ?? 0) > door.limit[door.side] + 0.2) door.side = -door.side;
    }
    return true;
  }

  /** Oyinchi qaysi xonada: {house, room} yoki null. */
  roomAt(pos) {
    for (const house of this.houses) {
      const { item } = house;
      const dx = pos.x - item.x, dz = pos.z - item.z;
      if (Math.abs(dx) > house.reach || Math.abs(dz) > house.reach) continue;
      const x = (dx * house.c - dz * house.s) / house.k, z = (dx * house.s + dz * house.c) / house.k;
      const y = (pos.y - house.ground) / house.k;
      for (const room of house.rooms)
        if (x > room.x0 - 0.05 && x < room.x1 + 0.05 && z > room.z0 - 0.05 && z < room.z1 + 0.05 && y > room.y0 - 0.25 && y < room.y1) return { house, room };
    }
    return null;
  }

  /** Kamerani xona ichida ushlab turadi (margin: devordan masofa). */
  clampToRoom({ house, room }, point, margin = 0.18) {
    const { item, c, s, k, ground } = house;
    const dx = point.x - item.x, dz = point.z - item.z;
    const x = THREE.MathUtils.clamp((dx * c - dz * s) / k, room.x0 + margin, room.x1 - margin);
    const z = THREE.MathUtils.clamp((dx * s + dz * c) / k, room.z0 + margin, room.z1 - margin);
    point.x = item.x + (x * c + z * s) * k;
    point.z = item.z + (-x * s + z * c) * k;
    point.y = Math.min(point.y, ground + (room.y1 - 0.16) * k);
    return ground + (room.y1 - 0.16) * k;
  }

  update(dt, focus, eye = focus) {
    for (const door of this.list) {
      const d = Math.min(Math.hypot(focus.x - door.x, focus.z - door.z), Math.hypot(eye.x - door.x, eye.z - door.z));
      for (const leaf of door.leaves) {
        leaf.mesh.visible = d < SEEN;
        for (const child of leaf.mesh.children) child.visible = d < TRIM;
      }
      if (door.frame) door.frame.visible = d < TRIM;
      const want = door.open ? 1 : 0;
      if (door.t === want) continue;
      // eshik ~0.6 soniyada ochiladi
      door.t = THREE.MathUtils.clamp(door.t + Math.sign(want - door.t) * dt * 1.7, 0, 1);
      this.place(door);
    }
  }
}
