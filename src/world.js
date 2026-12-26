// Sahna: modellar, yer, uzoq-yaqin (LOD) korinishlar va asalari uyalari.
import * as THREE from "three";
import { quality } from "./sifat.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { retry } from "./yuklash.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { height, noise, HALF, WORLD, SOLID } from "./layout.js";
import { HOUSES } from "./houses.js";
import { Surface, Ground, paint, dress, sample, prepare, loadSurfaces, SURFACE_STEPS } from "./material.js";
import { buildNature, buildGrass, fieldKind, inWater, ribbon, softSurface, HOVUZ } from "./tabiat.js";
import { nearDitch, nearestChannel } from "./suvtarmogi.js";
import { CITY } from "./shahar-reja.js";

// near: shu masofagacha toliq model; lod: uzoqdagi sodda shakl; far: sodda shakl chegarasi
const HOUSE = { near: 55, lod: "house", far: 700 };
const CROP = { near: 38, shadow: false };
const TOOL = { near: 45 };
const VIEW = {
  uy: HOUSE, qoshni_uy: HOUSE, uy_kichik: HOUSE, uy_ayvonli: HOUSE, uy_burchak: HOUSE, uy_tunuka: HOUSE, uy_ikki_qavat: HOUSE, choyxona: HOUSE,
  ombor: HOUSE, ogil: { near: 80, lod: "box", far: 420 },
  loy_devor: { near: 40, lod: "box", far: 420 }, darvoza_tomli: { near: 70, lod: "box", far: 300 },
  tok: { near: 22, lod: "vine", far: 320 },
  tosh: { near: 170 }, garam: { near: 70, lod: "cone", far: 300 },
  panjara: { near: 70 }, ariq: { near: 40, shadow: false }, koprik: { near: 140 }, egat: { near: 55, shadow: false },
  asal_uya: { near: 90 }, rasta: { near: 55, lod: "box", far: 260 }, sori: { near: 80 }, oshxona: { near: 80, lod: "box", far: 220 },
  quduq: { near: 100 }, tandir: { near: 80 }, arava: { near: 90 },
  // shahar binolari kam uchburchakli: uzoqdan ham to'liq ko'rinadi
  sh_devor: { near: 900 }, sh_burj: { near: 900 }, sh_darvoza: { near: 900 }, sh_minora: { near: 1300 }, sh_madrasa: { near: 800 },
  sh_gumbaz: { near: 800 }, sh_saroy: { near: 800 }, sh_chodir: { near: 300 }, sh_bayroq: { near: 300 },
  bugdoy: CROP, pomidor: CROP, karam: CROP, qovun: CROP, sabzi: CROP, piyoz: CROP, bugdoy_yosh: CROP, nihol: CROP, pomidor_yosh: CROP,
  ketmon: TOOL, belkurak: TOOL, leyka: TOOL,
  uy_oila: { near: 400 }, karavot: TOOL, xontaxta: TOOL, sandiq: TOOL, pech: { near: 90 }, javon: TOOL, gilam: TOOL, choynak: TOOL, non: TOOL,
};
const CELL = 32;

export async function loadModels(names, onProgress) {
  const loader = new GLTFLoader();
  // rasmlar bu yerda o'qilmaydi: ular bir marta, massiv-teksturaga yuklanadi (material.js)
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  loader.register(() => ({ name: "OYIN_rasmsiz", loadTexture: () => Promise.resolve(blank.clone()) }));
  let done = 0;
  const step = () => onProgress(++done / (names.length + SURFACE_STEPS));
  const textures = loadSurfaces(step);
  const entries = await Promise.all(names.map(async (name) => {
    const gltf = await retry(() => loader.loadAsync(`models/glb/${name}.glb`));
    prepare(gltf, name);
    step();
    return [name, gltf.scene];
  }));
  await textures;
  return Object.fromEntries(entries);
}

/** Sirt materiali: model geometriyasida o'z teksturasi chiqadi, boshqasida `color`. */
export const clay = (color = 0xffffff, extra) => new Surface({ color, roughness: 0.94, metalness: 0, side: THREE.DoubleSide, ...extra });

const up = new THREE.Vector3(0, 1, 0);
const quat = new THREE.Quaternion();
const compose = (m, x, y, z, rot, sx = 1, sy = 1, sz = 1) => m.compose(new THREE.Vector3(x, y, z), quat.setFromAxisAngle(up, rot), new THREE.Vector3(sx, sy, sz));

