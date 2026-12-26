// Uzoqdagi odam va hayvonlar soddaroq shaklda chiziladi (yaqinda to'liq shakl qoladi).
// Soddalashtirish: qirralarni birma-bir yig'ish (quadric xatolik bo'yicha). Yangi uchlar yaratilmaydi —
// faqat indeks qisqaradi, shuning uchun suyaklar, tekstura koordinatalari va xotira o'zgarmaydi.
import * as THREE from "three";

const HEAVY = 2500; // shundan ko'p uchburchakli shakllargina soddalashtiriladi
const LEVELS = [{ from: 0, keep: 1 }, { from: 11, keep: 0.42 }, { from: 27, keep: 0.14 }]; // masofa (m) va qoladigan ulush

const triangles = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const centre = new THREE.Vector3();

/** Ko'zdan shaklning eng yaqin chetigacha. Suyakli modelda turgan joyi olinadi. */
function distance(mesh, eye) {
  if (mesh.isSkinnedMesh) return centre.setFromMatrixPosition(mesh.matrixWorld).distanceTo(eye);
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  const { center, radius } = mesh.geometry.boundingSphere;
  return centre.copy(center).applyMatrix4(mesh.matrixWorld).distanceTo(eye) - radius * mesh.matrixWorld.getMaxScaleOnAxis();
}

