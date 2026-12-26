// Tabiat: Xorazm vohasi. Daraxt va butalar, o't va gullar, qamish, suv, sholipoya, qovun poliz,
// hovli mayda-chuydalari, osmon va uzoq manzara. Hammasi kodda yasaladi (tashqi fayl kerak emas).
// Daraxtlarning to'siqlari (fizika) layout.js dagi eski nomlar bo'yicha qoladi - faqat ko'rinish boshqacha.
import * as THREE from "three";
import { height, noise } from "./layout.js";
import { nearDitch } from "./suvtarmogi.js";
import { Surface, paint, weather, bark } from "./material.js";

const TAU = Math.PI * 2;
const phone = matchMedia("(pointer: coarse)").matches;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const up = V(0, 1, 0);

export const wind = { value: 0 };
export const skyColor = { value: new THREE.Color(0xa9c8ea) };

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

// ================================================================ suv havzalari
export const HOVUZ = { x: -31, z: 51, r: 3.2 };
export const KOL = { x: -285, z: -322, rx: 17, rz: 11 };
export const ANHOR = { z0: -232, z1: 232, half: 4.6, bridge: 24 };
export const anhorX = (z) => -371 + Math.sin(z / 47) * 3.5 + (noise(z / 23, 3.7) - 0.5) * 3;

/** (x, z) suv ustidami; pad - qirg'oqdan shuncha metr kengroq. */
export function inWater(x, z, pad = 0) {
  if (Math.hypot(x - HOVUZ.x, z - HOVUZ.z) < HOVUZ.r + 0.35 + pad) return true;
  if (Math.hypot((x - KOL.x) / (KOL.rx + pad), (z - KOL.z) / (KOL.rz + pad)) < 1) return true;
  return z > ANHOR.z0 && z < ANHOR.z1 && Math.abs(x - anhorX(z)) < ANHOR.half + pad;
}

// ================================================================ barg teksturalari
// 512x256: chapda barglar to'dasi (shaffof fonda), o'ngda po'stloq
const LEAVES = {
  urik: { bark: "#6e503a", len: 36, wid: 22, count: 210, colors: ["#41661f", "#568228", "#6c9c34", "#8ab244"], dots: [["#e59a2e", 9, 5]] },
  tut: { bark: "#66533f", len: 40, wid: 30, count: 170, colors: ["#345a1c", "#457424", "#588e2c", "#70a438"], dots: [["#6a3454", 7, 2.6]] },
  gujum: { bark: "#5c4c3c", len: 25, wid: 17, count: 330, colors: ["#2e4e1a", "#3c6221", "#4c7628", "#618a32"] },
  tol: { bark: "#6e604c", len: 42, wid: 8, count: 240, droop: true, colors: ["#5c7c34", "#70923c", "#88aa48", "#a2be5c"] },
  jida: { bark: "#786655", len: 34, wid: 9, count: 260, colors: ["#65755a", "#80906f", "#9aa889", "#b8c4a6"], dots: [["#cbaa62", 16, 3]] },
  terak: { bark: "#b6b29e", len: 24, wid: 22, count: 250, colors: ["#3d6422", "#54822a", "#6a9c34", "#88b64a"] },
  saksovul: { bark: "#8d7f6a", len: 30, wid: 3.5, count: 300, colors: ["#66724e", "#7a865c", "#929c72", "#a8b08a"] },
  yulgun: { bark: "#6e4c3e", len: 16, wid: 4, count: 360, colors: ["#56684a", "#6e8060", "#889a74"], dots: [["#c46c8a", 90, 3], ["#e29eb2", 60, 2.4]] },
  yantoq: { bark: "#6a6440", len: 22, wid: 4, count: 300, colors: ["#506a2e", "#68843a", "#869a4a"], dots: [["#b24c5a", 26, 2.5]] },
  shuvoq: { bark: "#7a725a", len: 22, wid: 4.5, count: 320, colors: ["#7c8470", "#969e88", "#b0b69e"] },
  gul: { bark: "#4a5a2a", len: 30, wid: 20, count: 150, colors: ["#2f5c20", "#43782a", "#599230"], dots: [["#bd1f34", 18, 9], ["#f0687a", 11, 7]] },
  sargul: { bark: "#4a5a2a", len: 28, wid: 18, count: 160, colors: ["#355f20", "#4a7c2a", "#619433"], dots: [["#e8a114", 24, 8], ["#f4d23c", 16, 5]] },
  rayhon: { bark: "#4a5a2a", len: 22, wid: 14, count: 280, colors: ["#39631f", "#4d7d28", "#649736", "#5c3a5e"] },
  qovunbarg: { bark: "#5a6a2a", len: 46, wid: 40, count: 90, colors: ["#3c6422", "#50802a", "#679634"], dots: [["#e8c830", 7, 5]] },
};

function paintAtlas(spec, seed) {
  const rnd = random(seed);
  const canvas = document.createElement("canvas"), fine = phone ? 1 : 2; // kompyuterda ikki baravar tiniq
  canvas.width = 512 * fine;
  canvas.height = 256 * fine;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.scale(fine, fine);
  g.fillStyle = spec.bark;
  g.fillRect(376, 0, 136, 256);
  for (let i = 0; i < 320; i++) {
    g.fillStyle = rnd() < 0.55 ? "rgba(0,0,0,.24)" : "rgba(255,255,255,.15)";
    g.fillRect(376 + rnd() * 136, rnd() * 256, 1 + rnd() * 2.6, 5 + rnd() * 30);
  }
  g.save();
  g.beginPath();
  g.rect(0, 0, 256, 256);
  g.clip();
  g.strokeStyle = spec.bark;
  g.lineWidth = 2.5;
  const twigs = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * TAU + rnd() * 0.5, bend = a + (rnd() - 0.5) * 1.1, len = 78 + rnd() * 36;
    return { a, mx: 128 + Math.cos(bend) * len * 0.55, my: 128 + Math.sin(bend) * len * 0.55, ex: 128 + Math.cos(a) * len, ey: 128 + Math.sin(a) * len };
  });
  for (const t of twigs) {
    g.beginPath();
    g.moveTo(128, 128);
    g.quadraticCurveTo(t.mx, t.my, t.ex, t.ey);
    g.stroke();
  }
  const total = Math.round(spec.count * 1.15);
  for (let i = 0; i < total; i++) {
    // ko'pchilik barg novdada, qolgani o'rtani to'ldiradi: chetlari notekis, orasidan osmon ko'rinadi
    let x, y, a;
    if (rnd() < 0.78) {
      const t = twigs[Math.floor(rnd() * twigs.length)], s = 0.18 + 0.82 * Math.sqrt(rnd()), q = 1 - s, spread = 30 * (1.15 - s * 0.6);
      x = q * q * 128 + 2 * q * s * t.mx + s * s * t.ex + (rnd() - 0.5) * spread;
      y = q * q * 128 + 2 * q * s * t.my + s * s * t.ey + (rnd() - 0.5) * spread;
      a = t.a;
    } else {
      const r = Math.sqrt(rnd()) * 66;
      a = rnd() * TAU;
      x = 128 + Math.cos(a) * r;
      y = 128 + Math.sin(a) * r;
    }
    const len = spec.len * (0.75 + rnd() * 0.5), wid = spec.wid * (0.75 + rnd() * 0.5), edge = len / 2 + 3;
    g.save();
    g.translate(Math.max(edge, Math.min(256 - edge, x)), Math.max(edge, Math.min(256 - edge, y)));
    g.rotate(spec.droop ? Math.PI / 2 + (rnd() - 0.5) * 0.55 : a + (rnd() - 0.5) * 2.2);
    // avval to'q, keyin och barglar: to'da hajmli ko'rinadi
    const tone = Math.min(spec.colors.length - 1, Math.floor(((i / total) * 0.65 + rnd() * 0.35) * spec.colors.length));
    g.fillStyle = spec.colors[tone];
    g.beginPath();
    g.moveTo(-len / 2, 0);
    g.quadraticCurveTo(0, -wid, len / 2, 0);
    g.quadraticCurveTo(0, wid, -len / 2, 0);
    g.fill();
    // yaproqning bir yarmi soyada: tekis dog' emas, haqiqiy barg
    g.fillStyle = "rgba(0,20,0,.17)";
    g.beginPath();
    g.moveTo(-len / 2, 0);
    g.quadraticCurveTo(0, wid, len / 2, 0);
    g.fill();
    g.strokeStyle = "rgba(255,255,215,.3)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-len / 2, 0);
    g.lineTo(len / 2, 0);
    g.stroke();
    g.restore();
  }
  for (const [color, count, size] of spec.dots ?? [])
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(rnd()) * 100, a = rnd() * TAU;
      g.fillStyle = color;
      g.beginPath();
      g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, size * (0.7 + rnd() * 0.6), 0, TAU);
      g.fill();
    }
  g.restore();
  return { data: g.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
}

