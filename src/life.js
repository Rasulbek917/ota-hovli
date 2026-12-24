// Omon qolish qoidalari: ochlik, chanqoq, kuch, pul, omborcha, narxlar, ekin yerlari.
// Bu faylda faqat mantiq bor (grafika yoq), shuning uchun alohida sinash mumkin.

import { growthRate, PLANTING, SEASONS, seasonOf, seasonPrice } from "./fasl.js";

export const DAY = 720; // bir kun necha soniya
export const CELL = 1.2; // bitta egat olchami (m)
export const WET_TIME = 260; // sugorilgan yer qancha nam turadi

export const CROPS = {
  bugdoy: { name: "Bug‘doy", stages: ["nihol", "bugdoy_yosh", "bugdoy"], grow: 110, yield: 3, seeds: 2, per: 2 },
  pomidor: { name: "Pomidor", stages: ["nihol", "pomidor_yosh", "pomidor"], grow: 130, yield: 4, seeds: 1, per: 1 },
  sabzi: { name: "Sabzi", stages: ["nihol", "nihol", "sabzi"], grow: 90, yield: 3, seeds: 1, per: 2 },
  piyoz: { name: "Piyoz", stages: ["nihol", "nihol", "piyoz"], grow: 100, yield: 3, seeds: 1, per: 2 },
  karam: { name: "Karam", stages: ["nihol", "nihol", "karam"], grow: 150, yield: 1, seeds: 1, per: 1 },
  qovun: { name: "Qovun", stages: ["nihol", "nihol", "qovun"], grow: 170, yield: 1, seeds: 1, per: 1 },
};

export const ITEMS = {
  bugdoy: { name: "Bug‘doy", sell: 3000 },
  pomidor: { name: "Pomidor", buy: 4000, sell: 2500, food: 9, water: 9 },
  sabzi: { name: "Sabzi", buy: 3500, sell: 2200, food: 10 },
  piyoz: { name: "Piyoz", buy: 3200, sell: 2000, food: 5 },
  karam: { name: "Karam", buy: 13000, sell: 8000, food: 14, water: 6 },
  qovun: { name: "Qovun", buy: 18000, sell: 11000, food: 22, water: 28 },
  asal: { name: "Asal", buy: 42000, sell: 26000, food: 28, energy: 18 },
  urik: { name: "O‘rik", buy: 9000, sell: 6000, food: 10, water: 8 },
  kochat_urik: { name: "O‘rik ko‘chati", buy: 15000, sapling: "urik" },
  kochat_tut: { name: "Tut ko‘chati", buy: 12000, sapling: "tut" },
  tut: { name: "Tut", buy: 8000, sell: 5000, food: 9, water: 7 },
  pichan: { name: "Pichan", sell: 2800 },
  non: { name: "Non", buy: 4000, food: 34 },
  un: { name: "Un (qop)", buy: 16000 },
  ...Object.fromEntries(Object.entries({ bugdoy: 700, pomidor: 1200, sabzi: 800, piyoz: 800, karam: 1800, qovun: 2500 })
    .map(([crop, buy]) => [`urug_${crop}`, { name: `${CROPS[crop].name} urug‘i`, buy }])),
  gosht: { name: "Go‘sht (kg)", buy: 45000, sell: 38000, food: 45, energy: 20 },
  sut: { name: "Sut", buy: 8000, sell: 6000, food: 12, water: 30 },
  tuxum: { name: "Tuxum", buy: 2000, sell: 1500, food: 9 },
  // tirik mol: xurjunga sig'maydi, arqonda yetaklanadi. meat - so'yilganda necha kg
  tovuq: { name: "Tovuq", buy: 35000, sell: 28000, animal: true, meat: 1 },
  echki: { name: "Echki", buy: 250000, sell: 200000, animal: true, meat: 7 },
  qoy: { name: "Qo‘y", buy: 350000, sell: 290000, animal: true, meat: 10 },
  sigir: { name: "Sigir", buy: 900000, sell: 760000, animal: true, meat: 30 },
  otin: { name: "O‘tin (g‘o‘la)", buy: 6000, sell: 4000 },
  osh: { name: "Palov (kosa)", buy: 25000, sell: 15000, food: 75, energy: 40 },
  arqon: { name: "Arqon", buy: 15000 },
  niqob: { name: "Niqob", buy: 20000 },
  qulf: { name: "Qulf", buy: 35000 },
  miltiq: { name: "Miltiq", buy: 450000 },
  oq: { name: "Miltiq o‘qi", buy: 6000 },
  // ov o'ljasi: sell yo'q bo'lsa bozorda sotilmaydi (taqiqlangan)
  teri_tulki: { name: "Tulki terisi", sell: 70000 },
  teri_bori: { name: "Bo‘ri terisi", sell: 100000 },
  teri_ayiq: { name: "Ayiq terisi" },
  teri_jayron: { name: "Jayron terisi" },
  ov_gosht: { name: "Quyon go‘shti (kg)", sell: 30000, food: 40, energy: 18 },
  jayron_gosht: { name: "Jayron go‘shti (kg)", food: 45, energy: 20 },
  ayiq_gosht: { name: "Ayiq go‘shti (kg)", food: 40, energy: 22 },
  telpak: { name: "Telpak", buy: 45000, wear: "hat" },
  salla: { name: "Salla", buy: 30000, wear: "hat" },
  chopon: { name: "Uzun chopon", buy: 80000, wear: "coat" },
};

