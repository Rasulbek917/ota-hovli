// Sug'orish suvi: bosh hovuzdan ariqlar bo'ylab oqadi, darvozalar bilan boshqariladi, dala va egatlarni sug'oradi.
// Shu yerda suvga tushish ham: chuqurlik, sachrash va to'lqin halqalari.
import * as THREE from "three";
import { height } from "./layout.js";
import { Farm, WET_TIME } from "./life.js";
import { paint, Surface } from "./material.js";
import { ANHOR, anhorX, HOVUZ, KOL, skyColor, water as pondWater, wind } from "./tabiat.js";
import { KANAL, MANBA, nearestChannel, pointAt } from "./suvtarmogi.js";

const SPEED = 7; // suv old qismi bir soniyada yuradigan yo'l (m)
const STEP = 2;
const FARM_REACH = 3.6; // ariqdan shuncha naridagi egat namlanadi

const halfWater = (e) => 0.29 * e.scale;
const levelOf = (e) => 0.1 * e.scale;
const smooth = THREE.MathUtils.smoothstep;

/** Oqayotgan suv: to'lqin va ko'pik chiziqlari oqim tomonga suriladi. uTail..uFront oralig'i ho'l. */
function flowing() {
  const uniforms = { uFront: { value: 0 }, uTail: { value: 0 }, uLength: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({ color: 0x3f7f78, roughness: 0.14, metalness: 0.1, transparent: true, opacity: 0.84, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uWind: wind, uSky: skyColor });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aFlow;\nvarying vec4 vFlow;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvFlow = aFlow;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uWind, uFront, uTail, uLength;\nuniform vec3 uSky;\nvarying vec4 vFlow;")
      // aFlow: x - boshidan masofa, y - eniga (-1..1), zw - oqim yo'nalishi
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nfloat s = vFlow.x, v = vFlow.y;\nif (s > uFront || s < uTail) discard;")
      .replace("#include <normal_fragment_maps>", `
        vec2 dir = normalize(vFlow.zw), side = vec2(-dir.y, dir.x);
        float t = uWind;
        float a = cos(s * 4.1 - t * 6.0 + sin(v * 3.0 + s * 0.7)) * 0.085 + cos(s * 9.3 - t * 11.0 + v * 4.0) * 0.045;
        float b = cos(v * 7.0 + s * 2.2 - t * 3.4) * 0.05;
        vec2 slope = (dir * a + side * b) * clamp(1.0 - length(vViewPosition) / 120.0, 0.2, 1.0);
        normal = normalize((viewMatrix * vec4(normalize(vec3(-slope.x, 1.0, -slope.y)), 0.0)).xyz);`)
      .replace("#include <opaque_fragment>", `
        float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight = mix(outgoingLight, uSky * (0.9 + 1.8 * a), 0.12 + fres * 0.7);
        // oqim bilan suzib borayotgan yorug'lik chiziqlari, chetdagi va old qismidagi ko'pik
        float streak = smoothstep(0.55, 0.95, sin(s * 2.3 - t * 4.6 + sin(v * 8.0) * 1.6) * sin(s * 0.83 - t * 1.7 + v * 11.0));
        float foam = smoothstep(0.82, 1.0, abs(v)) * 0.25 + (uFront < uLength ? smoothstep(uFront - 1.2, uFront, s) : 0.0);
        outgoingLight += uSky * streak * 0.22 + vec3(foam * 0.55);
        diffuseColor.a = clamp(diffuseColor.a + fres * 0.14 + streak * 0.1 + foam, 0.0, 0.96);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => "oqim";
  return { material, uniforms };
}

/** Ariq bo'ylab yerga yopishgan tasma. profile: [eni bo'yicha (-1..1 yoki metr), balandlik]. */
function band(e, from, to, profile, step = STEP) {
  const stops = [];
  for (let d = from; d < to; d += step) stops.push(d);
  stops.push(to);
  for (const d of e.dist) if (d > from && d < to) stops.push(d);
  stops.sort((a, b) => a - b);
  const pos = [], flow = [], index = [], n = profile.length;
  stops.forEach((d) => {
    const p = pointAt(e, d);
    profile.forEach(([off, lift, v]) => {
      const x = p.x - p.dz * off, z = p.z + p.dx * off;
      pos.push(x, height(p.x, p.z) + lift, z);
      flow.push(d, v ?? 0, p.dx, p.dz);
    });
  });
  for (let i = 0; i < stops.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
      index.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aFlow", new THREE.Float32BufferAttribute(flow, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Sachragan tomchilar va suv yuzidagi halqalar. */
class Splashes {
  constructor(scene) {
    const make = (geometry, material, count) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < count; i++) mesh.setMatrixAt(i, zero);
      scene.add(mesh);
      return mesh;
    };
    this.drops = make(new THREE.IcosahedronGeometry(0.015, 0), new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.8, depthWrite: false }), 220);
    this.rings = make(new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8f7ff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }), 48);
    this.drop = Array.from({ length: 220 }, () => null);
    this.ring = Array.from({ length: 48 }, () => null);
    this.nextDrop = this.nextRing = 0;
    this.m = new THREE.Matrix4();
  }

  burst(x, y, z, count, power = 1) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, out = (0.3 + Math.random()) * power * 0.8;
      this.drop[this.nextDrop] = { x: x + Math.cos(a) * 0.1, y, z: z + Math.sin(a) * 0.1, vx: Math.cos(a) * out, vy: (1.1 + Math.random() * 1.6) * power, vz: Math.sin(a) * out, floor: y, size: 0.6 + Math.random() * 1.1 };
      this.nextDrop = (this.nextDrop + 1) % this.drop.length;
    }
  }

  ripple(x, y, z, size = 0.55, life = 0.9) {
    this.ring[this.nextRing] = { x, y: y + 0.012, z, size, life, t: 0 };
    this.nextRing = (this.nextRing + 1) % this.ring.length;
  }

  update(dt) {
    let moved = false;
    this.drop.forEach((d, i) => {
      if (!d) return;
      moved = true;
      d.vy -= 9.8 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < d.floor && d.vy < 0) {
        this.drop[i] = null;
        this.drops.setMatrixAt(i, this.m.makeScale(0, 0, 0));
      } else this.drops.setMatrixAt(i, this.m.makeScale(d.size, d.size * 1.5, d.size).setPosition(d.x, d.y, d.z));
    });
    if (moved) this.drops.instanceMatrix.needsUpdate = true;
    moved = false;
    this.ring.forEach((r, i) => {
      if (!r) return;
      moved = true;
      r.t += dt;
      const k = r.t / r.life;
      if (k >= 1) {
        this.ring[i] = null;
        this.rings.setMatrixAt(i, this.m.makeScale(0, 0, 0));
      } else {
        const s = 0.08 + r.size * Math.sqrt(k);
        this.rings.setMatrixAt(i, this.m.makeScale(s, 1, s).setPosition(r.x, r.y, r.z));
      }
    });
    if (moved) this.rings.instanceMatrix.needsUpdate = true;
  }
}

export class Water {
  /** fields: map dagi katta otizlar; moisten(field, k): otiz rangini namligiga qarab o'zgartiradi. */
  constructor(scene, fields, life, farm, moisten) {
    this.life = life;
    this.farm = farm;
    this.moisten = moisten;
    life.suv ??= { closed: [] };
    this.shut = new Set(life.suv.closed);
    this.state = KANAL.map(() => ({ front: 0, tail: 0 }));
    // o'yin boshlanganda ochiq ariqlarda suv allaqachon oqib turadi
    KANAL.forEach((e, n) => { if (this.fed(n)) this.state[n].front = e.len; });
    this.splash = new Splashes(scene);
    this.tick = 0;
    this.spray = 0;
    this.buildChannels(scene);
    this.buildGates(scene);
    this.buildSource(scene);
    this.fields = fields.map((field) => {
      const at = nearestChannel(field.x, field.z - 17.5, 1.5);
      return at && { field, at, wet: 0, shown: -1 };
    }).filter(Boolean);
    this.moistenAll(1e3);
  }

  buildChannels(scene) {
    const bed = new THREE.MeshStandardMaterial({ color: 0x46331f, roughness: 1 });
    const soil = new Surface({ side: THREE.DoubleSide });
    const add = (geometry, material, order = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      mesh.renderOrder = order;
      scene.add(mesh);
      return mesh;
    };
    this.look = KANAL.map((e) => {
      const w = halfWater(e), y = levelOf(e);
      add(band(e, 0, e.len, [[-w - 0.05, 0.014], [w + 0.05, 0.014]]), bed);
      const { material, uniforms } = flowing();
      uniforms.uLength.value = e.len;
      add(band(e, 0, e.len, [[-w, y, -1], [-w * 0.5, y + 0.004, -0.5], [0, y + 0.006, 0], [w * 0.5, y + 0.004, 0.5], [w, y, 1]], e.len > 300 ? 4 : STEP), material, 2);
      return uniforms;
    });
    // tog' etagidagi qiya qismda uvatlar yerga yopishtirib chiziladi
    const e = KANAL[0];
    let flat = 0;
    while (flat < e.len && height(pointAt(e, flat).x, pointAt(e, flat).z) > 0.03) flat += 1;
    if (flat > 0) {
      const w = halfWater(e), y = levelOf(e);
      for (const s of [-1, 1])
        add(paint(band(e, 0, flat + 1, [[s * (w - 0.04), 0], [s * (w + 0.1), y + 0.17], [s * (w + 0.24), y + 0.17], [s * (w + 0.55), -0.05]], 1), "tuproq", 0xd2b48c), soil);
    }
  }

  buildGates(scene) {
    const list = KANAL.map((e, n) => ({ e, n })).filter(({ e }) => e.gate);
    const wood = new Surface(), iron = new THREE.MeshStandardMaterial({ color: 0x4a4f55, roughness: 0.55, metalness: 0.4 });
    const make = (geometry, material, count) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    };
    const box = paint(new THREE.BoxGeometry(1, 1, 1), "taxta", 0xb08a5e);
    const posts = make(box, wood, list.length * 2), beams = make(box, wood, list.length);
    this.boards = make(box, wood, list.length);
    this.wheels = make(new THREE.TorusGeometry(0.13, 0.022, 6, 18).rotateX(Math.PI / 2), iron, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    this.place = (mesh, i, x, y, z, yaw, sx, sy, sz) => {
      mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromAxisAngle(up, yaw), s.set(sx, sy, sz)));
      mesh.instanceMatrix.needsUpdate = true;
    };
    this.gates = list.map(({ e, n }, i) => {
      const at = pointAt(e, e.back), yaw = Math.atan2(at.dx, at.dz), w = halfWater(e) + 0.08, y = height(at.x, at.z);
      const tall = 0.62 * Math.max(1, e.scale * 0.85);
      for (const side of [-1, 1]) this.place(posts, i * 2 + (side > 0), at.x - at.dz * w * side, y + tall / 2, at.z + at.dx * w * side, yaw, 0.11, tall, 0.11);
      this.place(beams, i, at.x, y + tall, at.z, yaw, w * 2 + 0.2, 0.09, 0.12);
      const gate = { n, i, x: at.x, y, z: at.z, yaw, w, tall, name: e.gate, lift: this.shut.has(n) ? 0 : 1 };
      this.hang(gate);
      return gate;
    });
  }

  /** Taxta: pastda - ariq to'silgan, yuqorida - ochiq. */
  hang(g) {
    const e = KANAL[g.n], h = levelOf(e) + 0.12, y = g.y + h / 2 + g.lift * (g.tall - h - 0.04);
    this.place(this.boards, g.i, g.x, y, g.z, g.yaw, g.w * 2 - 0.1, h, 0.07);
    this.place(this.wheels, g.i, g.x, g.y + g.tall + 0.1, g.z, g.lift * 6, 1, 1, 1);
  }

  /** Bosh hovuz: tog' etagidagi tosh havza, unga qoyadan buloq quyiladi, janub tomonidan ariqqa tushadi. */
  buildSource(scene) {
    const { x, z } = MANBA, base = height(x, z), top = base + 0.75, level = base + 0.55, half = 3;
    const stone = new Surface();
    const add = (geometry, material, px, py, pz, order = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(px, py, pz);
      mesh.castShadow = order === 0;
      mesh.receiveShadow = true;
      mesh.renderOrder = order;
      scene.add(mesh);
      return mesh;
    };
    this.solids = [];
    const wall = (cx, cz, w, d, high = top) => {
      const low = Math.min(height(cx - w / 2, cz - d / 2), height(cx + w / 2, cz + d / 2), height(cx - w / 2, cz + d / 2)) - 0.3;
      add(paint(new THREE.BoxGeometry(w, high - low, d), "tosh", 0xd8cfc0), stone, cx, (high + low) / 2, cz);
      this.solids.push({ x: cx, z: cz, base: low, hw: w / 2, hd: d / 2, rot: 0, h: high - low, item: { name: "hovuz_devori" } });
    };
    wall(x - half, z, 0.45, half * 2 + 0.45);
    wall(x + half, z, 0.45, half * 2 + 0.45);
    wall(x, z - half, half * 2, 0.45);
    // janubiy devorda ariqqa chiqish yorig'i
    wall(x - 1.85, z + half, 2.3, 0.45);
    wall(x + 1.85, z + half, 2.3, 0.45);
    add(new THREE.PlaneGeometry(half * 2, half * 2).rotateX(-Math.PI / 2), pondWater({ color: 0x3b7a74, opacity: 0.86 }), x, level, z, 2);
    // hovuzdan ariqqa sharshara bo'lib tushadigan suv
    const e = KANAL[0], from = z + half - 0.05, to = z + half + 1.5, end = height(x, to) + levelOf(e);
    const chute = new THREE.PlaneGeometry(1.36, 1, 1, 8).rotateX(-Math.PI / 2);
    const cp = chute.attributes.position, flow = [];
    for (let i = 0; i < cp.count; i++) {
      const k = cp.getZ(i) + 0.5;
      cp.setXYZ(i, x + cp.getX(i), level + (end - level) * k * k, from + (to - from) * k);
      flow.push(k * 6, cp.getX(i) < x ? -0.8 : 0.8, 0, 1);
    }
    chute.setAttribute("aFlow", new THREE.Float32BufferAttribute(flow, 4));
    chute.computeVertexNormals();
    const fall = flowing();
    fall.uniforms.uFront.value = 100;
    fall.uniforms.uLength.value = 6;
    this.fall = add(chute, fall.material, 0, 0, 0, 3);
    this.fall.position.set(0, 0, 0);
    this.foot = { x, y: end, z: to };
    // buloq chiqadigan qoyalar
    const rock = new THREE.IcosahedronGeometry(1, 1);
    for (const [dx, dy, dz, r] of [[0, 0.5, -3.9, 1.3], [-1.5, 0.2, -3.7, 0.9], [1.6, 0.25, -3.8, 1], [0.7, 1.3, -4.3, 0.8], [-0.8, 1.1, -4.4, 0.75]]) {
      const mesh = add(paint(rock.clone(), "tosh", 0xb9ad9c), stone, x + dx, base + dy, z + dz);
      mesh.scale.set(r, r * 0.8, r * 0.85);
      mesh.rotation.set(dx, dz, dy);
    }
    this.spring = { x, y: level, z: z - half + 0.45 };
    const jet = add(new THREE.CylinderGeometry(0.09, 0.2, 0.85, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xcdeeff, transparent: true, opacity: 0.6, depthWrite: false }), x, level + 0.4, z - half + 0.33, 3);
    jet.rotation.x = 0.3;
    this.jet = jet;
  }

  // ---------------------------------------------------------------- oqim
  /** Ariqqa hozir yuqoridan suv kirayaptimi. */
  fed(n) {
    const e = KANAL[n];
    if (this.shut.has(n)) return false;
    if (e.parent === null) return true;
    return this.wetAt(e.parent, e.at - 0.01);
  }

  wetAt(n, s) {
    const w = this.state[n];
    return w.front > 0 && s <= w.front + 1e-3 && s >= w.tail;
  }

  /** (x, z) dan reach masofada suvli ariq bormi. */
  wetNear(x, z, reach = 1.5) {
    const at = nearestChannel(x, z, reach);
    return !!at && this.wetAt(at.n, at.s);
  }

  gateNear(pos, reach = 1.9) {
    let best = null, d = reach;
    for (const g of this.gates) {
      const gap = Math.hypot(pos.x - g.x, pos.z - g.z);
      if (gap < d) { d = gap; best = g; }
    }
    return best;
  }

  isOpen(g) { return !this.shut.has(g.n); }

  /** Yuqoridan suv kelyaptimi (yopiq darvoza oldida suv turibdimi). */
  supplied(g) {
    const e = KANAL[g.n];
    return e.parent === null || this.wetAt(e.parent, e.at - 0.01);
  }

  toggle(g) {
    if (this.shut.has(g.n)) this.shut.delete(g.n);
    else this.shut.add(g.n);
    this.life.suv.closed = [...this.shut];
    this.splash.burst(g.x, g.y + levelOf(KANAL[g.n]), g.z, 18, 0.7);
  }

  // ---------------------------------------------------------------- suvga tushish
  /** Shu nuqtadagi suv: {depth: chuqurlik, level: suv yuzasining balandligi}; suv bo'lmasa null. */
  depthAt(pos, canal) {
    const { x, z } = pos, ground = height(x, z);
    if (pos.y - ground > 0.16) return null; // ko'prik yoki pol ustida
    if (Math.abs(x - HOVUZ.x) < HOVUZ.r && Math.abs(z - HOVUZ.z) < HOVUZ.r) {
      const inside = HOVUZ.r - Math.hypot(x - HOVUZ.x, z - HOVUZ.z);
      if (inside > 0) return { depth: 0.25 + 0.5 * smooth(inside, 0, 1.2), level: ground + 0.3 };
    }
    const lake = 1 - Math.hypot((x - KOL.x) / KOL.rx, (z - KOL.z) / KOL.rz);
    if (lake > 0) return { depth: 0.1 + 1.05 * smooth(lake, 0, 0.45), level: ground + 0.048 };
    if (z > ANHOR.z0 && z < ANHOR.z1 && !(Math.abs(z - ANHOR.bridge) < 2.1 && Math.abs(x - anhorX(ANHOR.bridge)) < 7)) {
      const inside = ANHOR.half - Math.abs(x - anhorX(z));
      if (inside > 0) return { depth: 0.1 + 1.1 * smooth(inside, 0, 2.4), level: ground + 0.045 };
    }
    const at = nearestChannel(x, z, 1);
    if (at) {
      const e = KANAL[at.n];
      if (at.d < halfWater(e) + 0.04 && this.wetAt(at.n, at.s)) return { depth: e.depth, level: ground + levelOf(e) };
    }
    if (canal) {
      const [i, j] = Farm.index(x, z), [cx, cz] = Farm.centre(i, j);
      if (canal.wet(`${i},${j}`) && Math.abs(x - cx) < 0.5 && Math.abs(z - cz) < 0.5) return { depth: 0.1, level: ground + 0.07 };
    }
    return null;
  }

  /** Suv shildirashi qanchalik eshitiladi (0..1). */
  loudness(x, z) {
    const near = nearestChannel(x, z, 14);
    let level = near && this.wetAt(near.n, near.s) ? (1 - near.d / 14) * (0.45 + 0.3 * KANAL[near.n].scale) : 0;
    const spring = Math.hypot(x - MANBA.x, z - MANBA.z);
    if (spring < 30) level = Math.max(level, 1.2 * (1 - spring / 30));
    return Math.min(1, level);
  }

  // ---------------------------------------------------------------- sug'orish
  irrigate() {
    for (const cell of this.farm.cells.values()) {
      if (cell.wet > WET_TIME / 2) continue;
      const [x, z] = Farm.centre(cell.i, cell.j);
      if (this.wetNear(x, z, FARM_REACH)) this.farm.water(x, z);
    }
  }

  moistenAll(dt) {
    for (const f of this.fields) {
      const wet = this.wetAt(f.at.n, f.at.s);
      f.wet = THREE.MathUtils.clamp(f.wet + (wet ? dt / 8 : -dt / 60), 0, 1);
      if (Math.abs(f.wet - f.shown) < 0.06 && !(f.wet !== f.shown && (f.wet === 0 || f.wet === 1))) continue;
      f.shown = f.wet;
      this.moisten(f.field, f.wet);
    }
  }

  update(dt, ear) {
    KANAL.forEach((e, n) => {
      const w = this.state[n];
      if (this.fed(n)) {
        w.tail = 0;
        w.front = Math.min(e.len, w.front + SPEED * dt);
      } else if (w.front > 0) {
        // yuqoridan yopilsa suv boshidan boshlab oqib ketadi
        w.tail += SPEED * dt;
        if (w.tail >= w.front) w.front = w.tail = 0;
      }
      this.look[n].uFront.value = w.front;
      this.look[n].uTail.value = w.tail;
    });
    for (const g of this.gates) {
      const want = this.shut.has(g.n) ? 0 : 1;
      if (g.lift === want) continue;
      g.lift = Math.abs(want - g.lift) <= dt * 1.4 ? want : g.lift + Math.sign(want - g.lift) * dt * 1.4;
      this.hang(g);
    }
    const running = !this.shut.has(0);
    this.fall.visible = running; // buloq doim qaynab turadi, sharshara darvozaga bog'liq
    this.jet.scale.set(1, 0.9 + Math.sin(wind.value * 9) * 0.1, 1);
    if ((this.spray -= dt) < 0 && Math.hypot(ear.x - MANBA.x, ear.z - MANBA.z) < 90) {
      this.spray = 0.09;
      if (running) this.splash.burst(this.foot.x, this.foot.y, this.foot.z, 3, 0.7);
      this.splash.burst(this.spring.x, this.spring.y, this.spring.z, 2, 0.55);
      if (Math.random() < 0.5) this.splash.ripple(this.spring.x + (Math.random() - 0.5), this.spring.y, this.spring.z + Math.random(), 1.2, 1.6);
    }
    this.splash.update(dt);
    if ((this.tick -= dt) <= 0) {
      this.tick = 0.5;
      this.irrigate();
      this.moistenAll(0.5);
    }
  }
}
