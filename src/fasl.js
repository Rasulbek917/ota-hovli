// To'rt fasl va ob-havo: kalendar, harorat, yerning namligi va qor qoplami, ekin va narxlarga ta'siri.
// Faqat mantiq (grafika yo'q): node bilan sinash mumkin. Ko'rinishi obhavo.js da.

export const SEASONS = ["Bahor", "Yoz", "Kuz", "Qish"];
export const LENGTHS = [3, 6, 12, 24]; // bir fasl necha o'yin kuni (menyuda tanlanadi)
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mod = (a, n) => ((a % n) + n) % n;
/** [[x, y], ...] bo'yicha chiziqli oraliq qiymat. */
export function curve(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [a, va] = points[i - 1], [b, vb] = points[i];
    if (x <= b) return va + ((vb - va) * (x - a)) / (b - a || 1);
  }
  return points[points.length - 1][1];
}

// ---------------------------------------------------------------- kalendar
// 1-kun - martning boshi (bahor). shift: fasl uzunligi o'yin o'rtasida o'zgartirilsa, joyimiz saqlanadi.
let cal = { len: 6, shift: 0 };
export function useCalendar(value) { cal = value; return cal; }
export const seasonLength = () => cal.len;
export const yearDays = () => cal.len * 4;
export const yearPos = (day) => mod(day - 1 + cal.shift, yearDays());
export const seasonOf = (day) => Math.floor(yearPos(day) / cal.len);
export const dayOfSeason = (day) => yearPos(day) % cal.len;
/** Yil ichidagi uzluksiz joy: 0 - bahor boshi, 1 - yoz, 2 - kuz, 3 - qish, 4 - yana bahor. */
export const yearT = (day, time = 0) => (yearPos(day) + time) / cal.len;
/** 24 kunlik bayram taqvimidagi qaysi kun(lar) shu o'yin kuniga to'g'ri keladi. */
export function calendarDays(day) {
  const p = yearPos(day), k = 24 / yearDays(), out = [];
  for (let i = Math.ceil(p * k - 1e-9); i < (p + 1) * k - 1e-9 && i < 24; i++) out.push(i);
  return out;
}
export const calendarDay = (day) => Math.floor((yearPos(day) * 24) / yearDays() + 1e-9);
export function setLength(value, day, len) {
  const at = mod(day - 1 + value.shift, value.len * 4) / value.len;
  value.len = len;
  value.shift = mod(Math.round(at * len) - (day - 1), len * 4);
}

// ---------------------------------------------------------------- tabiat ko'rinishi (fasl bo'yicha)
const LOOK = {
  // barg: daraxtda qancha barg bor
  leaf: [[0, 0.7], [0.15, 1], [2.5, 1], [3.1, 0.03], [3.85, 0.03], [4, 0.7]],
  blossom: [[0, 0.7], [0.12, 1], [0.6, 1], [0.85, 0], [3.9, 0], [4, 0.7]],
  yellow: [[1.8, 0], [2.2, 0.4], [2.65, 1], [3.3, 1], [3.4, 0]],
  fruit: [[0.9, 0], [1.2, 1], [2.1, 1], [2.35, 0]],
  falling: [[2.3, 0], [2.55, 1], [2.95, 1], [3.15, 0]],
  // o't: 1 - yam-yashil, 0 - qurigan sarg'ish
  green: [[0, 0.45], [0.3, 1], [1.2, 0.85], [1.9, 0.55], [2.6, 0.3], [3.1, 0.08], [3.85, 0.08], [4, 0.45]],
  tall: [[0, 0.75], [0.5, 1.12], [1.5, 1], [2.6, 0.85], [3.2, 0.55], [3.9, 0.55], [4, 0.75]],
};
export const look = (name, t) => curve(LOOK[name], mod(t, 4));