/** Modelning bo'laklari bitta shaklga qo'shiladi (chizish buyrug'i bo'lak soniga kamayadi). Mos kelmasa bo'lak-bo'lak qoladi. */
export function joined(model) {
  model.updateMatrixWorld(true);
  const list = [];
  model.traverse((n) => { if (n.isMesh) list.push(n.geometry.clone().applyMatrix4(n.matrixWorld)); });
  if (list.length < 2) return list;
  const look = (g) => `${!!g.index} ` + Object.entries(g.attributes).map(([k, a]) => `${k}:${a.itemSize}:${a.array.constructor.name}:${a.normalized}`).sort().join();
  if (list.some((g) => look(g) !== look(list[0]))) return list;
  const one = mergeGeometries(list);
  return one ? [one] : list;
}

// ---------------------------------------------------------------- uzoqdagi sodda shakllar
const plain = (g) => (g.index ? g.toNonIndexed() : g);
function farShape(kind, box, model) {
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const parts = [];
  const all = sample(model), side = (ny) => Math.abs(ny) < 0.3;
  const low = sample(model, (ny, h) => h < 0.25) ?? all, high = sample(model, (ny, h) => h > 0.6) ?? all;
  const walls = sample(model, side) ?? all, roof = sample(model, (ny, h) => ny > 0.3 && h > 0.55) ?? high;
  const add = (g, x, y, z, look) => { g.translate(x, y, z); parts.push(dress(plain(g), look)); };
  if (kind === "box") {
    add(new THREE.BoxGeometry(size.x, size.y, size.z), mid.x, mid.y, mid.z, walls);
  } else if (kind === "house") {
    const wall = size.y * 0.68;
    add(new THREE.BoxGeometry(size.x * 0.9, wall, size.z * 0.82), mid.x, wall / 2, mid.z, walls);
    const cap = new THREE.ConeGeometry(Math.SQRT1_2, size.y - wall, 4);
    cap.rotateY(Math.PI / 4);
    cap.scale(size.x, 1, size.z * 0.95);
    add(cap, mid.x, wall + (size.y - wall) / 2, mid.z, roof);
  } else if (kind === "cone") {
    add(new THREE.ConeGeometry(size.x * 0.42, size.y * 0.92, 6), 0, size.y * 0.54, 0, high);
  } else if (kind === "vine") {
    // ishkom usti: tok barglari yashil
    parts.push(paint(plain(new THREE.BoxGeometry(size.x * 0.85, 0.3, size.z * 0.85)).translate(mid.x, size.y * 0.86, mid.z), "maysa", 0x86a85a));
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.12, size.y * 0.85, 0.12), s * size.x * 0.42, size.y * 0.42, 0, low);
  }
  const merged = mergeGeometries(parts);
  merged.computeVertexNormals();
  return merged;
}

// ---------------------------------------------------------------- yaqinda toliq, uzoqda sodda
class Detail {
  constructor() { this.list = []; this.last = new THREE.Vector3(1e9, 0, 0); }
  update(eye, force) {
    if (!force && eye.distanceTo(this.last) < 5) return;
    this.last.copy(eye);
    for (const g of this.list) {
      const d = Math.hypot(eye.x - g.x, eye.y * 0.8, eye.z - g.z) - g.r;
      g.apply(d < g.near * quality.lod, d < g.far);
    }
  }
}

