// Devorli shahar va qo'rg'onlar rejasi (faqat ma'lumot: three yoki fizikaga bog'liq emas).
// Qishloqning shimolida Xiva uslubidagi qal'a-shahar: to'rt tomonida darvoza emas, uchta darvoza
// (janub, g'arb, sharq), shimolida xon saroyi. Chekkalarda uchta qo'rg'on.

export const CITY = { x0: -40, x1: 168, z0: -334, z1: -132, cx: 64, cz: -212 };
/** Taxt: xon shu yerda, janubga qarab o'tiradi. */
export const THRONE = { x: 64, z: -316.4, y: 0.5 };
export const FORTS = [
  { id: "oqtepa", name: "Oqtepa qo‘rg‘oni", x: -336, z: -166, tax: 120000 },
  { id: "qumqala", name: "Qumqal’a", x: 382, z: 62, tax: 160000 },
  { id: "yangiqala", name: "Yangiqal’a", x: 2, z: 366, tax: 200000 },
];
const FORT = 13; // qo'rg'on devorining yarim eni

/** Model koordinatasidagi to'siqlar (layout.js dagi SOLID bilan bir xil yozuv). */
export const CITY_SOLID = {
  sh_devor: [["b", 0, 0, 4, 1.25, 6.6]],
  sh_burj: [["c", 0, 0, 3.1, 8.6]],
  sh_darvoza: [["c", -4.9, 0, 2.5, 10], ["c", 4.9, 0, 2.5, 10]],
  sh_minora: [["c", 0, 0, 4.4, 20]],
  sh_madrasa: [["b", 0, -1.2, 11.5, 3.4, 8]],
  sh_gumbaz: [["b", 0, 0, 4.5, 4.5, 7]],
  sh_saroy: [
    ["b", 0, -8, 16, 1, 10],
    ["b", -15.5, -2.5, 0.6, 5.5, 7], ["b", 15.5, -2.5, 0.6, 5.5, 7],
    ...[-12, -5, 5, 12].flatMap((x) => [["c", x, -3, 0.34, 6.4], ["c", x, 3.4, 0.34, 6.4]]),
    ["b", 0, -6.2, 2.4, 1.1, 0.5],
  ],
  sh_chodir: [["c", 0, 0, 1.7, 2.6]],
  sh_bayroq: [["c", 0, 0, 0.14, 7]],
};