// ---------------------------------------------------------------- ob-havo
export const WEATHER = {
  ochiq: { name: "Ochiq", icon: "☀", rain: 0, snow: 0, cloud: 0.1, fog: 0, wind: 0.14, hours: [2, 6], level: 0 },
  bulutli: { name: "Bulutli", icon: "☁", rain: 0, snow: 0, cloud: 0.72, fog: 0, wind: 0.25, hours: [1.5, 5], level: 1 },
  mayda: { name: "Mayda yomg‘ir", icon: "🌦", rain: 0.22, snow: 0, cloud: 0.82, fog: 0.14, wind: 0.2, hours: [1.5, 4], level: 2 },
  yomgir: { name: "Yomg‘ir", icon: "🌧", rain: 0.55, snow: 0, cloud: 0.92, fog: 0.16, wind: 0.35, hours: [1, 3.5], level: 3 },
  jala: { name: "Kuchli jala", icon: "⛈", rain: 1, snow: 0, cloud: 1, fog: 0.22, wind: 0.75, hours: [0.7, 1.6], level: 4, thunder: true },
  qor: { name: "Qor", icon: "🌨", rain: 0, snow: 0.6, cloud: 0.86, fog: 0.2, wind: 0.2, hours: [2, 6], level: 3 },
  boron: { name: "Qor bo‘roni", icon: "❄", rain: 0, snow: 1, cloud: 1, fog: 0.5, wind: 1, hours: [1, 3], level: 4 },
  tuman: { name: "Tuman", icon: "🌫", rain: 0, snow: 0, cloud: 0.5, fog: 1, wind: 0.05, hours: [1.5, 4], level: 0.5 },
  shamol: { name: "Shamol", icon: "💨", rain: 0, snow: 0, cloud: 0.3, fog: 0, wind: 0.92, hours: [1.5, 4], level: 0.5 },
};
// Xorazm: yoz jazirama va quruq, bahor-kuzda yomg'ir, qishda qor va tuman
const CHANCE = [
  { ochiq: 30, bulutli: 22, mayda: 17, yomgir: 17, jala: 9, shamol: 9, tuman: 3 },
  { ochiq: 62, bulutli: 16, mayda: 5, jala: 6, shamol: 14 },
  { ochiq: 26, bulutli: 26, mayda: 18, yomgir: 15, jala: 3, tuman: 12, shamol: 7 },
  { ochiq: 22, bulutli: 22, qor: 42, boron: 8, tuman: 13, mayda: 3, shamol: 2 },
];
const TEMP = [18, 33, 14, -3], SWING = [7, 8, 6, 4];
/** Fasl markazlari orasida silliq o'tadigan qiymat. */
function blend(values, t) {
  const x = mod(t - 0.5, 4), i = Math.floor(x), k = x - i;
  return values[i] * (1 - k) + values[(i + 1) % 4] * k;
}

export function temperature(t, hour, sky = {}) {
  const season = Math.floor(mod(t, 4));
  return blend(TEMP, t) + blend(SWING, t) * Math.sin(((hour - 9) / 24) * Math.PI * 2)
    - 4 * (sky.rain ?? 0) - 3 * (sky.snow ?? 0) - (sky.wind ?? 0) * 2 + (sky.cloud ?? 0) * (season === 3 ? 2 : -3);
}

export function pickWeather(t, hour, from = "ochiq", rnd = Math.random) {
  const season = Math.floor(mod(t, 4)), temp = temperature(t, hour);
  const level = WEATHER[from]?.level ?? 0;
  const list = Object.entries(CHANCE[season]).map(([kind, weight]) => {
    let w = weight / (1 + 0.6 * Math.abs(WEATHER[kind].level - level)); // ochiqdan birdan jala bo'lmaydi
    if (kind === from && kind !== "ochiq") w *= 0.5;
    if (kind === "tuman") w *= hour >= 3 && hour < 8 ? 4 : hour >= 10 && season !== 3 ? 0 : 1;
    return [kind, w];
  });
  let pick = rnd() * list.reduce((a, [, w]) => a + w, 0);
  let kind = list.find(([, w]) => (pick -= w) <= 0)?.[0] ?? "ochiq";
  if (WEATHER[kind].rain && temp < 0.5) kind = "qor";
  else if (WEATHER[kind].snow && temp > 4) kind = "yomgir";
  return kind;
}

export function newHavo(t = 0, hour = 7) {
  const winter = mod(t, 4) >= 3.15 && mod(t, 4) < 3.85;
  const kind = winter ? "qor" : "ochiq", w = WEATHER[kind];
  return { kind, left: 3, at: null, rain: w.rain, snow: w.snow, cloud: w.cloud, fog: w.fog, wind: w.wind, dir: 0.8, wet: 0, cover: winter ? 0.55 : 0, temp: temperature(t, hour, w), forced: 0 };
}

/** Majburan ob-havo o'rnatish (sinov va voqealar uchun). */
export function force(sky, kind, hours = 3, instant = false) {
  const w = WEATHER[kind];
  Object.assign(sky, { kind, left: hours, forced: hours });
  if (instant) for (const key of ["rain", "snow", "cloud", "fog", "wind"]) sky[key] = w[key];
}

