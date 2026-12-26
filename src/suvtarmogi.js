// Sug'orish tarmog'ining rejasi (faqat ma'lumot: three yoki fizikaga bog'liq emas).
// Suv shimoliy tog' etagidagi bosh hovuzdan chiqadi, bosh ariq orqali qishloqqa tushadi va shoxlanib dalalarga boradi.

export const MANBA = { x: -76, z: -434 };

/** edges: parent - suv qaysi ariqdan keladi, at - uning boshidan necha metrda ajraladi. */
export const KANAL = [];

const along = (pts) => pts.reduce((list, p, i) => (i ? [...list, list[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])] : [0]), []);

function edge(id, parent, at, pts, { scale = 1, depth = 0.15, gate = null, back = 2.6 } = {}) {
  const dist = along(pts);
  KANAL.push({ id, parent, at, pts, dist, len: dist.at(-1), scale, depth, gate, back });
  return KANAL.length - 1;
}

/** Ariq bo'ylab berilgan masofadagi nuqta va yo'nalish. */
export function pointAt(e, d) {
  let i = 1;
  while (i < e.pts.length - 1 && e.dist[i] < d) i++;
  const a = e.pts[i - 1], b = e.pts[i], len = e.dist[i] - e.dist[i - 1], t = Math.max(0, Math.min(1, (d - e.dist[i - 1]) / len));
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / len, dz: (b[1] - a[1]) / len };
}

const bosh = edge("bosh", null, 0, [[MANBA.x, MANBA.z + 3], [MANBA.x, -118], [-96, -106], [-96, 13]], { scale: 1.8, depth: 0.45, gate: "Bosh darvoza", back: 4 });
const top = KANAL[bosh];
const garb = edge("garbiy", bosh, top.len, [[-96, 13], [-206, 13]], { depth: 0.22, gate: "G‘arbiy ariq darvozasi", back: 3 });
const sharq = edge("sharqiy", bosh, top.len, [[-96, 13], [206, 13]], { depth: 0.22, gate: "Sharqiy ariq darvozasi", back: 3 });

// shimoliy dalalar: har qator ustidan bittadan ariq
[-337.5, -301.5, -265.5, -229.5, -193.5, -157.5].forEach((z, i) => {
  const at = z - top.pts[0][1];
  edge(`shimol_g${i}`, bosh, at, [[MANBA.x, z], [-188, z]], { gate: `Shimoliy dala darvozasi (${6 - i}-qator, g‘arb)` });
  // sharqiy tomonda endi shahar: ariq qisqa (tartib raqami saqlanadi - saqlangan darvozalar adashmaydi)
  edge(`shimol_s${i}`, bosh, at, [[MANBA.x, z], [-56, z]], { gate: `Shimoliy dala darvozasi (${6 - i}-qator, sharq)` });
});

// sharqiy dalalar
const shimolga = edge("sharq_shimol", sharq, KANAL[sharq].len, [[206, 13], [206, -315.5]], { depth: 0.18, gate: "Sharqiy dalalar darvozasi (shimol)" });
const janubga = edge("sharq_janub", sharq, KANAL[sharq].len, [[206, 13], [206, 260.5]], { depth: 0.18, gate: "Sharqiy dalalar darvozasi (janub)" });
for (const z of [-315.5, -279.5, -243.5, -207.5, -171.5, -63.5, -27.5, 44.5, 80.5, 152.5, 188.5, 224.5, 260.5])
  edge(`sharq_${z}`, z < 13 ? shimolga : janubga, Math.abs(z - 13), [[206, z], [348, z]], { gate: "Dala darvozasi" });

// janubiy dalalar
const janub = edge("janub", sharq, 192, [[96, 13], [96, 160], [78, 170.5], [78, 278.5]], { depth: 0.18, gate: "Janubiy ariq darvozasi" });
for (const z of [170.5, 206.5, 242.5, 278.5]) {
  const at = KANAL[janub].dist[2] + (z - 170.5);
  edge(`janub_g${z}`, janub, at, [[78, z], [12, z]], { gate: "Dala darvozasi" });
  edge(`janub_s${z}`, janub, at, [[78, z], [192, z]], { gate: "Dala darvozasi" });
}

// janubi-g'arbiy dalalar
const gj = edge("garb_janub", garb, KANAL[garb].len, [[-206, 13], [-206, 298.5]], { depth: 0.18, gate: "G‘arbiy dalalar darvozasi" });
for (const z of [226.5, 262.5, 298.5]) edge(`garb_${z}`, gj, z - 13, [[-206, z], [-352, z]], { gate: "Dala darvozasi" });

/** Tez qidirish uchun kesmalar. */
export const KESMA = KANAL.flatMap((e, n) => e.pts.slice(1).map((b, i) => ({ n, a: e.pts[i], b, from: e.dist[i], to: e.dist[i + 1] })));

/** Eng yaqin ariq: {n: ariq, d: uzoqlik, s: boshidan masofa}. skip: hisobga olinmaydigan ariq. */
export function nearestChannel(x, z, reach = 4, skip = -1) {
  let best = null, d = reach;
  for (const k of KESMA) {
    const { a, b } = k;
    if (x < Math.min(a[0], b[0]) - d || x > Math.max(a[0], b[0]) + d || z < Math.min(a[1], b[1]) - d || z > Math.max(a[1], b[1]) + d || k.n === skip) continue;
    const vx = b[0] - a[0], vz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz)));
    const gap = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t);
    if (gap < d) { d = gap; best = { n: k.n, d: gap, s: k.from + (k.to - k.from) * t }; }
  }
  return best;
}

export const nearDitch = (x, z, pad) => !!nearestChannel(x, z, pad);
