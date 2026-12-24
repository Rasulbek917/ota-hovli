// Odamlar uchun yo'l topish (A*): devor, panjara va uylarni aylanib, darvozadan o'tadi.
const STEP = 0.8, RADIUS = 0.3, MARGIN = 45, LIMIT = 40000;

export class Nav {
  constructor(grid) {
    this.grid = grid;
    this.cache = new Map();
  }

  free(x, z) {
    return this.grid.hit(x, z, RADIUS, 0) === null;
  }

  cell(i, j) {
    const key = i * 100000 + j;
    let ok = this.cache.get(key);
    if (ok === undefined) this.cache.set(key, (ok = this.free(i * STEP, j * STEP)));
    return ok;
  }

  /** Ikki nuqta orasida to'g'ri yurib bo'ladimi. */
  clear(ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3);
    for (let k = 1; k <= n; k++) if (!this.free(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)) return false;
    return true;
  }

  /** Tahdiddan qochadigan joy: to'g'ri yugurib borsa bo'ladigan tomon (devorga qarab emas). */
  away(from, threat, far = 12) {
    const base = Math.atan2(from.x - threat.x, from.z - threat.z);
    for (const d of [far, far * 0.6, far * 0.35])
      for (const turn of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) {
        const x = from.x + Math.sin(base + turn) * d, z = from.z + Math.cos(base + turn) * d;
        if (this.clear(from.x, from.z, x, z)) return { x, z };
      }
    return null;
  }

  /** Ikki qo'shni katak orasidagi nuqta (yarim qadam kalitlari kataklar kaliti bilan to'qnashmaydi). */
  edge(a, b) {
    const key = a * 100000 + b + 0.5;
    let ok = this.cache.get(key);
    if (ok === undefined) this.cache.set(key, (ok = this.free((a * STEP) / 2, (b * STEP) / 2)));
    return ok;
  }

  /** [{x, z}] yo'l (boshlanish nuqtasisiz) yoki null. partial: yetib bo'lmasa, eng yaqin borsa bo'ladigan joygacha. */
  path(from, to, partial = false) {
    if (this.clear(from.x, from.z, to.x, to.z)) return [{ x: to.x, z: to.z }];
    const si = Math.round(from.x / STEP), sj = Math.round(from.z / STEP);
    const gi = Math.round(to.x / STEP), gj = Math.round(to.z / STEP);
    const pad = Math.round(MARGIN / STEP);
    const i0 = Math.min(si, gi) - pad, i1 = Math.max(si, gi) + pad;
    const j0 = Math.min(sj, gj) - pad, j1 = Math.max(sj, gj) + pad;
    const key = (i, j) => i * 100000 + j;
    const open = [], best = new Map([[key(si, sj), 0]]), parent = new Map();
    // ikkilik uyum: eng arzon nuqta tepada
    const push = (node) => {
      let k = open.push(node) - 1;
      while (k > 0) {
        const up = (k - 1) >> 1;
        if (open[up].f <= node.f) break;
        open[k] = open[up];
        k = up;
      }
      open[k] = node;
    };
    const pop = () => {
      const top = open[0], last = open.pop();
      if (open.length) {
        let k = 0;
        for (;;) {
          let child = 2 * k + 1;
          if (child >= open.length) break;
          if (child + 1 < open.length && open[child + 1].f < open[child].f) child++;
          if (last.f <= open[child].f) break;
          open[k] = open[child];
          k = child;
        }
        open[k] = last;
      }
      return top;
    };
    push({ i: si, j: sj, g: 0, f: 0 });
    let found = null, seen = 0, close = null, best2 = Infinity;
    while (open.length && seen++ < LIMIT) {
      const n = pop();
      if (n.g > best.get(key(n.i, n.j))) continue;
      if (Math.abs(n.i - gi) <= 1 && Math.abs(n.j - gj) <= 1) { found = n; break; }
      const left = Math.hypot(n.i - gi, n.j - gj);
      if (left < best2) { best2 = left; close = n; }
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++) {
          if (!di && !dj) continue;
          const i = n.i + di, j = n.j + dj;
          if (i < i0 || i > i1 || j < j0 || j > j1 || !this.cell(i, j)) continue;
          if (di && dj && (!this.cell(n.i + di, n.j) || !this.cell(n.i, n.j + dj))) continue;
          // yupqa panjara ikki katak orasida qolib ketmasin
          if (!this.edge(n.i * 2 + di, n.j * 2 + dj)) continue;
          const g = n.g + (di && dj ? 1.414 : 1), id = key(i, j);
          if (g >= (best.get(id) ?? Infinity)) continue;
          best.set(id, g);
          parent.set(id, n);
          push({ i, j, g, f: g + Math.hypot(i - gi, j - gj) });
        }
    }
    const short = !found;
    if (short) {
      if (!partial || !parent.has(key(close?.i, close?.j))) return null;
      found = close;
    }
    const points = [];
    for (let n = found; n; n = parent.get(key(n.i, n.j))) points.push({ x: n.i * STEP, z: n.j * STEP });
    points.reverse();
    if (!short) points.push({ x: to.x, z: to.z });
    // ortiqcha burilishlarni olib tashlaydi
    const out = [];
    let at = from, k = 1;
    while (k < points.length) {
      let far = k;
      while (far + 1 < points.length && this.clear(at.x, at.z, points[far + 1].x, points[far + 1].z)) far++;
      out.push((at = points[far]));
      k = far + 1;
    }
    out.short = short;
    return out;
  }
}