/** Mip qatlamlari qo'lda: uzoqdan barglar yo'qolib ketmasligi uchun alfa kuchaytiriladi. */
function leafTexture(spec, seed) {
  const atlas = paintAtlas(spec, seed), { width, height: tall } = atlas;
  const data = new Uint8Array(atlas.data);
  // shaffof piksellar rangi barg rangida bo'lsin (chetlari qorayib ko'rinmaydi)
  const fill = new THREE.Color(spec.colors[1]).convertLinearToSRGB();
  for (let k = 0; k < data.length; k += 4)
    if (data[k + 3] < 40) data.set([fill.r * 255, fill.g * 255, fill.b * 255], k);
  const levels = [{ data, width, height: tall }];
  for (let w = width, h = tall, src = data; w > 1 || h > 1; ) {
    const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), out = new Uint8Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      const top = Math.min(h - 1, y * 2) * w, low = Math.min(h - 1, y * 2 + 1) * w;
      for (let x = 0; x < nw; x++) {
        const left = Math.min(w - 1, x * 2), right = Math.min(w - 1, x * 2 + 1);
        const p = (top + left) * 4, q = (top + right) * 4, s = (low + left) * 4, t = (low + right) * 4;
        const wp = src[p + 3] + 1, wq = src[q + 3] + 1, ws = src[s + 3] + 1, wt = src[t + 3] + 1, total = wp + wq + ws + wt, o = (y * nw + x) * 4;
        out[o] = (src[p] * wp + src[q] * wq + src[s] * ws + src[t] * wt) / total;
        out[o + 1] = (src[p + 1] * wp + src[q + 1] * wq + src[s + 1] * ws + src[t + 1] * wt) / total;
        out[o + 2] = (src[p + 2] * wp + src[q + 2] * wq + src[s + 2] * ws + src[t + 2] * wt) / total;
        out[o + 3] = Math.min(255, (wp + wq + ws + wt - 4) * 0.2825); // o'rtacha alfa * 1.13
      }
    }
    levels.push({ data: out, width: nw, height: nh });
    w = nw; h = nh; src = out;
  }
  const texture = new THREE.DataTexture(data, width, tall);
  texture.mipmaps = levels;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = phone ? 2 : 4;
  texture.needsUpdate = true;
  return texture;
}

