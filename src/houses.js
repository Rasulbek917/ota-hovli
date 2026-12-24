// Uylarning ichki tuzilishi: devor, pol, zina, eshik va xonalar.
// Olchamlar models/src/build_*.py bilan bir xil (u yerda Blender oqlari: x, y, balandlik;
// bu yerda oyin oqlari: x, z = -y). Model olchami ozgarsa, shu jadvalni ham yangilang.

const PI = Math.PI;

/** Blender koordinatasidagi quti: markaz (x, y), eni sx, boyi sy, pastdan z0 dan z1 gacha. */
const box = (x, y, sx, sy, z0, z1, flag = "in") => ["b", x, -y, sx / 2, sy / 2, z1 - z0, z0, flag];
const span = (x0, x1, y0, y1, z0, z1, flag) => box((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, z0, z1, flag);
const post = (x, y, r, z0, z1) => ["c", x, -y, r, z1 - z0, z0, "in"];
/** Hayvon, NPC va otlar uyga kirmasligi uchun tashqi chegara (odamga tasir qilmaydi). */
const keep = (x0, x1, y0, y1) => span(x0, x1, y0, y1, 0, 3.2, "keep");

/** Devor bolagi: eshik oriklari ochiq qoladi, tepasida peshtoq. Derazalar toqnashuv uchun yaxlit. */
function wall(x0, x1, y, thick, z0, height, openings) {
  const parts = [];
  let from = x0;
  for (const [cx, w, sill, h] of [...openings].sort((a, b) => a[0] - b[0])) {
    if (sill > 0) continue;
    parts.push(span(from, cx - w / 2, y - thick / 2, y + thick / 2, z0, z0 + height));
    if (height - h > 0.05) parts.push(span(cx - w / 2, cx + w / 2, y - thick / 2, y + thick / 2, z0 + h, z0 + height));
    from = cx + w / 2;
  }
  parts.push(span(from, x1, y - thick / 2, y + thick / 2, z0, z0 + height));
  return parts;
}

/**
 * Eshik tabaqalari. plane: eshik tekisligi (Blender y). Har bir tabaqa: oshiq-moshiq nuqtasi,
 * yopiq holatdagi yonalishi (turn), eni va ochilish tomoni (swing: +1 ichkariga).
 */
function door(x, plane, z0, w, h, double = w > 1.1) {
  const inner = w - 0.12, len = double ? inner / 2 : inner;
  const leaf = (hx, turn, swing) => ({ x: hx, z: -plane, turn, len, y0: z0, h, swing, depth: 0.066 });
  const leaves = [leaf(x - inner / 2, 0, 1)];
  if (double) leaves.push(leaf(x + inner / 2, PI, -1));
  return { x, z: -plane, y0: z0, w, turn: 0, leaves };
}

/** build_houses.shell() ning aynan nusxasi: poydevor, tort devor, eshiklar. */
function shell({ W, D, H, base, T, front, cy = 0, cx = 0, z = 0, roof = true }) {
  const y0 = cy - D / 2, y1 = cy + D / 2, x0 = cx - W / 2, x1 = cx + W / 2;
  const floor = z + base, top = floor + H;
  const openings = front.map(([x, ...rest]) => [cx + x, ...rest]);
  return {
    solids: [
      box(cx, cy, W + 0.24, D + 0.24, z, floor),
      ...wall(x0, x1, y0 + T / 2, T, floor, H, openings),
      ...wall(x0, x1, y1 - T / 2, T, floor, H, []),
      span(x0, x0 + T, y0 + T, y1 - T, floor, top),
      span(x1 - T, x1, y0 + T, y1 - T, floor, top),
      span(x0, x1, y0, y1, top, top + 0.2),
      ...(roof ? [span(x0, x1, y0, y1, top + 0.2, top + 1.7, "cam")] : []),
    ],
    doors: openings.filter(([, , sill]) => sill === 0).map(([x, w, , h]) => door(x, y0 + 0.1, floor, w, h)),
    rooms: [{ x0: x0 + T, x1: x1 - T, z0: -(y1 - T), z1: -(y0 + T), y0: floor, y1: top }],
  };
}

/** Bir qismni buradi va suradi (uy_burchak qanoti uchun). */
function moved(part, turn, dx, dz) {
  const c = Math.cos(turn), s = Math.sin(turn);
  const at = (x, z) => [x * c + z * s + dx, -x * s + z * c + dz];
  const sideways = Math.abs(s) > 0.5;
  return {
    solids: part.solids.map(([kind, x, z, hw, hd, ...rest]) => [kind, ...at(x, z), sideways ? hd : hw, sideways ? hw : hd, ...rest]),
    doors: part.doors.map((d) => {
      const [x, z] = at(d.x, d.z);
      return { ...d, x, z, turn: d.turn + turn, leaves: d.leaves.map((l) => { const [lx, lz] = at(l.x, l.z); return { ...l, x: lx, z: lz, turn: l.turn + turn }; }) };
    }),
    rooms: part.rooms.map((r) => {
      const [ax, az] = at(r.x0, r.z0), [bx, bz] = at(r.x1, r.z1);
      return { ...r, x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
    }),
  };
}

const merge = (...parts) => ({
  solids: parts.flatMap((p) => p.solids ?? []),
  doors: parts.flatMap((p) => p.doors ?? []),
  rooms: parts.flatMap((p) => p.rooms ?? []),
});

/** Zinalar: oldingi (eng baland) pogona y dan boshlab -y tomonga pasayadi. */
const steps = (x, y, width, rise, count, run = 0.32) =>
  Array.from({ length: count }, (_, i) => box(x, y - i * run, width, run, 0, (rise / count) * (count - i)));

// ---------------------------------------------------------------- uylar
function uyKichik() {
  return merge(
    shell({ W: 5.4, D: 3.8, H: 2.5, base: 0.3, T: 0.34, front: [[-1.5, 0.75, 1.0, 0.8], [0.5, 0.95, 0, 1.9]] }),
    { solids: [box(0.5, -2.25, 1.5, 0.5, 0, 0.2), keep(-2.82, 2.82, -2.55, 2.02)] },
  );
}

function uyAyvonli() {
  const xs = [-4.85, -2.9, -0.95, 0.95, 2.9, 4.85];
  return merge(
    shell({ W: 10, D: 4, H: 2.8, base: 0.5, T: 0.3, cy: 0.9, front: [[-3.6, 0.95, 0.85, 1.2], [-1.7, 1.0, 0, 2.15], [0.4, 0.95, 0.85, 1.2], [2.0, 0.95, 0.85, 1.2], [3.8, 1.0, 0, 2.15]] }),
    {
      solids: [
        box(0, -2.0, 10.24, 2.0, 0, 0.5),
        ...steps(0, -3.2, 1.7, 0.5, 3),
        ...xs.map((x) => post(x, -2.8, 0.12, 0.5, 3.3)),
        ...xs.slice(1).flatMap((b, i) => (xs[i] < 0 && b > 0 ? [] : [span(xs[i], b, -2.84, -2.76, 0.5, 1.34)])),
        span(-5.12, 5.12, -3.0, -1.1, 3.3, 3.5),
        keep(-5.15, 5.15, -4.05, 3.02),
      ],
    },
  );
}

function uyIkkiQavat() {
  const W = 7.6, D = 4.6, z2 = 3.1;
  const posts = [-3.75, -1.25, 1.25, 3.75];
  const stairs = Array.from({ length: 14 }, (_, i) => box(W / 2 + 0.62, 1.8 - i * 0.28, 0.95, 0.3, 0, (z2 * (i + 1)) / 14));
  return merge(
    shell({ W, D, H: 2.7, base: 0.4, T: 0.3, roof: false, front: [[-2.4, 1.0, 0.85, 1.2], [0.2, 1.1, 0, 2.15], [2.5, 1.0, 0.85, 1.2]] }),
    // yuqori qavat xonasi: poli z2 + 0.22 da
    shell({ W, D, H: 2.5, base: 0.22, T: 0.28, z: z2, front: [[-2.4, 1.1, 0.7, 1.2], [0, 1.0, 0, 2.0], [2.4, 1.1, 0.7, 1.2]] }),
    {
      solids: [
        box(0, -0.65, W + 0.1, D + 1.3, z2, z2 + 0.22),
        ...stairs,
        box(W / 2 + 0.55, -2.3, 1.2, 0.8, z2 - 0.1, z2 + 0.12),
        ...posts.flatMap((x) => [post(x, -3.5, 0.1, 0, z2), post(x, -3.5, 0.11, z2 + 0.22, 5.8)]),
        span(-W / 2, W / 2, -3.55, -3.45, z2 + 0.22, z2 + 1.13),
        keep(-3.92, 4.98, -3.65, 2.32),
      ],
    },
  );
}

function uyBurchak() {
  const main = shell({ W: 8, D: 3.8, H: 2.7, base: 0.4, T: 0.3, cy: 1.6, front: [[-2.3, 1.0, 0.85, 1.15], [0.1, 1.0, 0, 2.1], [2.0, 0.9, 0.85, 1.15]] });
  const wing = moved(shell({ W: 4.4, D: 3.4, H: 2.7, base: 0.4, T: 0.3, front: [[-0.9, 0.9, 0.85, 1.1], [1.0, 0.95, 0, 2.05]] }), PI / 2, -2.3, 2.0);
  return merge(main, wing, {
    solids: [
      box(1.9, -0.55, 4.4, 1.6, 0, 0.12),
      ...[0.4, 2.2, 3.9].map((x) => post(x, -1.3, 0.12, 0.12, 3.1)),
      keep(-4.15, 4.15, -4.32, 3.62),
    ],
  });
}

function uyTunuka() {
  return merge(
    shell({ W: 7, D: 5, H: 2.8, base: 0.5, T: 0.3, front: [[-2.2, 1.0, 0.85, 1.25], [0, 1.05, 0, 2.15], [2.2, 1.0, 0.85, 1.25]] }),
    { solids: [...steps(0, -2.78, 1.8, 0.5, 3), ...[-1.05, 1.05].map((x) => post(x, -3.65, 0.08, 0, 2.9)), keep(-3.64, 3.64, -3.75, 2.62)] },
  );
}

/** build_village.uy(): devor markazlari chetda, oldida keng ayvon. */
function uy() {
  const base = 0.45, H = 2.9, T = 0.3, top = base + H;
  const columns = [-3.95, -2.0, -0.95, 0.95, 2.0, 3.95];
  return {
    solids: [
      box(0, -0.8, 8.7, 6.1, 0, base),
      ...wall(-4.2, 4.2, -2.1, T, base, H, [[0, 1.3, 0, 2.2]]),
      ...wall(-4.2, 4.2, 2.1, T, base, H, []),
      span(-4.2, -3.9, -1.95, 1.95, base, top),
      span(3.9, 4.2, -1.95, 1.95, base, top),
      span(-4.2, 4.2, -2.25, 2.25, top, top + 0.2),
      span(-4.2, 4.2, -2.25, 2.25, top + 0.2, top + 1.6, "cam"),
      ...columns.map((x) => post(x, -3.65, 0.13, base, top)),
      ...[[-3.95, -2.0], [2.0, 3.95], [-2.0, -0.95], [0.95, 2.0]].map(([a, b]) => span(a, b, -3.69, -3.61, base, base + 0.86)),
      ...steps(0, -4.02, 1.9, base, 3),
      keep(-4.38, 4.38, -4.85, 2.28),
    ],
    doors: [door(0, -2.13, base, 1.3, 2.2)],
    rooms: [{ x0: -3.9, x1: 3.9, z0: -1.95, z1: 1.95, y0: base, y1: top }],
  };
}

function qoshniUy() {
  const base = 0.4, H = 2.7, T = 0.28, top = base + H;
  return {
    solids: [
      box(0, 0, 6.2, 4.2, 0, base),
      ...wall(-3, 3, -1.86, T, base, H, [[0.1, 1.05, 0, 2.1]]),
      ...wall(-3, 3, 1.86, T, base, H, []),
      span(-3, -2.72, -1.72, 1.72, base, top),
      span(2.72, 3, -1.72, 1.72, base, top),
      span(-3, 3, -2, 2, top, top + 0.2),
      span(-3, 3, -2, 2, top + 0.2, top + 1.6, "cam"),
      ...steps(0.1, -2.27, 1.5, base, 2, 0.34),
      keep(-3.12, 3.12, -2.82, 2.12),
    ],
    doors: [door(0.1, -1.9, base, 1.05, 2.1, false)],
    rooms: [{ x0: -2.72, x1: 2.72, z0: -1.72, z1: 1.72, y0: base, y1: top }],
  };
}

/** Choyxona: ochiq supa; orqa devordagi eshik orqa hovliga chiqadi (ortida xona yoq). */
function choyxona() {
  const base = 0.55, H = 3.0, W = 7.2, D = 4.6;
  const front = [-3.35, -1.675, 0, 1.675, 3.35];
  return {
    solids: [
      box(0, 0, W, D, 0, base + 0.05),
      ...wall(-W / 2 + 0.1, W / 2 - 0.1, D / 2 - 0.2, 0.24, base, H, [[0, 1.3, 0, 2.3]]),
      ...front.map((x) => post(x, -D / 2 + 0.25, 0.12, base, base + H)),
      ...[-3.35, 3.35].map((x) => post(x, 0.1, 0.12, base, base + H)),
      ...[-2.2, 2.2].map((x) => box(x, -0.3, 2.38, 2.0, base + 0.05, base + 0.6)),
      box(0, -0.2, 0.5, 0.5, base, base + 1.05),
      ...steps(0, -2.49, 1.8, base, 3),
      span(-W / 2, W / 2, -D / 2, D / 2, base + H, base + H + 1.4, "cam"),
      keep(-3.65, 3.65, -3.3, 2.32),
    ],
    doors: [door(0, 2.0, base, 1.3, 2.3)],
    rooms: [],
  };
}

/** Ombor: taxta devor, oldida tashqariga ochiladigan qosh tabaqa. */
function ombor() {
  const W = 4.6, D = 3.4, H = 2.4, t = 0.06;
  const leaf = (x, turn, swing) => ({ x, z: 1.74, turn, len: 0.93, y0: 0, h: 2.062, swing, depth: 0.052, edge: 0.003 });
  return {
    solids: [
      span(-W / 2, -0.93, -D / 2 - t / 2, -D / 2 + t / 2, 0, H),
      span(0.93, W / 2, -D / 2 - t / 2, -D / 2 + t / 2, 0, H),
      span(-0.93, 0.93, -D / 2 - t / 2, -D / 2 + t / 2, 2.1, H),
      span(-W / 2, W / 2, D / 2 - t / 2, D / 2 + t / 2, 0, H),
      span(-W / 2 - 0.05, -W / 2 + 0.05, -D / 2, D / 2, 0, H),
      span(W / 2 - 0.05, W / 2 + 0.05, -D / 2, D / 2, 0, H),
      span(-W / 2, W / 2, -D / 2, D / 2, H, H + 0.15),
      span(-W / 2, W / 2, -D / 2, D / 2, H + 0.15, H + 1.1, "cam"),
      keep(-2.42, 2.42, -1.82, 1.82),
    ],
    doors: [{ x: 0, z: 1.74, y0: 0, w: 1.86, turn: 0, leaves: [leaf(-0.93, 0, -1), leaf(0.93, PI, 1)] }],
    rooms: [{ x0: -W / 2 + 0.06, x1: W / 2 - 0.06, z0: -D / 2 + 0.06, z1: D / 2 - 0.06, y0: 0, y1: H }],
  };
}

/** Oz uyingiz: modelda eshik ochiq (100°) holatda yasalgan. */
function uyOila() {
  const open = (100 * PI) / 180;
  return {
    solids: [
      ["b", 0, -2.875, 5, 0.125, 2.9], ["b", -4.875, 0, 0.125, 3, 2.9], ["b", 4.875, 0, 0.125, 3, 2.9],
      ["b", -2.85, 2.875, 2.15, 0.125, 2.9], ["b", 2.85, 2.875, 2.15, 0.125, 2.9],
      ["b", 0, 2.875, 0.7, 0.125, 0.6, 2.3, "in"],
      ...[-4.8, -1.6, 1.6, 4.8].map((x) => ["c", x, 4.6, 0.12, 2.9]),
      ["b", 0, 0.9, 5.08, 3.92, 3.2, 0, "keep"],
    ],
    doors: [{
      x: 0, z: 2.735, y0: 0.03, w: 1.4, turn: 0, startsOpen: true, angle: open,
      leaves: [{ x: -0.7, z: 2.735, turn: 0, modelled: open, len: 1.3, y0: 0.029, h: 2.21, swing: 1, depth: 0.07 }],
    }],
    rooms: [], // uy_oila ichida tom ochiladi, kamera alohida
  };
}

export const HOUSES = {
  uy_kichik: uyKichik(), uy_ayvonli: uyAyvonli(), uy_ikki_qavat: uyIkkiQavat(), uy_burchak: uyBurchak(),
  uy_tunuka: uyTunuka(), uy: uy(), qoshni_uy: qoshniUy(), choyxona: choyxona(), ombor: ombor(), uy_oila: uyOila(),
};