export const TOOLS = [
  ["qol", "Qo‘l"], ["ketmon", "Ketmon"], ["belkurak", "Belkurak"], ["urug", "Urug‘"],
  ["leyka", "Leyka"], ["oroq", "O‘roq"], ["chalgi", "Chalg‘i"], ["panshaxa", "Panshaxa"], ["bolta", "Bolta"], ["miltiq", "Miltiq"],
];

/** Voqealar narxga ta'siri: bir kunlik qimmatlashish va obro'. */
export const market = { boost: null, honor: 0 };

/** Narx kundan kunga ozgaradi (bir kunda hamma joyda bir xil). */
export function price(id, day, buying) {
  const base = buying ? ITEMS[id].buy : ITEMS[id].sell;
  if (ITEMS[id].wear) return base;
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973;
  const wave = Math.sin(day * 1.7 + h) * 0.18 + Math.sin(day * 0.6 + h * 3) * 0.08;
  let k = (1 + wave) * seasonPrice(id, seasonOf(day)); // qishda sabzavot, pichan va o'tin qimmat
  if (!buying) {
    k *= 1 + Math.max(-5, Math.min(5, market.honor)) * 0.02;
    if (market.boost?.id === id && market.boost.day === day) k *= market.boost.k;
  }
  return Math.round((base * k) / 100) * 100;
}

export function newLife() {
  return {
    food: 80, water: 75, energy: 100, health: 100,
    money: 30000, time: 0.29, day: 1,
    inv: { non: 3, urug_bugdoy: 14, urug_pomidor: 8, urug_sabzi: 8 },
    tool: "qol", seed: "bugdoy", can: 10,
    hat: "doppi", coat: false, owned: [], animals: [],
    stats: {}, quest: null, // vazifalar hisobi (quests.js)
  };
}

export const hourOf = (time) => time * 24;
export const isNight = (time) => time < 0.22 || time > 0.84;

/** Har kadrda: ehtiyojlar kamayadi. true qaytsa qahramon yiqilgan.
 *  cold: 0..1.5 - qanchalik sovqotyapti (yomg'ir, qor, ayoz), heat: 0..1 - jazirama. */
export function tick(life, dt, { running = false, rest = 0, cold = 0, heat = 0 } = {}) {
  const before = life.time;
  life.time = (life.time + dt / DAY) % 1;
  if (life.time < before) life.day += 1;
  const clamp = (v) => Math.min(100, Math.max(0, v));
  life.water = clamp(life.water - dt * (running ? 0.34 : 0.17) * (1 + heat));
  life.food = clamp(life.food - dt * (running ? 0.22 : 0.12));
  let energy = running ? -0.75 : -0.07;
  if (rest) energy = rest;
  energy -= 0.12 * +cold;
  if (cold > 1) life.health = clamp(life.health - dt * 0.12 * (cold - 1)); // ayozda yupun yurish xavfli
  if (life.food === 0 || life.water === 0) energy -= 0.3;
  life.energy = clamp(life.energy + dt * energy);
  if (life.food === 0 || life.water === 0) life.health = clamp(life.health - dt * 0.7);
  else if (life.food > 35 && life.water > 35) life.health = clamp(life.health + dt * 0.35);
  return life.health === 0;
}

/** Uydagi ko'zada turgan suv (necha kosa). */
export const water = (life) => (life.home ??= { suv: 3 }).suv;

/** Tandirda non yopish: bir qop un va bir kosa suvdan 8 ta non. */
export function bake(life) {
  if (water(life) < 1 || !take(life, "un")) return false;
  life.home.suv -= 1;
  add(life, "non", 8);
  return true;
}