/** Shamolda tebranish; yassi barg va o't orqa tomonidan ham bir xil yoritiladi. */
function sway(material, amount, key, clearView = false) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.uniforms.uGust = weather.uWind;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind, uGust;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float gust = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.27;
        float bend = ${amount.toFixed(4)} * max(0.0, position.y) * (0.4 + 3.2 * uGust);
        transformed.x += bend * 2.2 * max(0.0, uGust - 0.45); // kuchli shamolda bir tomonga egiladi
        transformed.x += (sin(uWind * 1.3 + gust) + 0.4 * sin(uWind * 3.1 + position.x * 2.0 + position.z * 2.3)) * bend;
        transformed.z += sin(uWind * 1.1 + gust * 1.7 + position.y) * bend * 0.7;
        #endif`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
    if (clearView) shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      if (length(vViewPosition) < 3.4) discard;`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

// ================================================================ daraxt shakli
// trunk: tana [balandlik, yo'g'onlik, qiyshiqlik]; crown: shox-shabba markazi balandligi, eni, bo'yi
const SPECIES = {
  urik: { trunk: [1.35, 0.17, 0.6], crown: [2.85, 1.95, 1.3], cards: 120, size: 0.82 },
  tut: { trunk: [1.75, 0.27, 0.25], crown: [3.2, 2.0, 1.35], cards: 140, size: 0.86, branches: 7 },
  gujum: { trunk: [2.0, 0.25, 0.2], crown: [3.9, 2.45, 1.8], cards: 220, size: 0.84, branches: 7 },
  tol: { trunk: [2.1, 0.22, 0.7], crown: [3.7, 2.05, 1.3], cards: 100, size: 0.66, hang: true, branches: 6 },
  jida: { trunk: [1.1, 0.17, 1.1], crown: [2.5, 1.75, 1.25], cards: 100, size: 0.78 },
  terak: { trunk: [1.7, 0.17, 0.12], crown: [4.3, 0.98, 2.9], cards: 215, size: 0.68, leader: 6.3, branches: 5 },
  saksovul: { trunk: [1.0, 0.09, 1.3], crown: [1.8, 1.3, 0.85], cards: 42, size: 0.85, stems: 3, branches: 3, far: 300 },
  yulgun: { trunk: [0.6, 0.045, 1.1], crown: [1.15, 1.05, 0.85], cards: 50, size: 0.75, stems: 4, branches: 2, far: 260 },
  yantoq: { crown: [0.24, 0.36, 0.2], cards: 8, size: 0.46, far: 0 },
  shuvoq: { crown: [0.26, 0.34, 0.22], cards: 8, size: 0.46, far: 0 },
  gul: { crown: [0.34, 0.3, 0.24], cards: 9, size: 0.42, far: 0 },
  sargul: { crown: [0.28, 0.3, 0.2], cards: 8, size: 0.4, far: 0 },
  rayhon: { crown: [0.22, 0.25, 0.18], cards: 7, size: 0.36, far: 0 },
};

function builder() {
  const pos = [], nor = [], uv = [], col = [], idx = [], cards = [];
  const vertex = (p, n, u, v, c, card = -1) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(u, v); col.push(c, c, c); cards.push(card); return pos.length / 3 - 1; };
  return {
    limb(a, b, r0, r1, sides) {
      const axis = b.clone().sub(a), length = axis.length();
      axis.normalize();
      const side = Math.abs(axis.y) < 0.99 ? V(0, 1, 0).cross(axis).normalize() : V(1, 0, 0), other = axis.clone().cross(side);
      const start = pos.length / 3;
      for (let i = 0; i <= sides; i++) {
        const t = (i / sides) * TAU, n = side.clone().multiplyScalar(Math.cos(t)).addScaledVector(other, Math.sin(t)), u = 0.76 + (0.23 * i) / sides;
        vertex(a.clone().addScaledVector(n, r0), n, u, 0.02, 0.85);
        vertex(b.clone().addScaledVector(n, r1), n, u, Math.min(0.98, length * 0.45), 1);
      }
      for (let i = 0; i < sides; i++) { const k = start + i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    },
    card(at, w, h, turn, normal, shade) {
      const k = pos.length / 3, own = (k * 0.0618 + 0.13) % 1; // bargchaning o'z "raqami" (fasl uchun)
      for (const [x, y, u, v] of [[-1, -1, 0.004, 0.99], [1, -1, 0.496, 0.99], [1, 1, 0.496, 0.01], [-1, 1, 0.004, 0.01]])
        vertex(V((x * w) / 2, (y * h) / 2, 0).applyQuaternion(turn).add(at), normal, u, v, shade, own);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    },
    done() {
      const g = new THREE.BufferGeometry();
      for (const [name, data, size] of [["position", pos, 3], ["normal", nor, 3], ["uv", uv, 2], ["color", col, 3]])
        g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
      g.setAttribute("card", new THREE.Float32BufferAttribute(cards, 1));
      g.setIndex(idx);
      return g;
    },
  };
}

function treeShape(spec, seed, far) {
  const rnd = random(seed), b = builder(), jitter = (k) => (rnd() - 0.5) * k;
  const [cy, cr, ch] = spec.crown, centre = V(0, cy, 0);
  const inside = (k) => V(jitter(2), jitter(2), jitter(2)).normalize().multiplyScalar(k);
  const bush = spec.far === 0;
  const clumps = []; // barg to'dalari shox va novda uchlarida: toj tabiiy, orasidan osmon ko'rinadi
  if (spec.trunk) {
    const [th, r, lean] = spec.trunk, stems = spec.stems ?? 1;
    for (let s = 0; s < (far ? 1 : stems); s++) {
      const base = V(stems > 1 ? jitter(0.3) : 0, -0.05, stems > 1 ? jitter(0.3) : 0);
      const top = V(jitter(lean), th, jitter(lean));
      if (far) { b.limb(base, top, r * 1.2, r * 0.8, 4); if (spec.leader) b.limb(top, V(0, spec.leader, 0), r * 0.8, 0.03, 4); continue; }
      const mid = base.clone().lerp(top, 0.5).add(V(jitter(lean * 0.4), 0, jitter(lean * 0.4)));
      // ildiz bo'g'zi keng, tana yuqoriga ingichkalashadi
      b.limb(base, V(base.x, 0.14, base.z), r * 1.75, r * 1.22, 9);
      b.limb(V(base.x, 0.14, base.z), V(base.x, 0.4, base.z), r * 1.22, r * 1.02, 9);
      b.limb(V(base.x, 0.4, base.z), mid, r * 1.02, r * 0.84, 9);
      b.limb(mid, top, r * 0.84, r * 0.68, 9);
      if (spec.leader) b.limb(top, V(0, spec.leader, 0), r * 0.68, 0.02, 7);
      const count = spec.branches ?? 5;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + rnd(), reach = 0.45 + rnd() * 0.4;
        const tip = V(Math.cos(a) * cr * reach, cy + jitter(ch * 1.1), Math.sin(a) * cr * reach);
        if (spec.leader) tip.y = th + 0.6 + (i / count) * (spec.leader - th - 1) + 0.9;
        const from = spec.leader ? V(0, tip.y - 1.1, 0) : top;
        const bend = from.clone().lerp(tip, 0.55).add(V(jitter(0.3), 0.25 + jitter(0.3), jitter(0.3)));
        b.limb(from, bend, r * 0.45, r * 0.24, 5);
        b.limb(bend, tip, r * 0.24, 0.015, 4);
        clumps.push(tip);
        for (let k = 0; k < 2; k++) {
          const fork = bend.clone().lerp(tip, 0.2 + rnd() * 0.5), end = fork.clone().add(inside(cr * (0.28 + rnd() * 0.3)));
          end.y += 0.2;
          b.limb(fork, end, r * 0.13, 0.008, 3);
          clumps.push(end);
        }
      }
    }
  }
  const big = bush, dense = !far && !bush && !!spec.trunk;
  const count = far ? Math.max(7, Math.round(spec.cards / 7)) : Math.round(spec.cards * (dense ? (phone ? 1 : 1.35) : phone ? 0.75 : 1));
  // zich tojda barg to'dalari maydaroq: ekranga tushadigan yuza deyarli o'zgarmaydi
  const size = far ? spec.size * 2.25 : spec.size * (dense ? (phone ? 0.9 : 0.82) : phone && !big ? 1.12 : 1);
  if (dense) {
    const want = Math.max(clumps.length, Math.round(count / 8));
    while (clumps.length < want) {
      const d = inside(1), k = 0.45 + 0.5 * Math.sqrt(rnd());
      clumps.push(V(d.x * cr * k, d.y * ch * k, d.z * cr * k).add(centre));
    }
  }
  const radius = spec.leader ? cr * 0.6 : Math.min(cr, ch) * 0.33;
  for (let i = 0; i < count; i++) {
    let at, normal, shade;
    if (dense) {
      const d = inside(1), k = Math.sqrt(rnd());
      at = clumps[i % clumps.length].clone().add(V(d.x * radius * k, d.y * radius * 0.75 * k, d.z * radius * k));
      const q = V((at.x - centre.x) / cr, (at.y - centre.y) / ch, (at.z - centre.z) / cr), depth = Math.min(1, q.length());
      normal = q.normalize().multiplyScalar(0.62).addScaledVector(d, 0.38);
      // ichkaridagi va pastki barglar soyada
      shade = (0.46 + 0.54 * depth) * (0.76 + 0.24 * THREE.MathUtils.clamp(q.y * 0.5 + d.y * 0.6 + 0.6, 0, 1));
    } else {
      const k = Math.pow(rnd(), 0.38), dir = inside(1);
      at = V(dir.x * cr, dir.y * ch, dir.z * cr).multiplyScalar(k * (far ? 0.72 : 1)).add(centre);
      normal = dir.clone();
      shade = (0.55 + 0.45 * k) * (0.8 + 0.2 * THREE.MathUtils.clamp(dir.y + 0.6, 0, 1));
    }
    normal.y += 0.45;
    normal.normalize();
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(jitter(spec.hang ? 0.35 : 1.7), rnd() * TAU, jitter(spec.hang ? 0.2 : 1.3), "YXZ"));
    const w = size * (0.75 + rnd() * 0.5);
    if (spec.hang && !far) at.y -= rnd() * 0.45;
    b.card(at, w, spec.hang ? w * 1.9 : w, turn, normal, shade);
  }
  return b.done();
}

const kits = new Map(), leafMaterials = new Map();
export let leafMs = 0; // barg teksturalariga ketgan vaqt (sinov uchun)
function leafMaterial(name) {
  if (!leafMaterials.has(name)) {
    const began = performance.now();
    const map = leafTexture(LEAVES[name], name.length * 97 + name.charCodeAt(0));
    leafMs += performance.now() - began;
    const material = new THREE.MeshLambertMaterial({ map, color: 0xc4c2b8, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true });
    const bush = !SPECIES[name] || SPECIES[name].far === 0;
    leafMaterials.set(name, seasonal(sway(material, bush ? 0.03 : 0.006, bush ? "bush" : "tree", !bush), name));
  }
  return leafMaterials.get(name);
}
// gullaydigan daraxtlar: bahorgi gul rangi
const BLOOM = { urik: 0xfbe6ee, jida: 0xf3e27a, tut: 0xd9e9a0, yulgun: 0xe58fb0, qovunbarg: 0xf2d24a };
// cho'l butalari va daraxtlari bargini kam to'kadi
const KEEPS = { saksovul: 0.55, yulgun: 0.25, yantoq: 0.3, shuvoq: 0.45 };

/** Barglar: bahorda ochiladi va gullaydi, kuzda sarg'ayib to'kiladi, qishda shoxlar yalang'och va qorli. */
function seasonal(material, name) {
  const bush = !SPECIES[name] || SPECIES[name].far === 0, keep = KEEPS[name] ?? (bush ? 0.12 : 0);
  const bloom = { value: new THREE.Color(BLOOM[name] ?? 0) }, has = BLOOM[name] ? "1.0" : "0.0";
  const uniforms = { uLeaf: weather.uLeaf, uYellow: weather.uYellow, uBlossom: weather.uBlossom, uSnow: weather.uSnow };
  const trunk = !bush; // butaning poyasi ingichka: tekstura sezilmaydi
  const sunlight = { uSunDir: quyosh.dir, uSunTint: quyosh.color, uSunDay: quyosh.day };
  const fall = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uLeaf, uBlossom;\nattribute float card;\nvarying float vCard;\nvarying float vUp;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vCard = -1.0;
        vUp = normal.y;
        float gone = 0.0;
        if (card >= 0.0) {
          float own = 0.0;
          #ifdef USE_INSTANCING
          own = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.291);
          #endif
          vCard = fract(card + own);
          float shown = max(mix(uLeaf, 1.0, ${keep.toFixed(2)}), uBlossom * ${has} * 0.7);
          if (vCard > shown) gone = 1.0;
        }`)
      // tebranishdan keyin yig'iladi, aks holda to'kilgan bargdan ingichka iz qoladi
      .replace("#include <project_vertex>", "if (gone > 0.5) transformed = vec3(0.0);\n#include <project_vertex>");
  };
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    before(shader);
    fall(shader);
    Object.assign(shader.uniforms, sunlight, { uBloom: bloom, uAlb: bark.uAlb });
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uYellow, uBlossom, uSnow, uSunDay;\nuniform vec3 uBloom, uSunDir, uSunTint;\nuniform highp sampler2DArray uAlb;\nvarying float vCard;\nvarying float vUp;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float through = max(dot(-normalize(vViewPosition), normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz)), 0.0);
        if (vCard >= 0.0) totalEmissiveRadiance += diffuseColor.rgb * uSunTint * through * through * 0.7 * uSunDay;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        if (vCard >= 0.0) {
          float light = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
          diffuseColor.rgb *= 0.76 + 0.46 * fract(vCard * 17.31);
          diffuseColor.r *= 0.88 + 0.3 * fract(vCard * 29.7);
          light = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
          if (fract(vCard * 7.31) < uYellow) diffuseColor.rgb = light * mix(vec3(3.4, 2.0, 0.25), vec3(2.9, 0.95, 0.15), step(0.6, fract(vCard * 13.7)) * ${name === "terak" || name === "tol" ? "0.0" : "1.0"});
          if (${has} > 0.5 && fract(vCard * 3.77) < uBlossom * 0.72) diffuseColor.rgb = uBloom * (0.3 + light * 2.2);
        }${trunk ? ` else {
          // tana: haqiqiy po'stloq yoriqlari (o'rtacha yorqinligi 0.106), rangi daraxt turiga qarab
          vec3 skin = texture(uAlb, vec3((vMapUv.x - 0.76) * 8.7, vMapUv.y * 3.2, ${bark.layer}.0)).rgb;
          diffuseColor.rgb *= clamp(dot(skin, vec3(0.33)) * 9.4, 0.4, 1.9);
        }` : ""}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.85, 0.9), uSnow * smoothstep(0.25, 0.85, vUp) * 0.92);`);
  };
  material.userData.depth = new THREE.MeshDepthMaterial({ map: material.map, alphaTest: material.alphaTest, side: THREE.DoubleSide });
  material.userData.depth.onBeforeCompile = fall;
  material.userData.depth.customProgramCacheKey = () => `leaf-depth-${keep}-${has}`;
  material.customProgramCacheKey = () => `leaf-${name}-${trunk}`;
  return material;
}

function kit(name, variant) {
  const key = `${name}|${variant}`;
  if (!kits.has(key)) {
    const spec = SPECIES[name], seed = 1000 + name.charCodeAt(0) * 31 + name.length * 7 + variant * 4099;
    kits.set(key, { near: treeShape(spec, seed, false), far: spec.far === 0 ? null : treeShape(spec, seed, true), material: leafMaterial(name) });
  }
  return kits.get(key);
}

/** Qaysi daraxt ekani joyiga qarab: layout.js dagi tasodif tartibiga tegilmaydi. */
export function treeSpecies(item) {
  if (item.tur) return item.tur;
  if (item.name === "terak") return "terak";
  const { x, z } = item, h = hash(x, z);
  if (item.name === "archa") return h < 0.7 ? "saksovul" : "yulgun"; // Xorazmda archa o'smaydi
  if (x < -205 && z < -40) return noise(x / 33, z / 33) < 0.58 ? "urik" : h < 0.6 ? "tut" : "jida";
  if (x < -205 && z > 150) return h < 0.7 ? "jida" : "urik";
  if (x < -14 && x > -181 && z > 175) return h < 0.4 ? "jida" : h < 0.7 ? "tol" : "tut";
  if (x > -62 && x < -2 && z > 26 && z < 62) return h < 0.6 ? "gujum" : "tut";
  return h < 0.55 ? "urik" : h < 0.8 ? "tut" : h < 0.9 ? "jida" : "gujum";
}

const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion();
const compose = (x, y, z, rot, sx, sy = sx, sz = sx) => matrix.compose(V(x, y, z), quat.setFromAxisAngle(up, rot), V(sx, sy, sz));

const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
/** Alohida daraxtni boshqarish (kesish uchun): yashirish, silkitish, qulatish. */
function handle(scene, t, set) {
  const place = (make) => {
    for (const p of t.parts) {
      p.mesh.setMatrixAt(p.i, make ? make(p.matrix) : p.matrix);
      p.mesh.instanceMatrix.needsUpdate = true;
    }
  };
  const base = () => V(t.x, height(t.x, t.z), t.z);
  /** Tagidan dir tomonga angle burchakka egilgan matritsa. */
  const lean = (matrix, dir, angle) => {
    const at = base();
    return new THREE.Matrix4().makeTranslation(at.x, at.y, at.z)
      .multiply(new THREE.Matrix4().makeRotationAxis(V(dir.z, 0, -dir.x), angle))
      .multiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z))
      .multiply(matrix);
  };
  return {
    hide: (hidden) => place(hidden ? () => nothing : null),
    sway: (angle) => place((m) => lean(m, { x: 1, z: 0 }, angle)),
    /** Qulayotgan daraxt uchun alohida nusxa. */
    copy() {
      const mesh = new THREE.InstancedMesh(set.near, set.material, 1);
      mesh.setMatrixAt(0, t.parts[0].matrix);
      mesh.setColorAt(0, t.parts[0].color);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      return {
        mesh,
        tilt(dir, angle) {
          mesh.setMatrixAt(0, lean(t.parts[0].matrix, dir, angle));
          mesh.instanceMatrix.needsUpdate = true;
        },
      };
    },
  };
}

/** list: [{ species, x, z, rot, s, y? }]. near - to'liq shakl masofasi; uzoqda bir necha yirik barg. */
export function plant(scene, list, detail, { near = 42, shadow = true, cell = 56 } = {}) {
  const groups = new Map();
  for (const t of list) {
    const key = `${t.species}|${Math.floor(t.x / cell)}|${Math.floor(t.z / cell)}`;
    (groups.get(key) ?? groups.set(key, []).get(key)).push(t);
  }
  const tint = new THREE.Color();
  for (const [key, group] of groups) {
    const [species, cx, cz] = key.split("|");
    const spec = SPECIES[species], set = kit(species, hash(+cx, +cz) < 0.5 ? 0 : 1);
    const make = (geometry) => {
      const mesh = new THREE.InstancedMesh(geometry, set.material, group.length);
      group.forEach((t, i) => {
        const h = hash(t.x * 1.7, t.z * 2.3), warm = hash(t.z, t.x);
        mesh.setMatrixAt(i, compose(t.x, height(t.x, t.z) + (t.y ?? 0), t.z, t.rot, t.s, t.s * (0.9 + h * 0.24), t.s));
        mesh.setColorAt(i, tint.setRGB(0.86 + warm * 0.28, 0.9 + h * 0.18, 0.84 + (1 - warm) * 0.2));
        (t.parts ??= []).push({ mesh, i, matrix: matrix.clone(), color: tint.clone() });
      });
      mesh.computeBoundingSphere();
      scene.add(mesh);
      return mesh;
    };
    for (const t of group) Object.assign(t, handle(scene, t, set));
    const small = set.far === null;
    const close = make(set.near);
    close.castShadow = shadow && !small;
    close.customDepthMaterial = set.material.userData.depth;
    const distant = small ? null : make(set.far);
    const x = group.reduce((a, t) => a + t.x, 0) / group.length, z = group.reduce((a, t) => a + t.z, 0) / group.length;
    detail.list.push({
      x, z, r: Math.max(...group.map((t) => Math.hypot(t.x - x, t.z - z))), near: small ? (phone ? 45 : 75) : near, far: small ? 0 : spec.far ?? 700,
      apply(isNear, inRange) {
        close.visible = isNear;
        if (distant) distant.visible = !isNear && inRange;
      },
    });
  }
}

/** O'yinchi o'tqazgan bitta daraxt: katta-kichikligini chaqiruvchi o'zi belgilaydi. */
export function saplingMesh(species) {
  const set = kit(species, 0), mesh = new THREE.InstancedMesh(set.near, set.material, 1);
  mesh.customDepthMaterial = set.material.userData.depth;
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  return mesh;
}

// ================================================================ o't, gul va qamish
function bladeShape(seed, { blades, tall, width, spread, lean, head, petal = 0 }) {
  const rnd = random(seed), pos = [], col = [];
  const tri = (a, b, c, ca, cb, cc) => { pos.push(...a, ...b, ...c); for (const k of [ca, cb, cc]) col.push(k, k, k); };
  for (let i = 0; i < blades; i++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * spread, h = tall * (0.55 + rnd() * 0.6), w = width * (0.7 + rnd() * 0.6);
    const x = Math.cos(a) * r, z = Math.sin(a) * r, out = lean * h * (0.4 + rnd());
    const dx = Math.cos(a) * out, dz = Math.sin(a) * out, sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    const m = [x + dx * 0.35, h * 0.6, z + dz * 0.35], tip = [x + dx, h, z + dz];
    tri([x - sx, 0, z - sz], [x + sx, 0, z + sz], [m[0] + sx * 0.6, m[1], m[2] + sz * 0.6], 0.5, 0.5, 0.95);
    tri([x - sx, 0, z - sz], [m[0] + sx * 0.6, m[1], m[2] + sz * 0.6], [m[0] - sx * 0.6, m[1], m[2] - sz * 0.6], 0.5, 0.95, 0.95);
    tri([m[0] - sx * 0.6, m[1], m[2] - sz * 0.6], [m[0] + sx * 0.6, m[1], m[2] + sz * 0.6], tip, 0.95, 0.95, 1.2);
    if (petal) {
      // gul boshi: yotiq rombcha (rangi nusxadan)
      const [px, py, pz] = tip;
      tri([px - petal, py, pz], [px, py + 0.012, pz - petal], [px + petal, py, pz], 1.7, 1.7, 1.7);
      tri([px - petal, py, pz], [px + petal, py, pz], [px, py + 0.012, pz + petal], 1.7, 1.7, 1.7);
    } else if (head && i < head) {
      // qamish popugi
      const y = h * 0.98, s = 0.035;
      for (const [ex, ez] of [[s, 0], [0, s]]) {
        tri([tip[0] - ex, y, tip[2] - ez], [tip[0] + ex, y, tip[2] + ez], [tip[0], y + 0.24, tip[2]], 1.15, 1.15, 1.3);
        tri([tip[0] - ex, y, tip[2] - ez], [tip[0], y - 0.08, tip[2]], [tip[0] + ex, y, tip[2] + ez], 1.15, 1.0, 1.15);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

/** O't: faslga qarab yashil/sarg'ish va baland/past; qor ostida qoladi. flower: faqat issiq mavsumda ochiladi. */
function grassMaterial(amount, key, flower = false) {
  const material = sway(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true }), amount, key);
  const bend = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    bend(shader);
    Object.assign(shader.uniforms, { uGreen: weather.uGreen, uTall: weather.uTall, uSnow: weather.uSnow });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uGreen, uTall, uSnow;")
      .replace("#include <project_vertex>", `transformed.y *= uTall * (1.0 - 0.72 * uSnow);
        ${flower ? "transformed *= smoothstep(0.5, 0.9, uGreen) * (1.0 - step(0.15, uSnow));" : ""}
        #include <project_vertex>`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGreen, uSnow;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        ${flower ? "" : "float dried = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(dried * vec3(1.75, 1.3, 0.62), diffuseColor.rgb, uGreen);"}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.87), uSnow * 0.65);`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

