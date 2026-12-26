// Xarita rejasi: yer balandligi va hamma narsaning joyi. (three yoki fizikaga bogliq emas)
import { HOUSES } from "./houses.js";
import { KANAL, MANBA, nearestChannel, nearDitch, pointAt } from "./suvtarmogi.js";
import { buildCity, CITY, CITY_SOLID } from "./shahar-reja.js";

export const WORLD = 600; // yer yarim olchami (m)
export const LIMIT = 545; // yurish mumkin bolgan chegara
export const HALF = Math.PI / 2;

export const STREETS_Z = [-100, -38, 24, 86, 148];
export const STREETS_X = [-192, -128, -64, 0, 64, 128, 192];

// ---------------------------------------------------------------- yer
const hash = (ix, iz) => { const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), w = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
}
const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3) * 0.15;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Ortada tekis vodiy, chetlarda toglar. */
export function height(x, z) {
  const d = Math.sqrt(Math.sqrt(x ** 4 + z ** 4));
  const t = smooth(385, 565, d);
  if (t === 0) return 0;
  const ridge = 1 - Math.abs(noise(x / 95 + 31, z / 95 + 7) * 2 - 1);
  return t * t * (14 + 125 * fbm(x / 150, z / 150) * ridge) + t * 9 * fbm(x / 28, z / 28);
}

// ---------------------------------------------------------------- tosiqlar
// Model koordinatasida: ["b", x, z, yarim_en, yarim_boy, balandlik, pastki?, belgi?]
// yoki ["c", x, z, radius, balandlik, pastki?, belgi?]. belgi: "in" - faqat fizika, "keep" - faqat hayvon/otlar.
export const SOLID = {
  ...CITY_SOLID,
  // uylar: devor, pol, zina va ustunlar (houses.js)
  ...Object.fromEntries(Object.entries(HOUSES).map(([name, house]) => [name, house.solids])),
  karavot: [["b", 0, 0, 0.64, 1.1, 0.75]],
  sandiq: [["b", 0, 0, 0.6, 0.34, 0.8]],
  pech: [["b", 0, 0, 0.56, 0.47, 0.95]],
  javon: [["b", 0, 0, 0.77, 0.22, 1.85]],
  ogil: [["b", 0, -1.2, 2.35, 0.45, 2.6], ["b", -2.2, 0, 0.1, 1.5, 1.3], ["b", 2.2, 0, 0.1, 1.5, 1.3], ["c", -2.2, 1.5, 0.12, 2], ["c", 0, 1.5, 0.12, 2], ["c", 2.2, 1.5, 0.12, 2]],
  oshxona: [["b", 0, -0.95, 1.75, 0.45, 1.5]],
  tok: [-2.3, 0, 2.3].flatMap((x) => [["c", x, -1.6, 0.07, 2.4], ["c", x, 1.6, 0.07, 2.4]]),
  loy_devor: [["b", 0, 0, 2, 0.23, 1.75]],
  darvoza_tomli: [["c", -1.75, 0, 0.3, 2.7], ["c", 1.75, 0, 0.3, 2.7], ["b", -1.72, -0.75, 0.12, 0.7, 2.2], ["b", 1.72, -0.75, 0.12, 0.7, 2.2]],
  darvoza_ochiq: [["c", -1.55, 0, 0.24, 2.5], ["c", 1.55, 0, 0.24, 2.5], ["b", -1.52, -0.7, 0.1, 0.7, 2], ["b", 1.52, -0.7, 0.1, 0.7, 2]],
  panjara: [["b", 0, 0, 1.56, 0.08, 1.15]],
  quduq: [["c", 0, 0, 1.1, 1.0]],
  tandir: [["b", 0, 0, 0.86, 0.86, 1.3]],
  // supa va ustidagi xontaxta (faqat fizika: stol ichidan yurib yoki unga otirib bolmaydi)
  sori: [["b", 0, 0, 1.25, 1.05, 0.55], ["b", 0, 0, 0.42, 0.42, 0.38, 0.55, "in"]],
  urik: [["c", 0, 0, 0.3, 4]],
  terak: [["c", 0, 0, 0.22, 6]],
  archa: [["c", 0, 0, 0.3, 4]],
  arava: [["b", 0.65, 0, 1.55, 0.85, 1.2]],
  rasta: [["b", 0, 0, 1.4, 0.75, 1.1]],
  tosh: [["c", 0, 0, 0.65, 0.6]],
  garam: [["c", 0, 0, 1.15, 2]],
  asal_uya: [["b", 0, 0, 0.32, 0.28, 0.9]],
  // koprik z boyicha 2 marta kengaytirilgan
  koprik: [["b", 0, 0, 1.3, 2.6, 0.3], ["b", 0, -2.6, 1.2, 0.08, 1.1], ["b", 0, 2.6, 1.2, 0.08, 1.1]],
};