/** Dasturxon: uydagi non va suvdan ovqatlanish. Nimadir yetmasa, o'sha haqida gap qaytaradi. */
export function meal(life) {
  const lacking = [];
  if (take(life, "non")) life.food = Math.min(100, life.food + 34);
  else lacking.push("non tugagan: novvoydan oling yoki un olib kelib tandirda yoping");
  if (water(life) > 0) { life.home.suv -= 1; life.water = Math.min(100, life.water + 40); }
  else lacking.push("suv tugagan: quduqdan chelakda olib keling");
  return lacking.length ? `Uyda ${lacking.join("; ")}.` : null;
}

/** Vazifalar uchun hisob: nima necha marta qilindi. */
export const bump = (life, key, n = 1) => { (life.stats ??= {})[key] = (life.stats[key] ?? 0) + n; };

export const add = (life, id, n = 1) => { life.inv[id] = (life.inv[id] ?? 0) + n; };
export function take(life, id, n = 1) {
  if ((life.inv[id] ?? 0) < n) return false;
  life.inv[id] -= n;
  if (!life.inv[id]) delete life.inv[id];
  return true;
}

export function eat(life, id) {
  const item = ITEMS[id];
  if (!item?.food || !take(life, id)) return false;
  life.food = Math.min(100, life.food + item.food);
  life.water = Math.min(100, life.water + (item.water ?? 0));
  life.energy = Math.min(100, life.energy + (item.energy ?? 0));
  return true;
}

export function buy(life, id) {
  const cost = price(id, life.day, true);
  if (life.money < cost) return false;
  if (ITEMS[id].wear) {
    if (life.owned.includes(id)) return false;
    life.owned.push(id);
  } else add(life, id);
  life.money -= cost;
  return true;
}

export function sell(life, id, n = 1) {
  if (!ITEMS[id].sell || !take(life, id, n)) return false;
  life.money += price(id, life.day, false) * n;
  bump(life, `sold_${id}`, n);
  bump(life, "earned", price(id, life.day, false) * n);
  return true;
}

/** Hushdan ketganda: uyda uygonadi, pulning bir qismi ketadi. */
export function faint(life) {
  life.health = 60;
  life.food = life.water = 55;
  life.energy = 70;
  life.money = Math.round(life.money * 0.8);
  sleep(life);
}

export function sleep(life) {
  bump(life, "slept");
  if (life.time > 0.25) life.day += 1;
  life.time = 0.26;
  life.energy = 100;
  life.food = Math.max(5, life.food - 14);
  life.water = Math.max(5, life.water - 18);
}

/** O'rilgan hosil yerga bog'lam bo'lib tushadi (yuk.js tashiydi). */
export function drop(life, x, z, crop, n) {
  const list = (life.ground ??= []);
  const near = list.find((g) => g.crop === crop && g.n < 12 && Math.hypot(g.x - x, g.z - z) < 1.7);
  if (near) near.n += n;
  else list.push({ x: +x.toFixed(2), z: +z.toFixed(2), crop, n });
}

// ---------------------------------------------------------------- ekin yerlari
export class Farm {
  constructor(cells = []) {
    this.cells = new Map(cells.map((c) => [`${c.i},${c.j}`, { ...c }]));
    this.dirty = true;
  }

  static index(x, z) { return [Math.floor(x / CELL), Math.floor(z / CELL)]; }
  static centre(i, j) { return [(i + 0.5) * CELL, (j + 0.5) * CELL]; }
  at(x, z) { return this.cells.get(Farm.index(x, z).join(",")); }

  till(x, z) {
    const [i, j] = Farm.index(x, z), key = `${i},${j}`;
    if (this.cells.has(key)) return false;
    this.cells.set(key, { i, j, crop: null, g: 0, wet: 0 });
    return (this.dirty = true);
  }

  /** Belkurak: ekin bolsa sugurib tashlaydi, bolmasa egatni tekislaydi. */
  dig(x, z) {
    const cell = this.at(x, z);
    if (!cell) return false;
    if (cell.crop) Object.assign(cell, { crop: null, g: 0, wilt: 0, dead: false });
    else this.cells.delete(`${cell.i},${cell.j}`);
    return (this.dirty = true);
  }

  /** Shu mavsumda ekib bo'lmasa sababini qaytaradi. */
  static offSeason(crop, day) {
    const { sow } = PLANTING[crop];
    return sow.includes(seasonOf(day)) ? null : `${CROPS[crop].name} bu faslda ekilmaydi. Ekish fasli: ${sow.map((s) => SEASONS[s].toLowerCase()).join(", ")}.`;
  }

  sow(x, z, life) {
    const cell = this.at(x, z);
    if (!cell || cell.crop || Farm.offSeason(life.seed, life.day) || !take(life, `urug_${life.seed}`)) return false;
    Object.assign(cell, { crop: life.seed, g: 0, wilt: 0, dead: false });
    bump(life, "sown");
    return (this.dirty = true);
  }