/**
 * O'yinchi atrofidagi o't va gullar: kvadrat bolak takrorlanadi, zichligi joyga qarab o'zgaradi.
 * blocked - o't o'smaydigan joy, lush - suv bo'yi/yaylov, trodden - toptalgan hovli va ko'cha.
 */
export function buildGrass(scene, { blocked, near, lush, trodden }) {
  const span = 56;
  const palette = { green: [0x5c8228, 0x4f7424, 0x6e8c32, 0x668038], dry: [0x9a8844, 0x908040, 0x7e763e, 0xa89454, 0x6c763c] };
  const colors = Object.fromEntries(Object.entries(palette).map(([k, list]) => [k, list.map((c) => new THREE.Color(c))]));
  const bloom = [0xa81810, 0xa81810, 0xb88c0c, 0x9c9886, 0x60388c].map((c) => new THREE.Color(c));

  const layer = (geometry, material, total) => {
    const mesh = new THREE.InstancedMesh(geometry, material, total);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    const base = [];
    const rnd = random(total);
    for (let i = 0; i < total; i += 3) {
      const x = rnd() * span, z = rnd() * span;
      for (let k = 0; k < 3 && base.length < total; k++) base.push([x + rnd() * 0.7, z + rnd() * 0.7, rnd() * TAU, 0.6 + rnd() * 0.75, rnd()]);
    }
    for (let i = 0; i < total; i++) mesh.setColorAt(i, colors.green[0]);
    scene.add(mesh);
    return { mesh, base, placed: new Array(total).fill("") };
  };
  const tufts = layer(bladeShape(5, { blades: 8, tall: 0.27, width: 0.011, spread: 0.13, lean: 0.55 }), grassMaterial(0.11, "grass"), phone ? 2300 : 5000);
  const weeds = layer(bladeShape(13, { blades: 7, tall: 0.13, width: 0.042, spread: 0.05, lean: 1.15 }), tufts.mesh.material, phone ? 260 : 620);
  const clumps = layer(bladeShape(17, { blades: 16, tall: 0.52, width: 0.009, spread: 0.11, lean: 0.34 }), tufts.mesh.material, phone ? 90 : 210);
  const straw = [0xb8a262, 0xa48f52, 0x8f8446, 0x9c9a54].map((c) => new THREE.Color(c));
  const flowers = layer(bladeShape(9, { blades: 5, tall: 0.22, width: 0.005, spread: 0.13, lean: 0.3, petal: 0.026 }), grassMaterial(0.1, "flower", true), phone ? 180 : 420);
  const stone = new THREE.MeshLambertMaterial({ flatShading: true });
  stone.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = weather.uSnow;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uSnow;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.87), uSnow * 0.8);");
  };
  stone.customProgramCacheKey = () => "pebble";
  const pebbles = layer(new THREE.OctahedronGeometry(0.038, 0).scale(1, 0.55, 0.8), stone, phone ? 700 : 1500);
  const grit = [0x8d8172, 0xa89a84, 0x6f6458, 0xc0ae8e, 0x7a6a54].map((c) => new THREE.Color(c));
  const dummy = new THREE.Object3D(), last = new THREE.Vector2(1e9, 0);

  const fill = (part, focus, force, flowery) => {
    const loose = part === pebbles, weed = part === weeds, tall = part === clumps;
    part.base.forEach(([bx, bz, turn, s, pick], i) => {
      const gx = Math.round((focus.x - bx) / span), gz = Math.round((focus.z - bz) / span);
      const tile = `${gx},${gz}`;
      if (!force && part.placed[i] === tile) return;
      part.placed[i] = tile;
      const x = bx + gx * span, z = bz + gz * span, y = height(x, z);
      const wet = lush(x, z), hard = trodden(x, z);
      const thick = noise(x / 5.5, z / 5.5) * 0.55 + noise(x / 21 + 9, z / 21) * 0.45;
      let size = s;
      if (blocked(x, z)) size = 0;
      else if (weed) size = !hard && y < 6 && noise(x / 6 + 31, z / 6) > (wet ? 0.42 : 0.54) ? s : 0;
      else if (tall) size = !hard && !wet && y < 8 && noise(x / 9 + 5, z / 9 + 61) > 0.6 ? s : 0;
      else if (loose) size = !wet && pick < (hard ? 0.85 : 0.45) ? 0.25 + (pick * 7.3 % 1) ** 3 * 2.2 : 0;
      else if (flowery) size = noise(x / 8 + 40, z / 8) > (wet ? 0.56 : 0.68) && !hard && y < 8 ? s : 0;
      else if (!wet) {
        if (thick < 0.4 || (hard && pick < 0.72) || (y > 6 && pick < 0.6)) size = 0;
        else size = s * Math.min(1.25, 0.35 + (thick - 0.4) * 3.2) * (hard ? 0.55 : 1);
      } else size = s * (1.05 + thick * 0.5);
      dummy.position.set(x, y - 0.01, z);
      dummy.rotation.set(0, turn, 0);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      part.mesh.setMatrixAt(i, dummy.matrix);
      const list = tall ? straw : loose ? grit : flowery ? bloom : wet || noise(x / 41 + 3, z / 41) < 0.47 ? colors.green : colors.dry;
      part.mesh.setColorAt(i, list[Math.floor((flowery ? noise(x / 11, z / 11 + 7) : pick) * list.length) % list.length]);
    });
    part.mesh.instanceMatrix.needsUpdate = true;
    part.mesh.instanceColor.needsUpdate = true;
  };

  return (focus, force) => {
    if (!force && Math.hypot(focus.x - last.x, focus.z - last.y) < 4) return;
    last.set(focus.x, focus.z);
    near(focus.x, focus.z, span);
    fill(tufts, focus, force, false);
    fill(pebbles, focus, force, false);
    fill(weeds, focus, force, false);
    fill(clumps, focus, force, false);
    fill(flowers, focus, force, true);
  };
}