const PLOT_HOUSES = ["uy_kichik", "uy_kichik", "uy_ayvonli", "uy_ayvonli", "uy_burchak", "uy_burchak", "uy_tunuka", "uy_tunuka", "uy_ikki_qavat", "uy", "qoshni_uy"];

// ---------------------------------------------------------------- oz uyingiz
export const HOME = { x: 0, z: -17.5, hw: 5, hd: 3 };
/** O'z hovlingiz (panjara bilan o'ralgan). */
export const inYard = (p) => p.x > -20 && p.x < 20 && p.z > -24 && p.z < 7;
export const FURNITURE = {
  karavot: { x: -4.0, z: -19.0, rot: 0 },
  sandiq: { x: 3.7, z: -19.9, rot: 0 },
  javon: { x: 1.6, z: -20.0, rot: 0 },
  pech: { x: 4.1, z: -15.65, rot: Math.PI },
  gilam: { x: 0.2, z: -17.8, rot: 0, y: 0.02 },
  xontaxta: { x: 0.2, z: -17.8, rot: 0, y: 0.03 },
  choynak: { x: 0.1, z: -17.8, rot: 0, y: 0.395 },
  non: { x: 0.55, z: -17.6, rot: 0, y: 0.395 },
};

/** Soridagi ikki korpacha: xontaxtaning ikki yonida, stolga qarab chordana qurib otiriladi. */
export function soriSeats(item) {
  const c = Math.cos(item.rot), s = Math.sin(item.rot), k = item.scale ?? 1;
  return [1, -1].map((side) => ({
    x: item.x + c * 0.76 * side * k,
    z: item.z - s * 0.76 * side * k,
    y: 0.66 * k,
    rot: item.rot - (Math.PI / 2) * side,
    ground: true,
  }));
}

// ---------------------------------------------------------------- reja
/** O'rmon chegarasi (xaritada ham shu nom bilan). */
export const ORMON = { x0: -215, x1: -100, z0: -415, z1: -352 };