const RATE = { rain: 1.3, snow: 1.1, cloud: 1, fog: 0.8, wind: 1.3 };
function step(sky, dh, t, hour, rnd) {
  sky.left -= dh;
  sky.forced = Math.max(0, sky.forced - dh);
  if (sky.kind === "tuman" && hour >= 11 && !sky.forced && mod(t, 4) < 3) sky.left = 0;
  if (sky.left <= 0) {
    sky.kind = pickWeather(t, hour, sky.kind, rnd);
    const [lo, hi] = WEATHER[sky.kind].hours;
    sky.left = lo + rnd() * (hi - lo);
    sky.dir += (rnd() - 0.5) * 1.2;
  }
  // fasl almashsa: yozda qor yog'ib turmaydi, qishda yomg'ir qorga aylanadi
  if (!sky.forced && WEATHER[sky.kind].rain && temperature(t, hour) < -0.5) sky.kind = "qor";
  if (!sky.forced && WEATHER[sky.kind].snow && temperature(t, hour) > 5) sky.kind = "yomgir";
  const want = WEATHER[sky.kind];
  for (const key of Object.keys(RATE)) sky[key] += clamp(want[key] - sky[key], -RATE[key] * dh, RATE[key] * dh);
  sky.temp = temperature(t, hour, sky);
  // yer: yomg'irda namlanadi, quyosh va shamolda quriydi
  if (sky.rain > 0.03) sky.wet = clamp(sky.wet + sky.rain * 1.4 * dh);
  else sky.wet = clamp(sky.wet - (0.05 + Math.max(0, sky.temp) * 0.006 + sky.wind * 0.05) * dh);
  // qor: sovuqda to'planadi, iliqda erib loy bo'ladi
  if (sky.snow > 0.03 && sky.temp <= 2) sky.cover = clamp(sky.cover + sky.snow * 0.3 * dh);
  if (sky.temp > 0.5 && sky.cover > 0) {
    const melt = Math.min(sky.cover, (sky.temp * 0.02 + sky.rain * 0.3) * dh);
    sky.cover -= melt;
    sky.wet = clamp(sky.wet + melt * 0.8);
  }
}

/** O'yin vaqtini quvib yetadi (uyquda sakrasa ham). day, time: life dagi kun va soat ulushi. */
export function advance(sky, day, time, rnd = Math.random) {
  const now = (day - 1 + time) * 24;
  if (sky.at === null || now < sky.at || now - sky.at > 24 * 40) sky.at = now; // yangi yoki buzuq holat
  let left = now - sky.at;
  if (left > 48) { sky.at = now - 48; left = 48; }
  while (left > 1e-9) {
    const dh = Math.min(0.25, left), at = sky.at + dh;
    step(sky, dh, yearT(Math.floor(at / 24) + 1, mod(at, 24) / 24), mod(at, 24), rnd);
    sky.at = at;
    left -= dh;
  }
  return sky;
}

// ---------------------------------------------------------------- ekin, mol va narxlar
/** sow: qaysi faslda ekiladi (0 bahor ... 3 qish); hardy: sovuqqa chidamli. */
export const PLANTING = {
  bugdoy: { sow: [0, 2], hardy: true },
  pomidor: { sow: [0, 1] },
  sabzi: { sow: [0, 1, 2], hardy: true },
  piyoz: { sow: [0, 2], hardy: true },
  karam: { sow: [0, 1, 2], hardy: true },
  qovun: { sow: [0, 1] },
};

/** O'sish tezligi ko'paytmasi: harorat va yorug'likka qarab. 1 - bahorgi ochiq kun. */
export function growthRate(crop, temp, cloud, night) {
  const low = PLANTING[crop]?.hardy ? 2 : 8;
  const warm = clamp((temp - low) / 10) * (temp > 36 ? 0.6 : 1);
  return warm * (night ? 0.55 : 1) * (1 - cloud * 0.3);
}

const CROP_PRICE = [1.25, 0.95, 0.8, 1.6];
export function seasonPrice(id, season) {
  if (PLANTING[id] || id === "qovun") return CROP_PRICE[season];
  if (id === "pichan") return [1.3, 0.8, 0.95, 1.7][season];
  if (id === "otin") return [1, 0.85, 1.2, 1.7][season];
  if (id === "tuxum" || id === "sut") return [1, 1, 1.05, 1.3][season];
  return 1;
}

/** Sovuqda molga pichan kerak (kuz oxiri va qish), yozda suv. */
export const needsFeed = (t) => mod(t, 4) >= 2.6 && mod(t, 4) < 4;
export const needsWater = (temp) => temp >= 30;