/** Qamishzor: ariq, anhor, ko'l va hovuz bo'ylarida. */
function reeds(scene, map, detail) {
  const rnd = random(77), spots = [];
  const bridges = map.items.filter((i) => i.name === "koprik").map((i) => i.x);
  const DAM_X = 53;
  for (let x = -194; x <= 194; x += 1.3) {
    if (bridges.some((b) => Math.abs(x - b) < 3.4) || Math.abs(x - DAM_X) < 4) continue;
    for (const side of [-1, 1])
      if (noise(x / 9 + side * 20, side * 5) > 0.58) spots.push({ x: x + rnd() * 0.8, z: 13 + side * (0.85 + rnd() * 0.35), s: 0.45 + rnd() * 0.3 });
  }
  for (let z = ANHOR.z0 + 2; z < ANHOR.z1 - 2; z += 0.9) {
    if (Math.abs(z - ANHOR.bridge) < 5) continue;
    for (const side of [-1, 1])
      if (noise(z / 13 + side * 7, side * 3) > 0.38) spots.push({ x: anhorX(z) + side * (ANHOR.half - 0.6 + rnd() * 1.7), z: z + rnd(), s: 0.75 + rnd() * 0.55 });
  }
  for (let i = 0; i < 230; i++) {
    const a = rnd() * TAU, k = 0.88 + rnd() * 0.26;
    if (noise(a * 3, 9) > 0.34) spots.push({ x: KOL.x + Math.cos(a) * KOL.rx * k, z: KOL.z + Math.sin(a) * KOL.rz * k, s: 0.8 + rnd() * 0.6 });
  }
  for (let i = 0; i < 9; i++) spots.push({ x: HOVUZ.x - 3.9 - rnd() * 0.5, z: HOVUZ.z + (i - 4) * 0.45, s: 0.4 + rnd() * 0.2 });

  const shape = bladeShape(31, { blades: 15, tall: 1.75, width: 0.018, spread: 0.32, lean: 0.22, head: 4 });
  const material = grassMaterial(0.035, "reed");
  const tones = [0x7e9440, 0x8c9c48, 0xa89c58, 0x6c8634].map((c) => new THREE.Color(c));
  const groups = new Map();
  for (const s of spots) { const key = `${Math.floor(s.x / 48)}|${Math.floor(s.z / 48)}`; (groups.get(key) ?? groups.set(key, []).get(key)).push(s); }
  for (const list of groups.values()) {
    const mesh = new THREE.InstancedMesh(shape, material, list.length);
    list.forEach((s, i) => {
      mesh.setMatrixAt(i, compose(s.x, height(s.x, s.z) - 0.03, s.z, i * 2.4, s.s));
      mesh.setColorAt(i, tones[i % tones.length]);
    });
    mesh.computeBoundingSphere();
    scene.add(mesh);
    const x = list.reduce((a, t) => a + t.x, 0) / list.length, z = list.reduce((a, t) => a + t.z, 0) / list.length;
    detail.list.push({ x, z, r: Math.max(...list.map((t) => Math.hypot(t.x - x, t.z - z))), near: phone ? 110 : 170, far: 0, apply(isNear) { mesh.visible = isNear; } });
  }
}

// ================================================================ suv
/** Oqar/tinch suv: mayda to'lqin va osmon aksi. shore - chetlari qirg'oqqa singib ketadi (rang.a). */
/** Suv yuzidagi yomg'ir tomchilari halqasi (boshqa suv materiallari ham ishlatadi). */
export const RIPPLES = `
  float rainRings(vec2 at, float time) {
    float sum = 0.0;
    for (int i = 0; i < 2; i++) {
      vec2 p = at * (2.3 + float(i)) + float(i) * 11.7, cell = floor(p);
      float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
      float phase = fract(time * 1.4 + h);
      float d = length(fract(p) - 0.3 - 0.4 * vec2(h, fract(h * 17.3)));
      sum += smoothstep(0.05, 0.0, abs(d - phase * 0.34)) * (1.0 - phase);
    }
    return sum;
  }`;

export function water({ shore = false, color = 0x4f7d6c, opacity = 0.9 } = {}) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.16, metalness: 0.1, transparent: true, opacity, depthWrite: false, vertexColors: shore });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uWind: wind, uSky: skyColor, uRain: weather.uRain, uTime: weather.uTime, uIce: weather.uIce });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFlow;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 flowAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        flowAt = instanceMatrix * flowAt;
        #endif
        vFlow = (modelMatrix * flowAt).xz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uWind, uRain, uTime, uIce;\nuniform vec3 uSky;\nvarying vec2 vFlow;${RIPPLES}`)
      .replace("#include <normal_fragment_maps>", `
        vec2 slope = vec2(0.8, 0.6) * cos(dot(vFlow, vec2(0.8, 0.6)) * 3.1 + uWind * 1.9) * 0.06
          + vec2(-0.5, 0.86) * cos(dot(vFlow, vec2(-0.5, 0.86)) * 5.3 + uWind * 2.6 + sin(vFlow.x * 1.7)) * 0.05
          + vec2(0.2, -0.98) * cos(dot(vFlow, vec2(0.2, -0.98)) * 8.7 + uWind * 3.3 + sin(vFlow.y * 2.3)) * 0.035
          + vec2(-0.93, -0.36) * cos(dot(vFlow, vec2(-0.93, -0.36)) * 1.4 + uWind * 0.9) * 0.035;
        slope *= clamp(1.0 - length(vViewPosition) / 130.0, 0.15, 1.0);
        vec3 waveN = normalize(vec3(-slope.x, 1.0, -slope.y));
        normal = normalize((viewMatrix * vec4(waveN, 0.0)).xyz);`)
      .replace("#include <opaque_fragment>", `
        float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight = mix(outgoingLight, uSky * (0.85 + 1.6 * slope.x), 0.1 + fres * 0.72);
        diffuseColor.a += fres * diffuseColor.a * (1.0 - diffuseColor.a);
        if (uRain > 0.03) outgoingLight += uSky * rainRings(vFlow, uTime) * uRain * 0.55;
        if (uIce > 0.0) { outgoingLight = mix(outgoingLight, vec3(0.72, 0.8, 0.86) * (0.35 + uSky.b), uIce * 0.7); diffuseColor.a = mix(diffuseColor.a, 0.96, uIce); }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `water${shore}`;
  return material;
}