  water(x, z) {
    const cell = this.at(x, z);
    if (!cell) return false;
    cell.wet = WET_TIME;
    return (this.dirty = true);
  }

  harvest(x, z, life) {
    const cell = this.at(x, z);
    if (!cell?.crop || cell.g < 1 || cell.dead) return null;
    const { crop } = cell, info = CROPS[crop];
    drop(life, ...Farm.centre(cell.i, cell.j), crop, info.yield);
    add(life, `urug_${crop}`, info.seeds);
    bump(life, `harvest_${crop}`, info.yield);
    Object.assign(cell, { crop: null, g: 0 });
    this.dirty = true;
    return { crop, n: info.yield };
  }

  static stage(cell) { return cell.g >= 1 ? 2 : cell.g >= 0.4 ? 1 : 0; }

  /** Ko'rinishga ta'sir qiladigan holat: 0 sog', 1 so'liyapti, 2 quridi; begona o't bor-yo'qligi. */
  static mood(cell) { return `${cell.dead ? 2 : (cell.wilt ?? 0) > 0.35 ? 1 : 0}${(cell.weed ?? 0) > 0.3 ? "w" : ""}`; }

  /** env: ob-havo (temp, cloud, rain, wind, night). Suv, yorug'lik va harorat o'sishga ta'sir qiladi. */
  update(dt, env = {}) {
    const { temp = 18, cloud = 0, rain = 0, wind = 0, night = false } = env;
    const hours = (dt / DAY) * 24;
    for (const cell of this.cells.values()) {
      if (rain > 0.05 && temp > 0) {
        if (cell.wet <= 0) this.dirty = true;
        cell.wet = Math.min(WET_TIME, Math.max(cell.wet, 0) + rain * dt * 14);
      }
      // jazirama va shamolda yer tezroq quriydi
      if (cell.wet > 0) {
        cell.wet -= dt * (1 + Math.max(0, temp - 22) / 14 + wind * 0.3);
        if (cell.wet <= 0) this.dirty = true;
      }
      // begona o't nam va iliq yerda o'sadi
      const was = Farm.mood(cell);
      if (temp > 10 && cell.wet > 0) cell.weed = Math.min(1, (cell.weed ?? 0) + hours * 0.018);
      else if (temp < 0) cell.weed = Math.max(0, (cell.weed ?? 0) - hours * 0.05);
      if (cell.crop && !cell.dead) {
        const thirsty = cell.wet <= 0 && temp > 5 && cell.g < 1;
        const frozen = temp < -1 && !PLANTING[cell.crop].hardy;
        const harm = (thirsty ? 0.012 + Math.max(0, temp - 24) * 0.002 : 0) + (frozen ? 0.07 : 0);
        cell.wilt = harm ? Math.min(1, (cell.wilt ?? 0) + harm * hours) : Math.max(0, (cell.wilt ?? 0) - hours * 0.12);
        if (cell.wilt >= 1) cell.dead = true;
        else if (cell.wet > 0 && cell.g < 1) {
          const stage = Farm.stage(cell);
          const care = (1 - Math.max(0, (cell.weed ?? 0) - 0.2) * 0.6) * (1 - cell.wilt * 0.6);
          cell.g = Math.min(1, cell.g + (dt / CROPS[cell.crop].grow) * growthRate(cell.crop, temp, cloud, night) * care);
          if (Farm.stage(cell) !== stage) this.dirty = true;
        }
      }
      if (Farm.mood(cell) !== was) this.dirty = true;
    }
  }

  /** Chopiq: egatdagi begona o'tni tozalaydi. */
  weed(x, z) {
    const cell = this.at(x, z);
    if (!cell || (cell.weed ?? 0) <= 0.3) return false;
    cell.weed = 0;
    return (this.dirty = true);
  }

  list() { return [...this.cells.values()]; }
}

/** Boshlangich tomorqa: bir qismi pishgan, bir qismi ekishga tayyor. */
export function startingFarm() {
  const farm = new Farm();
  const patch = (x0, z0, cols, rows, crop, g, wet = 0) => {
    for (let a = 0; a < cols; a++)
      for (let b = 0; b < rows; b++) {
        farm.till(x0 + a * CELL, z0 + b * CELL);
        Object.assign(farm.at(x0 + a * CELL, z0 + b * CELL), { crop, g: crop ? g : 0, wet });
      }
  };
  patch(24.6, -21, 6, 5, "bugdoy", 1);
  patch(33, -21, 5, 4, "pomidor", 1);
  patch(40.2, -21, 5, 4, "sabzi", 0.6, WET_TIME);
  patch(24.6, -11, 6, 4, "karam", 0.45);
  patch(33, -11, 5, 4, null, 0);
  return farm;
}