/** makeMap oxirida chaqiriladi: avvalgi narsalarning o'rni o'zgarmaydi. */
export function buildCity({ items, fields, roads, places, put, plot, loose }) {
  // shahar o'rnidagi otizlar olib tashlanadi
  const inside = (x, z, pad) => x > CITY.x0 - pad && x < CITY.x1 + pad && z > CITY.z0 - pad && z < CITY.z1 + pad;
  for (let i = fields.length - 1; i >= 0; i--) if (inside(fields[i].x, fields[i].z, 20)) fields.splice(i, 1);
  for (let i = items.length - 1; i >= 0; i--) if (inside(items[i].x, items[i].z, 3)) items.splice(i, 1);

  // ---------- devor, burjlar va darvozalar
  const { x0, x1, z0, z1, cx, cz } = CITY;
  const wall = (ax, az, bx, bz, scale = 1) => {
    const length = Math.hypot(bx - ax, bz - az), unit = 8 * scale;
    if (length < 1) return;
    const n = Math.max(1, Math.round(length / unit)), rot = Math.atan2(-(bz - az), bx - ax);
    for (let i = 0; i < n; i++) put("sh_devor", ax + ((bx - ax) * (i + 0.5)) / n, az + ((bz - az) * (i + 0.5)) / n, rot, scale, { sx: length / n / unit });
  };
  const side = (ax, az, bx, bz, gate) => {
    const length = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / length, uz = (bz - az) / length;
    const rot = Math.atan2(-uz, ux);
    const at = (d) => [ax + ux * d, az + uz * d];
    const parts = gate === undefined ? [[0, length]] : [[0, gate - 6], [gate + 6, length]];
    for (const [from, to] of parts) {
      wall(...at(from), ...at(to));
      const n = Math.floor((to - from) / 34);
      for (let i = 1; i <= n; i++) put("sh_burj", ...at(from + ((to - from) * i) / (n + 1)), rot);
    }
    if (gate !== undefined) put("sh_darvoza", ...at(gate), rot);
  };
  side(x0, z1, x1, z1, cx - x0); // janub
  side(x1, z0, x0, z0); // shimol: saroy orqasi
  side(x0, z0, x0, z1, cz - z0); // g'arb
  side(x1, z1, x1, z0, z1 - cz); // sharq
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) put("sh_burj", x, z, 0, 1.25);

  // ---------- ko'chalar
  const road = (ax, bx, az, bz) => roads.push({ x: (ax + bx) / 2, z: (az + bz) / 2, w: bx - ax, d: bz - az });
  road(-64, x1 + 24, cz - 2.4, cz + 2.4); // g'arbiy va sharqiy darvozadan o'tadigan ko'cha
  road(cx - 3.4, cx + 3.4, -296, z1 + 2); // bosh ko'cha saroygacha
  road(cx - 18, cx + 18, -298, -268); // saroy maydoni
  road(x0 + 4, x1 - 4, -173.6, -170.4); // hovlilar oralig'i

  // ---------- saroy, minora, madrasa, maqbara
  put("sh_saroy", THRONE.x, -310);
  put("sh_minora", 36, -238);
  put("sh_madrasa", 98, -252, -Math.PI / 2);
  put("sh_gumbaz", 16, -296, Math.PI / 2);
  put("sh_gumbaz", 118, -296, -Math.PI / 2, 0.85);
  for (const [x, z] of [[cx - 7, z1 + 5], [cx + 7, z1 + 5], [cx - 19, -292], [cx + 19, -292], [cx - 19, -270], [cx + 19, -270]]) put("sh_bayroq", x, z);
  for (const [x, z] of [[24, -272], [32, -282], [8, -268], [142, -282], [132, -268], [152, -300], [-22, -300], [-28, -272]]) put("urik", x, z, x % 6, 1.05);

  // ---------- bosh ko'cha bo'ylab rastalar
  for (let z = -206; z <= -146; z += 7.5) {
    if (z > -178 && z < -166) continue;
    for (const s of [-1, 1]) {
      put("rasta", cx + s * 6.6, z, (-s * Math.PI) / 2);
      if ((z * s) % 3 < 1) loose("yashik", cx + s * 8.2, z + 2.4, 0.2 * s);
      else loose("qop", cx + s * 8.2, z - 2.2);
    }
  }

  // ---------- turar joylar
  for (const x of [-22, 8, 38, 93, 123, 150]) {
    const w = x === 150 ? 24 : 26;
    plot(x, -193, w, 27, -1);
    plot(x, -151, w, 27, -1);
  }
  for (const x of [-22, 8, 138]) plot(x, -240, 26, 27, 1);

  // ---------- qo'rg'onlar
  for (const fort of FORTS) {
    const { x, z } = fort;
    for (let i = items.length - 1; i >= 0; i--) if (Math.abs(items[i].x - x) < FORT + 4 && Math.abs(items[i].z - z) < FORT + 4) items.splice(i, 1);
    wall(x - FORT, z - FORT, x + FORT, z - FORT, 0.62);
    wall(x - FORT, z - FORT, x - FORT, z + FORT, 0.62);
    wall(x + FORT, z - FORT, x + FORT, z + FORT, 0.62);
    wall(x - FORT, z + FORT, x - 4, z + FORT, 0.62);
    wall(x + 4, z + FORT, x + FORT, z + FORT, 0.62);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put("sh_burj", x + dx * FORT, z + dz * FORT, 0, 0.62);
    put("sh_chodir", x - 6, z - 6, 0.6);
    put("sh_chodir", x + 6, z - 7, 2.4, 0.85);
    put("garam", x + 8, z + 5, 1, 0.8);
    road(x - 2, x + 2, z + FORT - 3, z + FORT + 6);
    places.unshift([fort.name, x - FORT - 3, x + FORT + 3, z - FORT - 3, z + FORT + 3]);
  }

  const north = places.find((p) => p[0] === "Shimoliy otizlar");
  if (north) north[2] = x0 - 18;
  places.unshift(["Shahar", x0, x1, z0, z1]);
  places.unshift(["Xon saroyi", cx - 18, cx + 18, -320, -292]);
}