// ---------------------------------------------------------------- deraza oynasi
/** Shaffof, biroz ko'kimtir shisha: qiya qaralganda osmon aks etadi, tik qaralganda ichkari ko'rinadi. */
export function glass() {
  const material = new THREE.MeshStandardMaterial({ color: 0x86c2e4, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSky = skyColor;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uSky;")
      .replace("#include <opaque_fragment>", `
        vec3 eyeDir = normalize(vViewPosition);
        float fres = pow(1.0 - clamp(abs(dot(normal, eyeDir)), 0.0, 1.0), 3.0);
        // oynadagi qiya yaltiroq yo'llar
        float streak = smoothstep(0.93, 1.0, sin((vViewPosition.x + vViewPosition.y * 1.6) * 3.4));
        outgoingLight = mix(outgoingLight, uSky * 1.15, clamp(0.42 + fres, 0.0, 1.0)) + streak * 0.12;
        diffuseColor.a = clamp(diffuseColor.a + fres * 0.55 + streak * 0.1, 0.0, 0.85);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => "glass";
  return material;
}

// ---------------------------------------------------------------- yumshoq chetli tasma (yo'l, anhor)
/**
 * path: [{ x, z, hw }]; profile: [[ko'paytma, qo'shimcha, alfa, yorqinlik]] - ko'ndalang kesim.
 * Chetdagi (alfa 0) nuqtalar notekis: tasma chizg'ich bilan chizilgandek bo'lmaydi.
 */
export function ribbon(path, profile, { y = 0.01, ragged = 0.35 } = {}) {
  const pos = [], col = [], nor = [], idx = [], n = profile.length;
  path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1, sx = -(b.z - a.z) / len, sz = (b.x - a.x) / len;
    profile.forEach(([k, add, alpha, shade], j) => {
      const wobble = alpha === 0 ? (noise(p.x * 0.6 + j * 9, p.z * 0.6) - 0.5) * 2 * ragged : 0;
      const off = k * p.hw + add + wobble * Math.sign(k), x = p.x + sx * off, z = p.z + sz * off;
      const tone = shade * (0.9 + noise(x * 0.35, z * 0.35) * 0.2);
      pos.push(x, height(x, z) + y, z);
      nor.push(0, 1, 0);
      col.push(tone, tone, tone, alpha);
    });
  });
  for (let i = 0; i < path.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

/** Yo'l, loy qirg'oq: chetlari yerga singib ketadigan tuproq sirt. */
export function softSurface(order) {
  return new Surface({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 - order, polygonOffsetUnits: -1 - order });
}

function disc(x, z, rx, rz, stops, { y, ragged = 0.12, seed = 3 } = {}) {
  const seg = 48, pos = [x, height(x, z) + y, z], nor = [0, 1, 0], col = [stops[0][2], stops[0][2], stops[0][2], stops[0][1]], idx = [];
  stops.slice(1).forEach(([k, alpha, shade]) => {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU, w = 1 + (noise(Math.cos(a) * 2.5 + seed, Math.sin(a) * 2.5) - 0.5) * 2 * ragged;
      const px = x + Math.cos(a) * rx * k * w, pz = z + Math.sin(a) * rz * k * w;
      pos.push(px, height(px, pz) + y, pz);
      nor.push(0, 1, 0);
      col.push(shade, shade, shade, alpha);
    }
  });
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
  for (let r = 0; r < stops.length - 2; r++)
    for (let i = 0; i < seg; i++) {
      const a = 1 + r * seg + i, b = 1 + r * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

/** Anhor (Amudaryodan chiqqan katta kanal), ko'l va choyxona yonidagi hovuz. */
function waterBodies(scene) {
  const add = (geometry, material, order) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  };
  const mud = softSurface(2), flow = water({ shore: true });

  const path = [];
  for (let z = ANHOR.z0; z <= ANHOR.z1; z += 3) {
    const end = Math.min(1, (z - ANHOR.z0) / 30, (ANHOR.z1 - z) / 30);
    path.push({ x: anhorX(z), z, hw: ANHOR.half * (0.15 + 0.85 * end) + (noise(z / 11, 4) - 0.5) * 0.9 });
  }
  add(paint(ribbon(path, [[-1, -2.6, 0, 1], [-1, -0.7, 1, 0.9], [-0.5, 0, 1, 0.5], [0.5, 0, 1, 0.5], [1, 0.7, 1, 0.9], [1, 2.6, 0, 1]], { y: 0.02, ragged: 0.9 }), "tuproq", 0xc8b49a), mud, 1);
  add(ribbon(path, [[-1, -0.15, 0, 1.25], [-0.72, 0, 0.92, 1.05], [0, 0, 1, 0.75], [0.72, 0, 0.92, 1.05], [1, 0.15, 0, 1.25]], { y: 0.045, ragged: 0.25 }), flow, 3);

  add(paint(disc(KOL.x, KOL.z, KOL.rx, KOL.rz, [[0, 1, 0.5], [0.85, 1, 0.55], [1.02, 1, 0.9], [1.3, 0, 1]], { y: 0.022 }), "tuproq", 0xc8b49a), mud, 1);
  add(disc(KOL.x, KOL.z, KOL.rx, KOL.rz, [[0, 1, 0.72], [0.62, 1, 0.88], [0.88, 0.85, 1.15], [1.0, 0, 1.3]], { y: 0.048 }), flow, 3);

  // hovuz: tosh chegarali
  const { x, z, r } = HOVUZ, y = height(x, z);
  const rim = [];
  for (const [a, b] of [[r + 0.42, 0], [r + 0.42, 0.34], [r + 0.3, 0.4], [r, 0.4], [r, 0.1]]) rim.push(new THREE.Vector2(a, b));
  const stone = paint(new THREE.LatheGeometry(rim.reverse(), 36), "tosh", 0xd8cfc0);
  const wall = add(stone, new Surface({ side: THREE.DoubleSide }), 0);
  wall.position.set(x, y, z);
  wall.castShadow = true;
  add(paint(new THREE.CircleGeometry(r, 36).rotateX(-Math.PI / 2).translate(x, y + 0.03, z), "tuproq", 0x6a5c48), new Surface(), 0);
  add(new THREE.CircleGeometry(r + 0.02, 36).rotateX(-Math.PI / 2).translate(x, y + 0.3, z), water({ color: 0x3f7468, opacity: 0.82 }), 3);

  // anhor ustidagi yog'och ko'prik
  const bx = anhorX(ANHOR.bridge), bz = ANHOR.bridge, wood = new Surface();
  const box = (w, h, d, px, py, pz, set = "taxta", tint = 0xcdb394) => {
    const mesh = add(paint(new THREE.BoxGeometry(w, h, d), set, tint), wood, 0);
    mesh.position.set(px, py, pz);
    mesh.castShadow = true;
  };
  for (let i = -15; i <= 15; i++) box(0.4, 0.07, 3.9, bx + i * 0.43, 0.075 + (i % 2) * 0.004, bz);
  for (const side of [-1.95, 1.95]) {
    box(13.6, 0.09, 0.1, bx, 0.95, bz + side, "yogoch", 0xb89a78);
    box(13.6, 0.06, 0.07, bx, 0.55, bz + side, "yogoch", 0xb89a78);
    for (let i = -6.6; i <= 6.6; i += 2.2) box(0.14, 1.05, 0.14, bx + i, 0.5, bz + side, "yogoch", 0x9a7c5e);
  }
}

// ================================================================ sholipoya va qovun poliz
/** Ba'zi qo'shni dalalar boshqacha ko'rinadi (o'yin uchun ular baribir "qo'shni ekini"). */
export function fieldKind(field) {
  const h = hash(field.x * 0.131, field.z * 0.173);
  if (field.crop === "paxta_dala" && h < 0.34) return "sholi";
  if (field.crop === "bugdoy_dala" && h < 0.2) return "qovun";
  return null;
}

function specialFields(scene, map) {
  const rnd = random(55);
  const rice = bladeShape(44, { blades: 5, tall: 0.42, width: 0.012, spread: 0.09, lean: 0.35 });
  const riceMaterial = grassMaterial(0.09, "grass"), paddy = water({ color: 0x5e7a5a, opacity: 0.8 });
  const bunds = [[32.3, 0.7], [0.7, 32.3]].map(([w, d]) => paint(new THREE.BoxGeometry(w, 0.2, d), "tuproq", 0xd0bca0)), soil = new Surface();
  const sheet = new THREE.PlaneGeometry(31, 31).rotateX(-Math.PI / 2);
  const melon = paint(new THREE.IcosahedronGeometry(1, 1), null, 0xffffff, 0.6), skin = new Surface();
  const melonTones = [0xd8b446, 0xc9a33a, 0xe4c86a, 0x9a9a3c, 0x2f5a24].map((c) => new THREE.Color(c));
  const vineShape = (() => {
    const b = builder();
    for (let i = 0; i < 4; i++) {
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + (rnd() - 0.5) * 0.7, rnd() * TAU, 0, "YXZ"));
      b.card(V((rnd() - 0.5) * 0.9, 0.09 + rnd() * 0.08, (rnd() - 0.5) * 0.9), 0.85, 0.85, turn, V(0, 1, 0), 0.85 + rnd() * 0.3);
    }
    return b.done();
  })();
  const green = [0x74962e, 0x668a28, 0x809e36].map((c) => new THREE.Color(c));

  const batch = (geometry, material, count, place) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    for (let i = 0; i < count; i++) place(mesh, i);
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  for (const f of map.fields) {
    const kind = fieldKind(f);
    if (!kind) continue;
    const y = height(f.x, f.z);
    if (kind === "sholi") {
      const plane = new THREE.Mesh(sheet, paddy);
      plane.position.set(f.x, y + 0.075, f.z);
      scene.add(plane);
      bunds.forEach((bund, k) => batch(bund, soil, 2, (mesh, i) => {
        const side = i % 2 ? 15.8 : -15.8;
        mesh.setMatrixAt(i, compose(f.x + (k ? side : 0), y + 0.08, f.z + (k ? 0 : side), 0, 1));
      }));
      const cols = phone ? 13 : 19, rows = phone ? 26 : 42;
      batch(rice, riceMaterial, cols * rows, (mesh, i) => {
        const x = f.x - 14.6 + (i % cols) * (29.2 / (cols - 1)) + (rnd() - 0.5) * 0.25, z = f.z - 14.8 + Math.floor(i / cols) * (29.6 / (rows - 1));
        mesh.setMatrixAt(i, compose(x, y + 0.02, z, rnd() * TAU, 1.0 + rnd() * 0.45));
        mesh.setColorAt(i, green[i % 3]);
      });
    } else {
      batch(vineShape, leafMaterial("qovunbarg"), 130, (mesh, i) => {
        mesh.setMatrixAt(i, compose(f.x - 13.5 + (i % 10) * 3 + (rnd() - 0.5) * 1.4, y, f.z - 14 + Math.floor(i / 10) * 2.3 + (rnd() - 0.5), rnd() * TAU, 0.9 + rnd() * 0.6));
      });
      batch(melon, skin, 110, (mesh, i) => {
        const tone = melonTones[Math.floor(rnd() * melonTones.length)], long = tone === melonTones[4] ? 1 : 1.55, s = 0.11 + rnd() * 0.06;
        const x = f.x - 13.5 + (i % 10) * 3 + (rnd() - 0.5) * 1.8, z = f.z - 14 + Math.floor(i / 10) * 2.8 + (rnd() - 0.5);
        mesh.setMatrixAt(i, compose(x, y + s * 0.85, z, rnd() * TAU, s * long, s, s));
        mesh.setColorAt(i, tone);
      });
    }
  }
}

// ================================================================ yovvoyi o'simlik va hovlilar
function wildAndYards(scene, map, detail) {
  const rnd = random(123);
  const keepOut = ["Rais uyi", "Katta bozor", "Choyxona", "Chorva bozori", "So‘yishxona", "Hovlingiz", "Tomorqa", "Uyingiz ichida", "Shahar", "Oqtepa qo‘rg‘oni", "Qumqal’a", "Yangiqal’a"];
  const rects = [
    ...map.plots.map((p) => ({ x: p.x, z: p.z, w: p.w + 2, d: p.d + 2 })),
    ...map.fields.map((f) => ({ x: f.x, z: f.z, w: 34, d: 34 })),
    ...map.roads.map((r) => ({ x: r.x, z: r.z, w: r.w + 2.4, d: r.d + 2.4 })),
    ...map.places.filter(([n]) => keepOut.includes(n)).map(([, x0, x1, z0, z1]) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0 + 2, d: z1 - z0 + 2 })),
  ];
  const free = (x, z) => !inWater(x, z, 0.6) && !nearDitch(x, z, 1.4) && !rects.some((r) => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2);
  const list = [];
  const add = (species, x, z, s) => list.push({ species, x, z, s, rot: rnd() * TAU });

  // yantoq va shuvoq: bo'sh yerlarda to'da-to'da
  for (let n = 0, tries = 0; n < (phone ? 1300 : 2600) && tries < 40000; tries++) {
    const x = (rnd() - 0.5) * 960, z = (rnd() - 0.5) * 960;
    if (noise(x / 17, z / 17) < 0.55 || !free(x, z) || height(x, z) > 55) continue;
    add(noise(x / 70 + 5, z / 70) < 0.5 ? "yantoq" : "shuvoq", x, z, 0.65 + rnd() * 0.9);
    n++;
  }
  // yulg'un: suv bo'ylari
  for (let z = ANHOR.z0 + 8; z < ANHOR.z1 - 8; z += 6.5)
    for (const side of [-1, 1]) {
      const x = anhorX(z) + side * (7 + rnd() * 5);
      if (noise(z / 21, side * 9) > 0.45 && Math.abs(z - ANHOR.bridge) > 7) add("yulgun", x, z + rnd() * 3, 0.8 + rnd() * 0.7);
    }
  for (let i = 0; i < 26; i++) {
    const a = rnd() * TAU, k = 1.3 + rnd() * 0.6;
    add(i % 3 ? "yulgun" : "saksovul", KOL.x + Math.cos(a) * KOL.rx * k, KOL.z + Math.sin(a) * KOL.rz * k, 0.8 + rnd() * 0.6);
  }
  // hovlilar: old devor tagida gul va rayhon
  const flowers = ["gul", "sargul", "rayhon"];
  for (const gate of map.items.filter((i) => i.name === "darvoza_tomli" && !i.mine)) {
    const inward = -Math.cos(gate.rot), kind = flowers[Math.floor(hash(gate.x, gate.z) * 3)];
    for (const side of [-1, 1])
      for (let t = 2.5; t < 6; t += 0.55)
        if (rnd() < 0.8) add(t % 1.65 < 0.55 ? "rayhon" : kind, gate.x + side * t, gate.z + inward * (0.6 + rnd() * 0.2), 0.75 + rnd() * 0.45);
  }
  // o'z hovlimiz va choyxona atrofi
  for (const side of [-1, 1])
    for (let t = 2.7; t < 5.3; t += 0.45) add(t > 4 ? "sargul" : side < 0 ? "gul" : "rayhon", side * t, -13.9 + rnd() * 0.25, 0.8 + rnd() * 0.35);
  for (let t = -17; t < 17; t += 0.7) if (Math.abs(t) > 3 && noise(t, 2) > 0.35) add(noise(t / 3, 8) < 0.5 ? "gul" : "sargul", t, 6.4 + rnd() * 0.2, 0.7 + rnd() * 0.4);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU;
    if (noise(i * 0.7, 4) > 0.45) add(i % 2 ? "rayhon" : "sargul", HOVUZ.x + Math.cos(a) * (HOVUZ.r + 0.85), HOVUZ.z + Math.sin(a) * (HOVUZ.r + 0.85), 0.7 + rnd() * 0.4);
  }
  plant(scene, list, detail, { cell: 48 });
  yardThings(scene, map);
}

/** Xumlar va o'tin g'aramlari: hovli burchaklarida. */
function yardThings(scene, map) {
  const rnd = random(321);
  const profile = [[0, 0], [0.15, 0], [0.27, 0.17], [0.26, 0.38], [0.13, 0.52], [0.12, 0.57], [0.16, 0.61]].map(([a, b]) => new THREE.Vector2(a, b));
  const jar = paint(new THREE.LatheGeometry(profile, 12), "loy", 0xd0885c, 0.75);
  const log = paint(new THREE.CylinderGeometry(0.055, 0.065, 0.85, 6).rotateZ(Math.PI / 2), "postloq", 0xd4b08c);
  const jars = [], logs = [];
  const gates = map.items.filter((i) => i.name === "darvoza_tomli");
  for (const plot of map.plots) {
    const gate = gates.find((g) => Math.abs(g.x - plot.x) < plot.w / 2 && Math.abs(Math.abs(g.z - plot.z) - plot.d / 2) < 0.5);
    if (!gate) continue;
    const front = gate.z - Math.sign(gate.z - plot.z) * 0.75, side = hash(plot.x, plot.z) < 0.5 ? -1 : 1;
    const jx = plot.x + side * (plot.w / 2 - 0.8), lx = plot.x - side * (plot.w / 2 - 1.1);
    for (let i = 0; i < 1 + Math.floor(rnd() * 3); i++) jars.push([jx - side * i * 0.55, front + (rnd() - 0.5) * 0.25, 0.75 + rnd() * 0.5]);
    for (let row = 0; row < 3; row++)
      for (let k = 0; k < 5 - row; k++) logs.push([lx + (rnd() - 0.5) * 0.07, 0.06 + row * 0.105, front - 0.27 + k * 0.125 + row * 0.062, (rnd() - 0.5) * 0.12]);
  }
  const put = (geometry, data, place) => {
    const mesh = new THREE.InstancedMesh(geometry, new Surface(), data.length);
    data.forEach((d, i) => mesh.setMatrixAt(i, place(d)));
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  };
  put(jar, jars, ([x, z, s]) => compose(x, height(x, z), z, x * 3, s));
  put(log, logs, ([x, y, z, turn]) => compose(x, height(x, z) + y, z, turn, 1));
}

// ================================================================ osmon va uzoq manzara
/** Osmondagi quyosh (tunda oy): yo'nalish, rang va kunduz darajasi. main.js har kadrda yangilaydi. */
export const quyosh = { dir: { value: new THREE.Vector3(0, 1, 0) }, color: { value: new THREE.Color(0xfff0d8) }, day: { value: 1 } };

function buildSky(scene) {
  const n = 128, data = new Uint8Array(n * n * 4), rnd = random(8);
  // takrorlanadigan bulut shovqini
  const grids = [4, 8, 16, 32].map((size) => ({ size, v: Array.from({ length: size * size }, () => rnd()) }));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let value = 0;
      grids.forEach(({ size, v }, o) => {
        const fx = (x / n) * size, fy = (y / n) * size, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, w = fy - iy;
        const at = (i, j) => v[(j % size) * size + (i % size)];
        const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u, b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
        value += (a + (b - a) * w) * [0.52, 0.27, 0.14, 0.07][o];
      });
      data.set([value * 255, value * 255, value * 255, 255], (y * n + x) * 4);
    }
  const clouds = new THREE.DataTexture(data, n, n);
  clouds.wrapS = clouds.wrapT = THREE.RepeatWrapping;
  clouds.magFilter = clouds.minFilter = THREE.LinearFilter;
  clouds.needsUpdate = true;
  skyColor.value = scene.fog.color; // kecha-kunduz bilan birga o'zgaradi
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSky: skyColor, uWind: wind, uClouds: { value: clouds }, uCloud: weather.uCloud, uDark: weather.uDark, uSun: quyosh.dir, uSunColor: quyosh.color, uDay: quyosh.day },
    vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform vec3 uSky, uSun, uSunColor; uniform float uWind, uCloud, uDark, uDay; uniform sampler2D uClouds; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 colour = mix(uSky, uSky * vec3(0.3, 0.52, 0.96), pow(smoothstep(0.0, 0.62, h), 0.75));
        float s = max(dot(d, uSun), 0.0);
        // quyosh tomonidagi ufq iliq tuman: quyosh pastlagan sari kuchayadi
        float low = 1.0 - smoothstep(0.05, 0.5, uSun.y);
        float up = smoothstep(0.02, 0.3, uDay); // shomda ham nur so'nib qolmaydi
        colour = mix(colour, uSunColor, pow(s, 2.0) * pow(1.0 - min(h, 1.0), 3.0) * (0.12 + 0.75 * low) * up * (1.0 - uCloud));
        vec2 uv = d.xz / (h + 0.28) * 0.23 + vec2(uWind * 0.0016, uWind * 0.0007);
        // yuqoridagi yupqa patsimon bulutlar
        float wisp = texture2D(uClouds, uv * vec2(0.8, 1.9) + vec2(0.41, 0.13)).r;
        colour = mix(colour, mix(uSky * 1.15, vec3(0.86, 0.88, 0.92), up), smoothstep(0.5, 0.78, wisp) * smoothstep(0.1, 0.45, h) * 0.22);
        // to'p bulutlar: quyoshga qaragan tomoni oppoq, orqa tomoni ko'kimtir soya
        float c = texture2D(uClouds, uv).r * 0.62 + texture2D(uClouds, uv * 2.9).r * 0.26 + texture2D(uClouds, uv * 8.3).r * 0.12;
        vec2 toward = uv + normalize(uSun.xz + vec2(0.001)) * 0.022;
        float c2 = texture2D(uClouds, toward).r * 0.62 + texture2D(uClouds, toward * 2.9).r * 0.26 + texture2D(uClouds, toward * 8.3).r * 0.12;
        float cover = smoothstep(0.515, 0.64, c) * smoothstep(0.015, 0.16, h);
        float lit = clamp(0.56 + (c - c2) * 5.5 - smoothstep(0.6, 0.8, c) * 0.22, 0.0, 1.0);
        vec3 bright = mix(uSky * 1.28, mix(vec3(0.97, 0.95, 0.92), uSunColor * 1.05, low * 0.75), up);
        vec3 shade = mix(uSky * 0.96, uSky * 0.7 + vec3(0.2, 0.2, 0.23), up);
        colour = mix(colour, mix(shade, bright, lit), cover * 0.93);
        // bulutli havo: butun osmonni qoplaydigan og'ir bulut qatlami
        float heavy = texture2D(uClouds, uv * 1.7 + vec2(uWind * 0.004, 0.3)).r * 0.6 + c * 0.4;
        colour = mix(colour, uSky * (0.72 + 0.6 * heavy) * (1.0 - 0.38 * uDark * (1.0 - heavy)), uCloud * smoothstep(-0.02, 0.12, d.y) * 0.95);
        // quyosh (tunda oy): disk, atrofidagi nur; bulut to'sadi
        float open = (1.0 - uCloud) * (1.0 - cover * 0.75);
        vec3 sunlit = mix(uSunColor, vec3(1.0), 0.45);
        float disk = smoothstep(0.99962, 0.99978, s) * open;
        colour += uSunColor * (pow(s, 1200.0) * 0.7 + pow(s, 90.0) * 0.28 + pow(s, 8.0) * 0.1) * open * up;
        colour = mix(colour, mix(vec3(0.75, 0.8, 0.9), sunlit * 1.2, up), disk);
        colour += vec3(0.12, 0.15, 0.22) * pow(s, 200.0) * open * (1.0 - up);
        // yulduzlar
        vec3 cell = floor(d * 230.0);
        float star = step(0.9972, fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453));
        colour += vec3(0.75) * star * (1.0 - smoothstep(0.0, 0.35, uDay)) * smoothstep(0.04, 0.3, h) * open;
        gl_FragColor = vec4(colour, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), material);
  dome.renderOrder = 10; // eng oxirida: uylar va yer ortidagi osmon piksellari hisoblanmaydi
  dome.frustumCulled = false;
  scene.add(dome);
  return dome;
}

/** Ufq: qumtepalar halqasi va undan narida yalang'och toshli tizma (Sulton Uvays kabi). */
function buildHorizon(scene) {
  const ring = (r0, r1, peak, colors, flat) => {
    const g = new THREE.PlaneGeometry(1, 1, 300, 8);
    const pos = g.attributes.position, uv = g.attributes.uv, tone = new Float32Array(pos.count * 3);
    const color = new THREE.Color(), low = new THREE.Color(colors[0]), high = new THREE.Color(colors[1]);
    for (let i = 0; i < pos.count; i++) {
      const a = uv.getX(i) * TAU, t = uv.getY(i), cx = Math.cos(a), cz = Math.sin(a);
      const r = r0 + t * (r1 - r0) + (noise(cx * 7 + 3, cz * 7 + t * 4) - 0.5) * 60;
      const h = Math.max(0, Math.sin(t * Math.PI)) ** 0.85 * peak(a, cx, cz, t);
      pos.setXYZ(i, cx * r, h - 2, cz * r);
      color.copy(low).lerp(high, Math.min(1, h / 45) * 0.8 + noise(cx * 30, cz * 30 + t * 9) * 0.3).toArray(tone, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(tone, 3));
    g.computeVertexNormals();
    const rock = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: flat, roughness: 1, side: THREE.DoubleSide });
    rock.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vRock;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRock = position;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec3 vRock;
          float rHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float rNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(rHash(i), rHash(i + vec2(1.0, 0.0)), f.x), mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), f.x), f.y);
          }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          float along = atan(vRock.z, vRock.x) * length(vRock.xz);
          float gully = rNoise(vec2(along / 17.0, vRock.y / 46.0)) * 0.65 + rNoise(vec2(along / 5.5, vRock.y / 14.0)) * 0.35;
          float band = sin(vRock.y * 0.55 + rNoise(vec2(along / 38.0, 1.7)) * 9.0);
          diffuseColor.rgb *= 0.66 + 0.62 * gully + 0.09 * band;`);
    };
    rock.customProgramCacheKey = () => "horizon";
    const hills = new THREE.Mesh(g, rock);
    hills.renderOrder = 2;
    scene.add(hills);
  };
  ring(640, 880, (a, x, z, t) => 5 + 20 * noise(x * 11 + t * 3, z * 11) + 9 * noise(x * 29, z * 29 + t * 6), [0xc8ab7c, 0xdcc394], false);
  // tizma faqat bir tomonda baland: shimoli-sharq
  ring(940, 1140, (a, x, z, t) => {
    const side = THREE.MathUtils.smoothstep(x * 0.7 - z * 0.7, -0.2, 0.75);
    return 14 + side * (30 + 75 * (1 - Math.abs(noise(x * 9, z * 9 + t) * 2 - 1)) + 22 * noise(x * 31, z * 31));
  }, [0x8d7a66, 0x6f6660], true);
}

// ================================================================ hammasi
/** Daraxtlar, suv, dalalar, hovlilar, osmon va ufq. update() har kadrda chaqiriladi. */
export function buildNature(scene, map, detail) {
  const trees = map.items
    .filter((i) => i.name === "urik" || i.name === "terak" || i.name === "archa")
    .map((i) => ({ species: treeSpecies(i), x: i.x, z: i.z, rot: i.rot, s: i.scale, item: i }));
  plant(scene, trees, detail);
  reeds(scene, map, detail);
  waterBodies(scene);
  specialFields(scene, map);
  wildAndYards(scene, map, detail);
  buildHorizon(scene);
  const dome = buildSky(scene);
  return {
    trees,
    update(eye) {
      wind.value = performance.now() / 1000;
      dome.position.set(eye.x, 0, eye.z);
    },
  };
}