/** Qadamlab ishlaydi (generator): telefonda kadr qotib qolmasin. Natija - indeks massivi. */
function* collapse(geometry, targets) {
  const pos = geometry.attributes.position, uv = geometry.attributes.uv;
  const count = geometry.index ? geometry.index.count : pos.count;
  const source = geometry.index ? geometry.index.array : null;
  geometry.computeBoundingBox();
  const step = geometry.boundingBox.getSize(new THREE.Vector3()).length() * 1e-5 || 1e-5;

  // bir nuqtadagi uchlar birlashtiriladi (point); teksturasi ham bir xil bo'lsa bitta "uch" (wedge)
  const points = new Map(), wedges = new Map();
  const pointOf = new Int32Array(pos.count), wedgeOf = new Int32Array(pos.count);
  const xyz = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${Math.round(x / step)},${Math.round(y / step)},${Math.round(z / step)}`;
    let p = points.get(key);
    if (p === undefined) { points.set(key, (p = xyz.length / 3)); xyz.push(x, y, z); }
    pointOf[i] = p;
    const full = uv ? `${p},${Math.round(uv.getX(i) * 4096)},${Math.round(uv.getY(i) * 4096)}` : String(p);
    let w = wedges.get(full);
    if (w === undefined) wedges.set(full, (w = i));
    wedgeOf[i] = w;
  }
  const n = xyz.length / 3;

  const corners = [], around = Array.from({ length: n }, () => new Set());
  for (let i = 0; i + 2 < count; i += 3) {
    const a = wedgeOf[source ? source[i] : i], b = wedgeOf[source ? source[i + 1] : i + 1], c = wedgeOf[source ? source[i + 2] : i + 2];
    const pa = pointOf[a], pb = pointOf[b], pc = pointOf[c];
    if (pa === pb || pb === pc || pa === pc) continue;
    const t = corners.length / 3;
    corners.push(a, b, c);
    around[pa].add(t); around[pb].add(t); around[pc].add(t);
  }
  let alive = corners.length / 3;
  const dead = new Uint8Array(alive);

  const Q = new Float64Array(n * 10);
  const plane = (p, a, b, c, d, w) => {
    const q = p * 10;
    Q[q] += w * a * a; Q[q + 1] += w * a * b; Q[q + 2] += w * a * c; Q[q + 3] += w * a * d;
    Q[q + 4] += w * b * b; Q[q + 5] += w * b * c; Q[q + 6] += w * b * d;
    Q[q + 7] += w * c * c; Q[q + 8] += w * c * d; Q[q + 9] += w * d * d;
  };
  const normal = (i, j, k, out) => {
    const ux = xyz[j * 3] - xyz[i * 3], uy = xyz[j * 3 + 1] - xyz[i * 3 + 1], uz = xyz[j * 3 + 2] - xyz[i * 3 + 2];
    const vx = xyz[k * 3] - xyz[i * 3], vy = xyz[k * 3 + 1] - xyz[i * 3 + 1], vz = xyz[k * 3 + 2] - xyz[i * 3 + 2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx;
    return Math.hypot(out[0], out[1], out[2]);
  };
  const N = [0, 0, 0], M = [0, 0, 0];
  const edges = new Map(); // qirra -> nechta uchburchakda (1 bo'lsa chekka)
  for (let t = 0; t < alive; t++) {
    const p = [pointOf[corners[t * 3]], pointOf[corners[t * 3 + 1]], pointOf[corners[t * 3 + 2]]];
    const len = normal(p[0], p[1], p[2], N);
    if (!len) continue;
    const a = N[0] / len, b = N[1] / len, c = N[2] / len;
    const d = -(a * xyz[p[0] * 3] + b * xyz[p[0] * 3 + 1] + c * xyz[p[0] * 3 + 2]);
    for (let k = 0; k < 3; k++) {
      plane(p[k], a, b, c, d, len);
      const u = p[k], v = p[(k + 1) % 3], key = u < v ? u * n + v : v * n + u;
      const found = edges.get(key);
      if (found) found.n++;
      else edges.set(key, { n: 1, u, v, a, b, c });
    }
  }
  for (const e of edges.values()) {
    if (e.n !== 1) continue;
    // chekka qirra bo'ylab tik devor: ochiq joylar (yeng, etak) kemirilib ketmaydi
    const ex = xyz[e.v * 3] - xyz[e.u * 3], ey = xyz[e.v * 3 + 1] - xyz[e.u * 3 + 1], ez = xyz[e.v * 3 + 2] - xyz[e.u * 3 + 2];
    let a = ey * e.c - ez * e.b, b = ez * e.a - ex * e.c, c = ex * e.b - ey * e.a;
    const len = Math.hypot(a, b, c);
    if (!len) continue;
    a /= len; b /= len; c /= len;
    const d = -(a * xyz[e.u * 3] + b * xyz[e.u * 3 + 1] + c * xyz[e.u * 3 + 2]);
    const w = (ex * ex + ey * ey + ez * ez) * 4;
    plane(e.u, a, b, c, d, w);
    plane(e.v, a, b, c, d, w);
  }
  yield;

  const cost = (from, to) => {
    const x = xyz[to * 3], y = xyz[to * 3 + 1], z = xyz[to * 3 + 2];
    let sum = 0;
    for (const q of [from * 10, to * 10]) {
      sum += Q[q] * x * x + 2 * Q[q + 1] * x * y + 2 * Q[q + 2] * x * z + 2 * Q[q + 3] * x
        + Q[q + 4] * y * y + 2 * Q[q + 5] * y * z + 2 * Q[q + 6] * y + Q[q + 7] * z * z + 2 * Q[q + 8] * z + Q[q + 9];
    }
    return sum;
  };
  // eng arzon yig'ishni beradigan uyum
  const heap = [], version = new Int32Array(n), gone = new Uint8Array(n);
  const push = (from, to) => {
    const item = [cost(from, to), from, to, version[from], version[to]];
    let i = heap.push(item) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up][0] <= item[0]) break;
      heap[i] = heap[up];
      i = up;
    }
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (!heap.length) return top;
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= heap.length) break;
      if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
      if (heap[c][0] >= last[0]) break;
      heap[i] = heap[c];
      i = c;
    }
    heap[i] = last;
    return top;
  };
  for (const e of edges.values()) { push(e.u, e.v); push(e.v, e.u); }
  yield;

  const results = [];
  let done = 0;
  for (const target of targets) {
    while (alive > target && heap.length) {
      const [, from, to, vf, vt] = pop();
      if (gone[from] || gone[to] || version[from] !== vf || version[to] !== vt) continue;
      // tekstura choklari buzilmasin: "from"dagi har bir uch "to"dagi mos uchga o'tishi shart
      const swap = new Map();
      for (const t of around[from]) {
        let w = -1, u = -1;
        for (let k = 0; k < 3; k++) {
          const v = corners[t * 3 + k], p = pointOf[v];
          if (p === from) w = v;
          else if (p === to) u = v;
        }
        if (u >= 0) swap.set(w, u);
      }
      if (!swap.size) continue;
      let ok = true;
      for (const t of around[from]) {
        const c = [corners[t * 3], corners[t * 3 + 1], corners[t * 3 + 2]];
        const p = c.map((v) => pointOf[v]);
        if (p.includes(to)) continue; // bu uchburchak yo'qoladi
        const k = p.indexOf(from);
        if (!swap.has(c[k])) { ok = false; break; }
        const before = normal(p[0], p[1], p[2], N);
        p[k] = to;
        const after = normal(p[0], p[1], p[2], M);
        // uchburchak ag'darilib ketmasin
        if (!after || (before && (N[0] * M[0] + N[1] * M[1] + N[2] * M[2]) / (before * after) < 0.2)) { ok = false; break; }
      }
      if (!ok) continue;

      const near = new Set();
      for (const t of around[from]) {
        const c = [corners[t * 3], corners[t * 3 + 1], corners[t * 3 + 2]];
        if (c.some((v) => pointOf[v] === to)) {
          dead[t] = 1;
          alive--;
          for (const v of c) if (pointOf[v] !== from) around[pointOf[v]].delete(t);
        } else {
          for (let k = 0; k < 3; k++) if (pointOf[c[k]] === from) corners[t * 3 + k] = swap.get(c[k]);
          around[to].add(t);
        }
      }
      around[from].clear();
      gone[from] = 1;
      for (let i = 0; i < 10; i++) Q[to * 10 + i] += Q[from * 10 + i];
      version[to]++;
      for (const t of around[to]) for (let k = 0; k < 3; k++) {
        const p = pointOf[corners[t * 3 + k]];
        if (p !== to) near.add(p);
      }
      for (const p of near) { push(p, to); push(to, p); }
      if (++done % 400 === 0) yield;
    }
    const index = [];
    for (let t = 0; t < dead.length; t++) if (!dead[t]) index.push(corners[t * 3], corners[t * 3 + 1], corners[t * 3 + 2]);
    results.push(index);
  }
  return results;
}

/** Shaklning yengil nusxalari: atributlar umumiy, faqat indeks boshqacha. */
function* lighten(geometry) {
  const full = triangles(geometry);
  const lists = yield* collapse(geometry, LEVELS.slice(1).map((l) => Math.round(full * l.keep)));
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  return lists.map((list) => {
    const g = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) g.setAttribute(name, attribute);
    g.setIndex(geometry.attributes.position.count > 65535 ? new THREE.Uint32BufferAttribute(list, 1) : new THREE.Uint16BufferAttribute(list, 1));
    g.boundingBox = geometry.boundingBox;
    g.boundingSphere = geometry.boundingSphere;
    return g;
  });
}

export class Lod {
  constructor(scene) {
    this.scene = scene;
    this.heavy = new Map(); // mesh -> { full, shown }
    this.small = new Map(); // mayda narsa -> radiusi (uzoqda soyasi chizilmaydi)
    this.levels = new Map(); // to'liq shakl -> [o'rta, uzoq]
    this.queue = [];
    this.job = null;
    this.frame = 0;
    this.seen = new WeakSet();
  }

  /** Hammasini to'liq shaklga qaytaradi. */
  reset() {
    for (const [mesh, record] of this.heavy) if (mesh.geometry === record.shown) mesh.geometry = record.shown = record.full;
    this.frame = 0;
  }

  /** Sahnaga yangi qo'shilgan narsalarni topadi. */
  scan() {
    this.scene.traverse((mesh) => {
      if (!mesh.isMesh || mesh.isInstancedMesh || this.seen.has(mesh)) return;
      this.seen.add(mesh);
      const geometry = mesh.geometry;
      if (triangles(geometry) > HEAVY && !Array.isArray(mesh.material) && !geometry.morphAttributes.position && !geometry.groups.length) {
        this.heavy.set(mesh, { full: geometry, shown: geometry });
        this.add(geometry, mesh.isSkinnedMesh);
      } else if (mesh.castShadow && !mesh.isSkinnedMesh) {
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        mesh.updateWorldMatrix(true, false);
        const radius = geometry.boundingSphere.radius * mesh.matrixWorld.getMaxScaleOnAxis();
        if (radius < 0.6) this.small.set(mesh, radius);
      }
    });
  }

  add(geometry, first) {
    if (this.levels.has(geometry)) return;
    this.levels.set(geometry, null);
    this.queue[first ? "unshift" : "push"](geometry); // odamlar eng og'ir: ular oldin
  }

  /** Navbatdagi soddalashtirishga budget (ms) ajratadi. */
  work(budget) {
    const stop = performance.now() + budget;
    while (performance.now() < stop) {
      if (!this.job) {
        const geometry = this.queue.shift();
        if (!geometry) break;
        this.job = { geometry, run: lighten(geometry) };
      }
      const { done, value } = this.job.run.next();
      if (done) { this.levels.set(this.job.geometry, value); this.job = null; }
    }
    return !!(this.job || this.queue.length);
  }

  /** O'yin boshlanguncha (menyu, kirish sahifasi) bo'lib-bo'lib tayyorlab qo'yiladi. */
  prepare(idle) {
    this.scan();
    const step = () => {
      if (idle() && !this.work(12)) return;
      setTimeout(step, 30);
    };
    step();
  }

  /** Har kadrda chaqiriladi. reach - masofa koeffitsienti. */
  update(eye, reach) {
    this.work(5);
    if (this.frame++ % 240 === 0) this.scan();
    if (this.frame % 8 !== 1) return;

    for (const [mesh, record] of this.heavy) {
      if (!mesh.parent) { this.heavy.delete(mesh); continue; }
      if (mesh.geometry !== record.shown) { // boshqa kod shaklni almashtirgan (kiyim va h.k.)
        record.full = record.shown = mesh.geometry;
        if (triangles(record.full) <= HEAVY) continue;
        this.add(record.full, mesh.isSkinnedMesh);
      }
      const light = this.levels.get(record.full);
      if (!light) continue;
      const d = distance(mesh, eye) / reach;
      // chegarada u yoq-bu yoqqa almashib turmasin
      const now = record.shown === record.full ? 0 : record.shown === light[0] ? 1 : 2;
      let level = d < LEVELS[1].from ? 0 : d < LEVELS[2].from ? 1 : 2;
      if (level !== now && Math.abs(d - LEVELS[Math.max(level, now)].from) < 1) level = now;
      const next = level === 0 ? record.full : light[level - 1];
      if (next !== record.shown) mesh.geometry = record.shown = next;
    }
    for (const [mesh, radius] of this.small) {
      if (!mesh.parent) { this.small.delete(mesh); continue; }
      mesh.castShadow = distance(mesh, eye) < radius * 45 * reach;
    }
  }
}