function placeItems(scene, models, items, detail) {
  const cells = new Map(), sizes = new Map();
  // yengil narsalar kattaroq katakka yig'iladi: chizish buyrug'i keskin kamayadi, ortiqcha uchburchak sezilmaydi
  const cellOf = (name) => {
    if (!sizes.has(name)) {
      let n = 0;
      models[name].traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
      sizes.set(name, n <= 150 ? CELL * 3 : n <= 500 ? CELL * 2 : CELL);
    }
    return sizes.get(name);
  };
  for (const item of items) {
    if (item.name === "urik" || item.name === "terak" || item.name === "archa") continue; // tabiat.js
    const cell = cellOf(item.name);
    const key = `${item.name}|${Math.floor(item.x / cell)}|${Math.floor(item.z / cell)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(item);
  }
  const materials = new Map(), shapes = new Map(), boxes = new Map(), pieces = new Map();
  const m = new THREE.Matrix4();
  for (const list of cells.values()) {
    const { name } = list[0];
    const model = models[name];
    if (!materials.has(name)) {
      materials.set(name, clay());
      model.updateMatrixWorld(true);
      boxes.set(name, new THREE.Box3().setFromObject(model));
    }
    const view = VIEW[name] ?? { near: 90 };
    const material = materials.get(name);
    const size = (it) => [(it.sx ?? 1) * it.scale, name === "egat" ? 1 : it.scale, it.scale * (name === "koprik" ? 2 : 1)];
    const make = (geometry) => {
      const inst = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((it, i) => inst.setMatrixAt(i, compose(m, it.x, height(it.x, it.z) + it.y, it.z, it.rot, ...size(it))));
      inst.computeBoundingSphere();
      inst.receiveShadow = true;
      scene.add(inst);
      return inst;
    };
    if (!pieces.has(name)) pieces.set(name, joined(model));
    const near = pieces.get(name).map((geometry) => {
      const inst = make(geometry);
      inst.castShadow = view.shadow !== false;
      return inst;
    });
    let far = null;
    if (view.lod) {
      if (!shapes.has(name)) shapes.set(name, farShape(view.lod, boxes.get(name), model));
      far = make(shapes.get(name));
    }
    const x = list.reduce((a, it) => a + it.x, 0) / list.length, z = list.reduce((a, it) => a + it.z, 0) / list.length;
    const r = Math.max(...list.map((it) => Math.hypot(it.x - x, it.z - z)));
    detail.list.push({
      x, z, r, near: view.near, far: view.far ?? 0,
      apply(isNear, inRange) {
        for (const inst of near) inst.visible = isNear;
        if (far) far.visible = !isNear && inRange;
      },
    });
  }
}

// ---------------------------------------------------------------- katta otizlar
// uzoqdan ko'rinadigan dala usti: [tekstura, rang koeffitsienti]
const FIELD = {
  bugdoy_dala: { top: 0.85, look: ["somon", 0xfff0c4] }, paxta_dala: { top: 0.62, look: ["maysa", 0xf0f4e4] },
  makka_dala: { top: 1.8, look: ["maysa", 0xd4ecc0] }, shudgor: { top: 0.16, look: ["tuproq", 0xc4b0a0] },
};

function slabShape(top, crop) {
  // makkajo'xori tik poyali: uchi notekis qatorlar
  if (crop === "makka_dala") return cornShape(top);
  const g = new THREE.PlaneGeometry(16, 16, 16, 8);
  g.rotateX(-HALF);
  const p = g.attributes.position, color = new Float32Array(p.count * 3);
  // [qator orasi balandligi, qator balandligi, qator orasi yorqinligi]
  const [low, high, dim] = { shudgor: [0.15, 1, 0.66], paxta_dala: [0.2, 0.85, 0.55], bugdoy_dala: [0.78, 0.92, 0.86] }[crop];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const edge = Math.abs(x) > 7.9 || Math.abs(z) > 7.9, row = Math.round(x + 8) % 2 === 1;
    const rough = noise(x * 0.7 + 3, z * 0.55 + 5);
    p.setY(i, edge ? 0.02 : top * (crop === "shudgor" ? (row ? high : low) : (row ? high : low) + 0.3 * rough));
    const shade = (row ? 1.08 : dim) * (0.82 + 0.36 * noise(x * 0.23 + 11, z * 0.19)) * (0.9 + 0.2 * rough);
    color.set([shade, shade, shade], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}

function cornShape(top) {
  const rows = 9, seg = 20, pos = [], nor = [], color = [], idx = [];
  for (let r = 0; r < rows; r++) {
    const z = -7.2 + r * 1.8, start = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const x = -7.8 + (15.6 * i) / seg, tall = noise(x * 1.9 + r * 7, r * 3.3), lean = (noise(x * 2.7, r * 9) - 0.5) * 0.5;
      const shade = 0.75 + 0.5 * noise(x * 0.5 + r, r);
      pos.push(x, 0.02, z, x, top * (0.62 + 0.55 * tall), z + lean);
      nor.push(0, 1, 0, 0, 1, 0);
      color.push(shade * 0.42, shade * 0.46, shade * 0.4, shade * (1 + 0.5 * tall), shade * (1.05 + 0.25 * tall), shade * 0.8);
    }
    // ikki tomoni ham ko'rinadi (normal yuqoriga qarab qoladi)
    for (let i = 0; i < seg; i++) {
      const a = start + i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d, a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(idx);
  return g;
}

function placeFields(scene, models, fields, detail) {
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const soilMaterial = clay(), soilShape = new THREE.PlaneGeometry(33, 33);
  soilShape.rotateX(-HALF);
  paint(soilShape, "tuproq", 0xe4d4c4);
  const soil = new THREE.InstancedMesh(soilShape, soilMaterial, fields.length);
  const m = new THREE.Matrix4();
  fields.forEach((f, i) => soil.setMatrixAt(i, compose(m, f.x, height(f.x, f.z) + 0.012, f.z, 0)));
  soil.receiveShadow = true;
  scene.add(soil);

  const chunks = new Map();
  for (const field of fields)
    for (const dx of [-8, 8])
      for (const dz of [-8, 8]) {
        if (fieldKind(field)) continue;
        const tile = { x: field.x + dx, z: field.z + dz, crop: field.crop, field };
        const key = `${tile.crop}|${Math.floor(tile.x / 96)}|${Math.floor(tile.z / 96)}`;
        if (!chunks.has(key)) chunks.set(key, []);
        chunks.get(key).push(tile);
      }

  const looks = {};
  for (const [crop, { top, look }] of Object.entries(FIELD)) {
    const grows = crop !== "shudgor"; // haydalgan yer faslda o'zgarmaydi
    looks[crop] = { material: clay(0xffffff, { crop: grows }), far: clay(0xffffff, { vertexColors: true, side: THREE.FrontSide, crop: grows }), slab: paint(slabShape(top, crop), ...look), mesh: null };
    if (crop !== "shudgor") { models[crop].updateMatrixWorld(true); models[crop].traverse((n) => { if (n.isMesh) looks[crop].mesh = n; }); }
  }

  const watered = new Map(), shaded = new THREE.Color();
  const shade = (t) => {
    t.far.setColorAt(t.at, shaded.copy(t.base).multiply(t.tint));
    t.far.instanceColor.needsUpdate = true;
    if (!t.near) return;
    for (let k = 0; k < 16; k++) t.near.setColorAt(k, t.tint);
    t.near.instanceColor.needsUpdate = true;
  };

  for (const tiles of chunks.values()) {
    const look = looks[tiles[0].crop];
    const far = new THREE.InstancedMesh(look.slab, look.far, tiles.length);
    const tone = new THREE.Color();
    tiles.forEach((t, i) => {
      far.setMatrixAt(i, compose(m, t.x, height(t.x, t.z) + 0.02, t.z, 0));
      // har bir dala o'z pishganligida: rangi biroz boshqacha
      const ripe = noise(Math.floor(t.x / 36) * 1.7, Math.floor(t.z / 36) * 2.3);
      far.setColorAt(i, tone.setRGB(0.82 + ripe * 0.36, 0.9 + ripe * 0.16, 0.86 + (1 - ripe) * 0.2));
      Object.assign(t, { base: tone.clone(), far, at: i, near: null, tint: new THREE.Color(1, 1, 1) });
      (watered.get(t.field) ?? watered.set(t.field, []).get(t.field)).push(t);
    });
    far.computeBoundingSphere();
    far.receiveShadow = true;
    scene.add(far);
    if (!look.mesh) continue;
    tiles.forEach((tile, i) => {
      let near = null, shown = false;
      detail.list.push({
        x: tile.x, z: tile.z, r: 8, near: 26, far: 1e9,
        apply(isNear) {
          if (isNear === shown) return;
          shown = isNear;
          if (isNear && !near) {
            near = new THREE.InstancedMesh(look.mesh.geometry, look.material, 16);
            for (let k = 0; k < 16; k++) {
              const x = tile.x - 6 + (k % 4) * 4, z = tile.z - 6 + Math.floor(k / 4) * 4;
              compose(m, x, height(x, z), z, ((k * 7) % 4) * HALF);
              near.setMatrixAt(k, m.multiply(look.mesh.matrixWorld));
            }
            near.computeBoundingSphere();
            near.receiveShadow = true;
            scene.add(near);
          }
          if (near && !tile.near) { tile.near = near; shade(tile); }
          if (near) near.visible = isNear;
          compose(m, tile.x, height(tile.x, tile.z) + 0.02, tile.z, 0);
          far.setMatrixAt(i, isNear ? zero : m);
          far.instanceMatrix.needsUpdate = true;
        },
      });
    });
  }

  // sug'orilgan otizning yeri qorayadi, ekini yashnaydi; suvsizi sarg'ayadi
  const plots = new Map(fields.map((f, i) => [f, i]));
  const white = new THREE.Color(1, 1, 1), dark = new THREE.Color(0.6, 0.57, 0.56), dry = new THREE.Color(1.1, 0.98, 0.8), green = new THREE.Color(0.8, 1.03, 0.82), tint = new THREE.Color();
  fields.forEach((f, i) => soil.setColorAt(i, white));
  return (field, k) => {
    soil.setColorAt(plots.get(field), tint.copy(white).lerp(dark, k));
    soil.instanceColor.needsUpdate = true;
    for (const t of watered.get(field) ?? []) {
      t.tint.copy(dry).lerp(green, k);
      shade(t);
    }
  };
}

// ---------------------------------------------------------------- yer va yollar
const smooth = THREE.MathUtils.smoothstep;

/** Yo'l tuproqli: chetlari yerga singib ketadi, g'ildirak izlari to'qroq. */
function buildRoads(scene, roads) {
  const material = softSurface(1);
  roads.forEach((r, i) => {
    const along = r.w >= r.d, length = along ? r.w : r.d, width = along ? r.d : r.w;
    const square = width > 10, hw = width / 2;
    const path = [];
    const steps = Math.max(1, Math.round(length / 2.5));
    for (let k = 0; k <= steps; k++) {
      const t = -length / 2 + (k * length) / steps;
      path.push({ x: along ? r.x + t : r.x, z: along ? r.z : r.z + t, hw });
    }
    const profile = square
      ? [[-1, -0.9, 0, 1], [-1, 0.4, 1, 1.02], [-0.5, 0, 1, 0.95], [0, 0, 1, 1.05], [0.5, 0, 1, 0.97], [1, -0.4, 1, 1.02], [1, 0.9, 0, 1]]
      : [[-1, -0.55, 0, 0.95], [-1, 0.2, 0.96, 1.05], [-0.48, 0, 1, 0.76], [0, 0, 0.94, 1.12], [0.48, 0, 1, 0.76], [1, -0.2, 0.96, 1.05], [1, 0.55, 0, 0.95]];
    const g = ribbon(path, profile, { y: 0.012 + i * 0.0004, ragged: 0.45 });
    paint(g, "yol", 0xfff2dc);
    const strip = new THREE.Mesh(g, material);
    strip.receiveShadow = true;
    scene.add(strip);
  });
}

/**
 * Voha yeri: maysa, oftobda qurigan joylar, sho'r dog'lari, toptalgan hovli va ko'chalar.
 * Chetdagi balandliklar - yalang'och tosh va qum.
 */
function buildGround(scene, map) {
  const cell = 4, size = 30, chunks = (WORLD * 2) / (cell * size);
  const material = new Ground();
  const vertices = [], indices = [];
  const color = new THREE.Color(), normal = new THREE.Vector3();
  const count = size + 1;
  const inside = (list, x, z, pad) => list.some((r) => Math.abs(x - r.x) < r.w / 2 + pad && Math.abs(z - r.z) < r.d / 2 + pad);
  const yards = [...map.plots, { x: 0, z: -16, w: 40, d: 20 }];
  for (let cz = 0; cz < chunks; cz++)
    for (let cx = 0; cx < chunks; cx++) {
      const pos = new Float32Array(count * count * 3), nor = new Float32Array(count * count * 3), col = new Float32Array(count * count * 3);
      const uvs = new Float32Array(count * count * 2), blend = new Float32Array(count * count * 3);
      const index = [];
      for (let j = 0; j < count; j++)
        for (let i = 0; i < count; i++) {
          const x = -WORLD + (cx * size + i) * cell, z = -WORLD + (cz * size + j) * cell, y = height(x, z);
          normal.set(height(x - 2, z) - height(x + 2, z), 4, height(x, z - 2) - height(x, z + 2)).normalize();
          const n = noise(x / 9, z / 9);
          const sand = smooth(y + n * 7, 4, 13);
          const rock = Math.max(1 - smooth(normal.y, 0.74, 0.93), smooth(y + noise(x / 23, z / 23) * 30, 46, 80));
          let soil = smooth(noise(x / 19 + 7, z / 19 + 3), 0.5, 0.78) * 0.85;
          // suv bo'yi yashil, uzog'i qurg'oq
          const wet = Math.max(1 - smooth(nearestChannel(x, z, 9)?.d ?? 9, 2, 9), inWater(x, z, 7) ? 1 : 0);
          const meadow = x > -184 && x < -12 && z > 174 && z < 324;
          const salt = !wet && !meadow && y < 2 && !inside(yards, x, z, 3) && !inside(map.roads, x, z, 1) ? smooth(noise(x / 29 + 11, z / 29 + 5) * 0.75 + noise(x / 7, z / 7) * 0.25, 0.63, 0.74) : 0;
          if (inside(yards, x, z, -1)) soil = Math.max(soil, 0.55 + n * 0.4);
          if (inside(map.roads, x, z, 2.5)) soil = Math.max(soil, 0.7);
          soil = Math.max(soil * (1 - wet * 0.8) * (meadow ? 0.45 : 1), salt);
          const shade = 0.86 + noise(x / 13, z / 13) * 0.26, dry = smooth(noise(x / 41 + 3, z / 41), 0.4, 0.72) * (1 - wet);
          color.setRGB(shade * (1 + 0.18 * dry), shade * (1 + 0.08 * dry), shade * (1 - 0.08 * dry));
          color.lerp(new THREE.Color(0.8, 1.08, 0.72), wet * 0.5);
          color.lerp(new THREE.Color(1.75, 1.82, 1.9), salt * 0.8);
          const k = (j * count + i) * 3;
          uvs.set([x / 2.4, z / 2.4], (j * count + i) * 2);
          blend.set([soil, rock, sand], k);
          pos.set([x, y - 0.006, z], k);
          normal.toArray(nor, k);
          color.toArray(col, k);
        }
      for (let j = 0; j < size; j++)
        for (let i = 0; i < size; i++) {
          const a = j * count + i, b = a + 1, c = a + count, d = c + 1;
          index.push(a, c, b, b, c, d);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      g.setAttribute("blend", new THREE.BufferAttribute(blend, 3));
      g.setIndex(index);
      const mesh = new THREE.Mesh(g, material);
      mesh.receiveShadow = true;
      mesh.renderOrder = 1; // uylardan keyin chiziladi: ular ostidagi yer hisoblanmaydi
      scene.add(mesh);
      // fizika uchun xuddi shu uchburchaklar
      const start = vertices.length / 3;
      for (const v of pos) vertices.push(v);
      for (const v of index) indices.push(v + start);
    }

  buildRoads(scene, map.roads);
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

// ---------------------------------------------------------------- asalari uyalari
function buildHives(scene, models, spots) {
  const lidShape = [], frameShape = [];
  models.uya_qopqoq.traverse((n) => n.isMesh && lidShape.push(n.geometry));
  models.romka.traverse((n) => n.isMesh && frameShape.push(n.geometry));
  const lidMaterial = clay(), frameMaterial = clay();
  const list = spots.map((s) => {
    const group = new THREE.Group();
    group.position.set(s.x, height(s.x, s.z), s.z);
    group.rotation.y = s.rot;
    const lid = new THREE.Mesh(lidShape[0], lidMaterial);
    const frame = new THREE.Mesh(frameShape[0], frameMaterial);
    lid.position.y = 0.91;
    lid.castShadow = frame.castShadow = true;
    frame.visible = false;
    group.add(lid, frame);
    scene.add(group);
    return { ...s, group, lid, frame, open: false, t: 0 };
  });

  const bees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.016, 0), clay(0x6a4a14), 140);
  bees.frustumCulled = false;
  bees.visible = false;
  scene.add(bees);
  const dummy = new THREE.Object3D();
  let time = 0;

  return {
    list,
    nearest(pos, reach) {
      let best = null, d = reach;
      for (const h of list) { const k = Math.hypot(pos.x - h.x, pos.z - h.z); if (k < d) { d = k; best = h; } }
      return best;
    },
    update(dt, focus) {
      time += dt;
      for (const h of list) {
        h.group.visible = Math.hypot(focus.x - h.x, focus.z - h.z) < 70;
        h.t += ((h.open ? 1 : 0) - h.t) * Math.min(1, dt * 5);
        h.lid.position.set(h.t * 0.72, 0.91 * (1 - h.t) + Math.sin(h.t * Math.PI) * 0.25, 0);
        h.lid.rotation.z = -h.t * 0.12;
        h.frame.visible = h.t > 0.05;
        h.frame.position.y = 0.6 + h.t * 0.55;
      }
      const around = this.nearest(focus, 30);
      bees.visible = !!around;
      if (!around) return;
      const wild = 1 + around.t * 1.5;
      for (let i = 0; i < bees.count; i++) {
        const a = time * (1.3 + (i % 7) * 0.22) + i * 2.4;
        const r = (0.18 + (i % 11) * 0.07) * wild;
        dummy.position.set(
          around.x + Math.cos(a) * r + Math.sin(time * 7 + i) * 0.04,
          around.group.position.y + 0.75 + Math.sin(a * 1.7 + i) * 0.4 * wild,
          around.z + Math.sin(a * 0.9) * r + Math.cos(time * 8 + i * 3) * 0.04,
        );
        dummy.updateMatrix();
        bees.setMatrixAt(i, dummy.matrix);
      }
      bees.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- 2D tosiqlar (hayvonlar uchun)
export function solidsOf(items) {
  const solids = [];
  for (const it of items) {
    for (const s of SOLID[it.name] ?? []) {
      const [kind, ox, oz] = s;
      const low = (kind === "c" ? s[5] : s[6]) ?? 0, flag = kind === "c" ? s[6] : s[7];
      const c = Math.cos(it.rot), sn = Math.sin(it.rot);
      const lx = ox * it.scale * (it.sx ?? 1), lz = oz * it.scale;
      const x = it.x + lx * c + lz * sn, z = it.z - lx * sn + lz * c;
      const base = height(it.x, it.z) + low * it.scale;
      if (kind === "c") solids.push({ x, z, base, r: s[3] * it.scale, h: s[4] * it.scale, flag, item: it });
      else solids.push({ x, z, base, hw: s[3] * it.scale * (it.sx ?? 1), hd: s[4] * it.scale, rot: it.rot, h: s[5] * it.scale, flag, item: it });
    }
  }
  return solids;
}

export class Grid {
  constructor(solids, size = 12) {
    this.size = size;
    this.cells = new Map();
    for (const c of solids) this.add(c);
  }

  add(c) {
    if (c.flag === "in" || c.flag === "cam") return; // faqat fizika yoki kamera uchun
    const size = this.size, reach = c.r ?? Math.hypot(c.hw, c.hd);
    for (let i = Math.floor((c.x - reach - 1) / size); i <= Math.floor((c.x + reach + 1) / size); i++)
      for (let j = Math.floor((c.z - reach - 1) / size); j <= Math.floor((c.z + reach + 1) / size); j++) {
        const key = `${i},${j}`;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(c);
      }
  }

  /** Doira shaklidagi obyektni tosiqlardan itarib chiqaradi. feet: oyoq balandligi. */
  collide(pos, radius, feet = pos.y, touched) {
    for (const c of this.cells.get(`${Math.floor(pos.x / this.size)},${Math.floor(pos.z / this.size)}`) ?? []) {
      // ustidan hatlab otiladigan yoki tagidan otiladigan tosiqlar
      if (c.off || c.base + c.h < feet + 0.5 || c.base > feet + 1.7) continue;
      const beforeX = pos.x, beforeZ = pos.z;
      const dx = pos.x - c.x, dz = pos.z - c.z;
      if (c.r !== undefined) {
        const min = c.r + radius, d = Math.hypot(dx, dz);
        if (d < min && d > 1e-4) { pos.x += (dx / d) * (min - d); pos.z += (dz / d) * (min - d); touched?.(c); }
        continue;
      }
      const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
      let lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      const nx = THREE.MathUtils.clamp(lx, -c.hw, c.hw), nz = THREE.MathUtils.clamp(lz, -c.hd, c.hd);
      const ex = lx - nx, ez = lz - nz, d = Math.hypot(ex, ez);
      if (d >= radius) continue;
      if (d > 1e-4) { lx = nx + (ex / d) * radius; lz = nz + (ez / d) * radius; }
      else if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (c.hw + radius);
      else lz = Math.sign(lz || 1) * (c.hd + radius);
      pos.x = c.x + lx * cs + lz * sn;
      pos.z = c.z - lx * sn + lz * cs;
      if (pos.x !== beforeX || pos.z !== beforeZ) touched?.(c);
    }
  }

  /** (x, z) da tosiq bormi: oyoqdan necha metr baland yoki null. */
  hit(x, z, radius, feet) {
    let top = null;
    this.collide({ x, y: feet, z }, radius, feet, (c) => { top = Math.max(top ?? 0, c.base + c.h - feet); });
    return top;
  }
}

export function buildWorld(scene, models, map) {
  const detail = new Detail();
  const terrain = buildGround(scene, map);
  const nature = buildNature(scene, map, detail);
  placeItems(scene, models, map.items, detail);
  const moisten = placeFields(scene, models, map.fields, detail);
  const hives = buildHives(scene, models, map.hives);

  const inRect = (x, z, r, pad) => Math.abs(x - r.x) < r.w / 2 + pad && Math.abs(z - r.z) < r.d / 2 + pad;
  const bare = [...map.roads, ...map.fields.map((f) => ({ x: f.x, z: f.z, w: 33, d: 33 })), { x: 0, z: -16.5, w: 10.4, d: 8.2 }];
  // uylarning ichida ham ot osmaydi
  for (const it of map.items) {
    const house = HOUSES[it.name];
    if (!house) continue;
    const c = Math.abs(Math.cos(it.rot)), s = Math.abs(Math.sin(it.rot));
    for (const room of house.rooms) {
      const x = (room.x0 + room.x1) / 2, z = (room.z0 + room.z1) / 2, w = (room.x1 - room.x0 + 0.5) * it.scale, d = (room.z1 - room.z0 + 0.5) * it.scale;
      bare.push({
        x: it.x + (x * Math.cos(it.rot) + z * Math.sin(it.rot)) * it.scale,
        z: it.z + (-x * Math.sin(it.rot) + z * Math.cos(it.rot)) * it.scale,
        w: w * c + d * s, d: w * s + d * c,
      });
    }
  }
  let nearby = bare; // shu atrofdagilari (har safar hammasini tekshirmaslik uchun)
  const nearTo = (fx, fz, reach) => { nearby = bare.filter((r) => Math.abs(fx - r.x) < r.w / 2 + reach && Math.abs(fz - r.z) < r.d / 2 + reach); };
  const bareAt = (x, z) => nearby.some((r) => inRect(x, z, r, 0.2)) || nearDitch(x, z, 0.9) || height(x, z) > 45 || inWater(x, z, 0.3);
  // orilgan joylar: 1 m katak -> qachon qayta osadi
  const cut = new Map();
  let tilled = () => false;
  const inside = (list, x, z, pad) => list.some((r) => Math.abs(x - r.x) < r.w / 2 + pad && Math.abs(z - r.z) < r.d / 2 + pad);
  const grass = buildGrass(scene, {
    blocked: (x, z) => bareAt(x, z) || cut.has(`${Math.floor(x)},${Math.floor(z)}`) || tilled(x, z),
    near: nearTo,
    lush: (x, z) => (nearDitch(x, z, 3.5) || inWater(x, z, 4) || (x > -180 && x < -14 && z > 176 && z < 320)) && Math.abs(x - HOVUZ.x) + Math.abs(z - HOVUZ.z) > 7,
    trodden: (x, z) => inside(map.plots, x, z, 0) || (Math.abs(x) < 22 && z > -25 && z < 8) || (x > -58 && x < 62 && z > 26 && z < 58) || (x > CITY.x0 && x < CITY.x1 && z > CITY.z0 && z < CITY.z1),
  });

  const solids = solidsOf(map.items);
  // hovuz chegarasi: ichiga yurib kirilmaydi
  solids.push({ x: HOVUZ.x, z: HOVUZ.z, base: height(HOVUZ.x, HOVUZ.z), r: HOVUZ.r + 0.42, h: 0.6 });
  return {
    moisten, terrain, solids, hives,
    grid: new Grid(solids),
    height,
    trees: nature.trees,
    /** Egat ochilgan joyda ot osmaydi. */
    setTilled(fn) { tilled = fn; },
    /** Doira ichidagi otni oradi, nechta katak orilganini qaytaradi. */
    mow(x, z, radius, now) {
      let count = 0;
      nearTo(x, z, radius + 2);
      for (let i = Math.floor(x - radius); i <= Math.floor(x + radius); i++)
        for (let j = Math.floor(z - radius); j <= Math.floor(z + radius); j++) {
          const cx = i + 0.5, cz = j + 0.5, key = `${i},${j}`;
          if (Math.hypot(cx - x, cz - z) > radius + 0.3 || cut.has(key) || bareAt(cx, cz) || tilled(cx, cz)) continue;
          cut.set(key, now + 240);
          count++;
        }
      return count;
    },
    regrow(now) {
      let changed = false;
      for (const [key, when] of cut) if (now > when) changed = cut.delete(key);
      return changed;
    },
    redrawGrass(focus) { grass(focus, true); },
    /** eye: kamera, focus: oyinchi. */
    update(eye, focus, force = false) {
      nature.update(eye);
      detail.update(eye, force);
      grass(focus, force);
    },
  };
}