export function makeMap() {
  const items = [], dynamics = [], fields = [], roads = [], animals = [], horses = [], hives = [], plots = [];
  let seed = 11;
  const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const chance = (p) => rnd() < p;
  const pick = (list) => list[Math.floor(rnd() * list.length)];

  const put = (name, x, z, rot = 0, scale = 1, extra) => { const item = { name, x, z, rot, scale, y: 0, ...extra }; items.push(item); return item; };
  const loose = (name, x, z, rot = rnd(0, 6.28), level = 0) => dynamics.push({ name, x, z, rot, level });
  const animal = (name, x, z, range) => animals.push({ name, x, z, range });
  const hive = (x, z, rot = 0) => { put("asal_uya", x, z, rot); hives.push({ x, z, rot }); };

  /** Ikki nuqta orasiga devor yoki panjara teradi (bolaklar uzunligi moslanadi). */
  const run = (name, unit, x0, z0, x1, z1) => {
    const length = Math.hypot(x1 - x0, z1 - z0);
    if (length < 0.6) return;
    const n = Math.max(1, Math.round(length / unit)), rot = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) put(name, x0 + (x1 - x0) * (i + 0.5) / n, z0 + (z1 - z0) * (i + 0.5) / n, rot, 1, { sx: length / n / unit });
  };
  const beds = (cx, cz, crop, step, size) => {
    put("egat", cx, cz, 0, size / 2);
    const h = size * 0.4;
    for (let x = cx - h; x <= cx + h + 0.01; x += step)
      for (let z = cz - h; z <= cz + h + 0.01; z += step)
        put(crop, x + rnd(-0.1, 0.1), z + rnd(-0.1, 0.1), crop === "bugdoy_yosh" || crop === "nihol" ? 0 : rnd(0, 6.28), rnd(0.85, 1.1), { y: 0.08 });
  };
  const CROPS = [["bugdoy", 1.15], ["pomidor", 1.3], ["karam", 1.5], ["qovun", 1.5], ["sabzi", 1.7], ["piyoz", 1.8], ["bugdoy_yosh", 2.4], ["nihol", 2.4], ["pomidor_yosh", 1.7]];

  // ---------- oz hovlingiz
  put("uy_oila", HOME.x, HOME.z);
  for (const [name, spot] of Object.entries(FURNITURE)) put(name, spot.x, spot.z, spot.rot, 1, { y: spot.y ?? 0 });
  put("ombor", -13.5, -11, HALF);
  put("ogil", 12.5, -17);
  put("garam", 17, -10);
  put("quduq", -7, -4);
  put("tandir", -13, -1.5, HALF);
  put("sori", 8, -6, -0.2);
  put("tok", 8, -6, -0.2);
  put("oshxona", 17, -2.5, -HALF);
  put("urik", 13.5, 2.5);
  put("urik", -14.5, 3.2, 1.3);
  put("ketmon", -10.4, -9.2, 0.4);
  put("belkurak", -10.4, -10.2);
  put("leyka", -5.6, -3.4, 0.8);
  loose("chelak", -5.9, -4.9);
  loose("qop", -10.2, -13);
  loose("qop", -10.1, -12.2);
  loose("yashik", -10.3, -14.2, 0.3);
  loose("yashik", 4.6, -2.5, 0.2);
  loose("yashik", 4.6, -2.5, 0.5, 1);
  put("darvoza_tomli", 0, 7, 0, 1, { mine: true });
  run("panjara", 3.1, -20, 7, -1.7, 7);
  run("panjara", 3.1, 1.7, 7, 20, 7);
  run("panjara", 3.1, -20, -24, 20, -24);
  run("panjara", 3.1, -20, -24, -20, 7);
  run("panjara", 3.1, 20, -24, 20, -7.25);
  run("panjara", 3.1, 20, -3.75, 20, 7);
  put("darvoza_tomli", 20, -5.5, HALF, 1, { mine: true });
  for (const [a, b] of [[10, -12], [15, -13]]) animal("sigir", a, b, 3);
  for (const [a, b] of [[7, -11], [9, -9], [14, -5]]) animal("qoy", a, b, 4);
  for (const [a, b] of [[-3, -9], [-5, -10], [3, -8], [-4, -7]]) animal("tovuq", a, b, 3);
  animal("xoroz", -2, -11, 4);
  horses.push({ x: 4.2, z: -0.5, rot: -0.9, range: 0 });

  // ---------- tomorqa (sharqda) va orikzor (garbda)
  run("panjara", 3.1, 22, -25, 50, -25);
  run("panjara", 3.1, 50, -25, 50, 8);
  run("panjara", 3.1, 22, 8, 50, 8);
  for (let x = -54; x <= -27; x += 6.6)
    for (let z = -29; z <= -2; z += 6.6) put("urik", x + rnd(-1, 1), z + rnd(-1, 1), rnd(0, 6.28), rnd(0.8, 1.1));
  for (let i = 0; i < 8; i++) hive(-25.5 - i * 1.9, 5.2, rnd(-0.1, 0.1));

  // ---------- mahallalar: har bir hovli devorli
  const plot = (cx, cz, w, d, face) => {
    const at = (u, v) => [cx + face * u, cz + face * v];
    const rot = face > 0 ? 0 : Math.PI;
    const place = (name, u, v, turn = 0, scale = 1) => put(name, ...at(u, v), rot + turn, scale);
    const gate = rnd(-5, 5), hw = w / 2, hd = d / 2;
    const wall = (u0, v0, u1, v1) => run("loy_devor", 4, ...at(u0, v0), ...at(u1, v1));
    wall(-hw, -hd, hw, -hd);
    wall(-hw, -hd, -hw, hd);
    wall(hw, -hd, hw, hd);
    wall(-hw, hd, gate - 2, hd);
    wall(gate + 2, hd, hw, hd);
    place("darvoza_tomli", gate, hd);
    const houseU = -gate * 0.35;
    place(pick(PLOT_HOUSES), houseU, -hd + 6);
    if (chance(0.55)) place("oshxona", hw - 2.4, -1, -HALF); else place("tandir", hw - 2, -2, -HALF);
    const shade = rnd();
    if (shade < 0.35) { place("tok", -hw + 4, 2); place("sori", -hw + 4, 2); }
    else if (shade < 0.6) place("sori", -hw + 4, 2, rnd(-0.3, 0.3));
    else if (shade < 0.8) place("tok", -hw + 4, 2);
    if (chance(0.35)) place("ombor", hw - 3, -hd + 2.6, 0, 0.9);
    else if (chance(0.55)) { place("ogil", hw - 3.2, -hd + 2.2); animal(chance(0.5) ? "sigir" : "qoy", ...at(hw - 4, -3), 2.5); }
    else place("garam", hw - 2.6, -hd + 2.4);
    for (const [u, v] of [[-hw + 2.5, hd - 2.8], [hw - 2.6, hd - 2.6], [-hw + 2.2, -hd + 2.2]]) if (chance(0.7)) place("urik", u + rnd(-0.6, 0.6), v + rnd(-0.6, 0.6), rnd(0, 6.28), rnd(0.75, 1.05));
    const gardenU = gate > 0 ? -4.5 : 4.5;
    if (chance(0.8)) { const [crop, step] = pick(CROPS); beds(...at(gardenU, hd - 5.5), crop, step, 4.6); }
    if (chance(0.2)) place("quduq", gardenU > 0 ? -2 : 2, 3);
    if (chance(0.6)) loose("chelak", ...at(rnd(-3, 3), rnd(0, 2)));
    if (chance(0.4)) loose("qop", ...at(hw - 2, rnd(2, 5)));
    if (chance(0.3)) loose("yashik", ...at(hw - 3, rnd(3, 6)));
    for (let k = 0; k < 2; k++) if (chance(0.5)) animal("tovuq", ...at(rnd(-5, 5), rnd(-1, 4)), 2.5);
    plots.push({ x: cx, z: cz, w, d });
  };

  const bridgeGates = [];
  for (let i = 0; i < STREETS_X.length - 1; i++) {
    const x0 = STREETS_X[i], x1 = STREETS_X[i + 1], mid = (x0 + x1) / 2;
    const columns = [mid - 15, mid + 15];
    for (let j = 0; j < STREETS_Z.length - 1; j++) {
      const z0 = STREETS_Z[j], z1 = STREETS_Z[j + 1];
      const centre = x0 === -64 || x1 === 64;
      if (z0 === -38) {
        if (centre) continue; // oz hovlingiz, tomorqa, orikzor
        for (const cx of columns) { plot(cx, -11, 26, 38, 1); bridgeGates.push(items.findLast((it) => it.name === "darvoza_tomli").x); }
        continue;
      }
      for (const cx of columns) {
        if (!(z0 === 24 && centre)) plot(cx, z0 + 17, 26, 27, -1);
        plot(cx, z1 - 17, 26, 27, 1);
      }
    }
  }

  // ---------- kocha boyidagi teraklar
  for (const x of STREETS_X)
    for (let z = -94; z <= 144; z += 7) {
      if (STREETS_Z.some((s) => Math.abs(z - s) < 6) || (x === 0 && z < 15 && z > -36) || nearDitch(x - 2.9, z, 3)) continue;
      put("terak", x - 2.9, z, rnd(0, 6.28), rnd(0.85, 1.15));
    }

  // ---------- bozor va choyxona
  for (const z of [33, 41.5, 50]) {
    for (let x = 9; x <= 55; x += 5.2) {
      put("rasta", x, z, z === 50 ? Math.PI : 0);
      if (chance(0.45)) loose("yashik", x + 2.4, z + rnd(-0.4, 0.4), rnd(-0.3, 0.3));
      if (chance(0.3)) loose("qop", x - 1.9, z + 1.2);
      if (chance(0.12)) { loose("yashik", x + 1.6, z + 2.1, 0.2); loose("yashik", x + 1.6, z + 2.1, -0.1, 1); loose("yashik", x + 1.6, z + 2.1, 0.3, 2); }
    }
  }
  put("arava", 58, 36, 2.1); put("arava", -9, 19, -0.5); put("arava", 8, 55.5, 0.3);
  put("choyxona", -17, 33, HALF);
  put("choyxona", -44, 33, 0);
  for (const [x, z] of [[-30, 32], [-30, 39], [-18, 45], [-44, 45], [-52, 40]]) { put("sori", x, z, rnd(-0.4, 0.4)); if (chance(0.6)) put("tok", x, z, 0); }
  for (const [x, z] of [[-8, 44], [-35, 46], [-56, 31], [-56, 50], [-24, 52]]) put("urik", x, z, rnd(0, 6.28), rnd(0.9, 1.2));
  put("quduq", -28, 19); put("tandir", -38, 39.5);
  for (const [x, z] of [[-13, 38], [-26, 44], [-48, 38]]) { loose("chelak", x, z); loose("qop", x + 1, z + 0.5); }

  // ---------- katta otizlar
  const freeOf = (v, roadsAt, gap) => roadsAt.every((r) => Math.abs(v - r) > gap);
  const field = (x, z) => {
    const r = rnd();
    const crop = r < 0.4 ? "bugdoy_dala" : r < 0.63 ? "paxta_dala" : r < 0.82 ? "makka_dala" : "shudgor";
    fields.push({ x, z, crop });
  };
  for (const x of [224, 260, 296, 332])
    for (let z = -298; z <= 300; z += 36) if (freeOf(z, [-100, 24, 148], 20)) field(x, z);
  for (let x = -172; x <= 172; x += 36)
    for (let z = -140; z >= -320; z -= 36) if (freeOf(x, [-192, -64, 64, 192], 19)) field(x, z);
  for (let x = 30; x <= 180; x += 36)
    for (let z = 188; z <= 320; z += 36) if (freeOf(x, [0, 64, 192], 19)) field(x, z);
  for (const x of [-228, -264, -300, -336])
    for (let z = 244; z <= 320; z += 36) field(x, z);

  // ---------- katta orikzor va tokzor (garb)
  for (let x = -346; x <= -214; x += 9.5)
    for (let z = -296; z <= -46; z += 9.5) if (freeOf(z, [-100], 6)) put("urik", x + rnd(-1.2, 1.2), z + rnd(-1.2, 1.2), rnd(0, 6.28), rnd(0.8, 1.15));
  for (let x = -340; x <= -215; x += 7.5)
    for (let z = -26; z <= 130; z += 4.8) if (freeOf(z, [24], 7)) put("tok", x, z, HALF, 0.95);

  // ---------- asalarizor
  for (let row = 0; row < 6; row++)
    for (let i = 0; i < 12; i++) hive(-288 + i * 5, 168 + row * 8, rnd(-0.12, 0.12));
  for (let x = -300; x <= -222; x += 13) { put("urik", x, 159, rnd(0, 6.28)); put("urik", x + 6, 218, rnd(0, 6.28)); }
  put("sori", -224, 190, -HALF); put("ombor", -304, 190, HALF, 0.9);

  // ---------- yaylov (janub): otlar va mollar
  run("panjara", 3.1, -180, 176, -76, 176);
  run("panjara", 3.1, -52, 176, -14, 176);
  run("panjara", 3.1, -180, 320, -14, 320);
  run("panjara", 3.1, -180, 176, -180, 320);
  run("panjara", 3.1, -14, 176, -14, 320);
  for (let i = 0; i < 9; i++) horses.push({ x: rnd(-165, -30), z: rnd(195, 300), rot: rnd(0, 6.28), range: 22 });
  for (let i = 0; i < 16; i++) animal("sigir", rnd(-170, -30), rnd(190, 310), 12);
  for (let i = 0; i < 30; i++) animal("qoy", rnd(-170, -30), rnd(190, 310), 9);
  for (let i = 0; i < 16; i++) put("garam", rnd(-175, -20), rnd(182, 314), rnd(0, 6.28), rnd(0.8, 1.3));
  for (let i = 0; i < 40; i++) put("urik", rnd(-175, -20), rnd(182, 314), rnd(0, 6.28), rnd(0.8, 1.2));
  for (const [x, z] of [[-30, 40], [-95, 58], [120, 20], [-150, -20]]) animal("eshak", x, z, 3);

  // ---------- tog yonbagirlari: archalar va toshlar
  for (let n = 0; n < 2600;) {
    const x = rnd(-LIMIT - 30, LIMIT + 30), z = rnd(-LIMIT - 30, LIMIT + 30);
    const h = height(x, z);
    if (h < 1.5 || h > 70 || noise(x / 45, z / 45) < 0.45) continue;
    put("archa", x, z, rnd(0, 6.28), rnd(0.7, 1.6));
    n++;
  }
  for (let n = 0; n < 750;) {
    const x = rnd(-LIMIT, LIMIT), z = rnd(-LIMIT, LIMIT);
    if (height(x, z) < 0.6) continue;
    const s = rnd(0.5, 1) ** 3 * 4;
    put("tosh", x, z, rnd(0, 6.28), Math.max(0.5, s));
    n++;
  }

  // ---------- o'rmon (shimoli-g'arbda): zich daraxtzor, bo'ri va quyonlar yashaydigan joy
  for (let x = ORMON.x0; x <= ORMON.x1; x += 8.5)
    for (let z = ORMON.z0; z <= ORMON.z1; z += 8.5) {
      const tx = x + rnd(-3, 3), tz = z + rnd(-3, 3);
      if (height(tx, tz) > 1.2) continue;
      put("terak", tx, tz, rnd(0, 6.28), rnd(0.8, 1.35), { tur: pick(["gujum", "gujum", "tol", "tut", "jida", "terak"]) });
    }

  // ---------- yollar: [x, z, eni, boyi]
  const road = (x0, x1, z0, z1) => roads.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 });
  road(-390, 390, 22, 26);
  for (const z of [-100, 148]) road(-352, 352, z - 1.6, z + 1.6);
  for (const z of [-38, 86]) road(-193.6, 193.6, z - 1.6, z + 1.6);
  for (const x of [-192, -64, 64, 192]) road(x - 1.6, x + 1.6, x === 64 ? CITY.z1 : -345, 345);
  for (const x of [-128, 128]) road(x - 1.6, x + 1.6, -102, 150);
  road(-1.8, 1.8, 7, 340);
  road(-1.6, 1.6, -102, -38);
  road(-1.6, 1.6, -13, 1);
  road(6, 58, 28, 56); // bozor maydoni

  const places = [
    ["Uyingiz ichida", -4.9, 4.9, -20.4, -14.6], ["Hovlingiz", -20, 20, -24, 7], ["Tomorqa", 22, 50, -25, 9], ["Hovli orqasidagi o‘rikzor", -58, -22, -32, 7],
    ["So‘yishxona", 48, 58, 14, 23], ["Chorva bozori", 4, 46, 150, 175], ["Katta bozor", 4, 62, 27, 58], ["Choyxona", -58, -6, 27, 55], ["Asalarizor", -310, -214, 156, 222],
    ["Katta o‘rikzor", -352, -208, -302, -40], ["Tokzor", -346, -208, -30, 134], ["Yaylov", -180, -14, 176, 320],
    ["Sharqiy otizlar", 204, 352, -318, 320], ["Shimoliy otizlar", -192, 192, -342, -118], ["Janubiy otizlar", 6, 200, 168, 342],
    ["Qishloq", -194, 194, -104, 152],
  ];

  // raisning uyi: maydon bo'yida, choyxona yonida (oila yashamaydi); oxirida qo'shiladi - qolgan qishloq o'zgarmaydi
  put("uy_ayvonli", -12, 51, Math.PI, 1, { rais: true });
  const tree = items.findIndex((i) => i.name === "urik" && Math.hypot(i.x + 8, i.z - 44) < 3);
  if (tree >= 0) items.splice(tree, 1); // dasturxon joyi ochiq bo'lsin
  places.unshift(["Temirchi ustaxonasi", 69, 78, 30, 40], ["Otchi", 53, 61, 37, 53]);
  places.unshift(["Rais uyi", -20, -5, 43, 58], ["Pichanzor (o‘rim)", -100, -22, 272, 318]);
  places.unshift(["O‘rmon", ORMON.x0, ORMON.x1, ORMON.z0, ORMON.z1], ["Qurol savdogari (19:00–05:00)", 224, 232, -122, -114]);

  // ---------- ariq va kopriklar: butun tarmoq suvtarmogi.js dagi reja bo'yicha
  KANAL.forEach((e, n) => {
    const spans = [];
    // yo'l kesib o'tgan joyga (va darvozalar oldiga) ko'prik
    for (let i = 1; i < e.pts.length; i++) {
      const [ax, az] = e.pts[i - 1], [bx, bz] = e.pts[i];
      for (const r of roads) {
        if (az === bz && r.d > r.w && r.x > Math.min(ax, bx) && r.x < Math.max(ax, bx) && Math.abs(az - r.z) < r.d / 2) spans.push([r.x, az, HALF]);
        if (ax === bx && r.w > r.d && r.z > Math.min(az, bz) && r.z < Math.max(az, bz) && Math.abs(ax - r.x) < r.w / 2) spans.push([ax, r.z, 0]);
      }
    }
    if (e.id === "garbiy" || e.id === "sharqiy")
      for (const x of bridgeGates) if (x > Math.min(e.pts[0][0], e.pts[1][0]) && x < Math.max(e.pts[0][0], e.pts[1][0])) spans.push([x, 13, HALF]);
    for (const [x, z, rot] of spans) if (!items.some((it) => it.name === "koprik" && Math.hypot(it.x - x, it.z - z) < 3)) put("koprik", x, z, rot);
    const step = 2 * e.scale;
    for (let d = step / 2; d < e.len; d += step) {
      const p = pointAt(e, d);
      if (height(p.x, p.z) > 0.03) continue; // qiyalikda uvatni suv.js chizadi
      if (items.some((it) => it.name === "koprik" && Math.hypot(it.x - p.x, it.z - p.z) < 1.6 + step / 2)) continue;
      if (nearestChannel(p.x, p.z, 0.7 + step / 2, n)) continue; // ariqlar tutashgan joy ochiq qoladi
      put("ariq", p.x, p.z, Math.atan2(-p.dz, p.dx), e.scale);
    }
  });

  // ariq o'zaniga tushib qolgan daraxt va anjomlar olib tashlanadi
  const clear = new Set(["ariq", "koprik", "panjara", "darvoza_tomli", "darvoza_ochiq"]);
  for (let i = items.length - 1; i >= 0; i--)
    if (!clear.has(items[i].name) && nearDitch(items[i].x, items[i].z, items[i].name === "terak" || items[i].name === "urik" || items[i].name === "archa" ? 1.9 : 1.5)) items.splice(i, 1);
  places.push(["Suv boshi (bosh hovuz)", MANBA.x - 14, MANBA.x + 14, MANBA.z - 14, MANBA.z + 14]);
  // devorli shahar va qo'rg'onlar oxirida quriladi: qolgan qishloq o'zgarmaydi
  buildCity({ items, fields, roads, places, put, plot, loose });
  return { items, dynamics, fields, roads, animals, horses, hives, plots, places };
}
