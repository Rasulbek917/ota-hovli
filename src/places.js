// Qishloqdagi joylar: "bozorga bor", "choyxonaga olib bor" kabi buyruqlarni tushunish va uzoq yo'l.
import { household } from "./family.js";
import { STREETS_X, STREETS_Z } from "./layout.js";

const Q = "[’‘'ʻ`]?"; // o‘ / g‘ belgisining har xil yozilishi
const re = (source) => new RegExp(source.replaceAll("~", Q), "i");

// tartib muhim: "chorva bozori" oddiy "bozor" dan oldin
export const PLACES = {
  chorva: { name: "chorva bozori", x: 25, z: 151.4, re: re("chorva|mol bozor|hayvon bozor|qo~y bozor") },
  soyish: { name: "so‘yishxona", x: 52, z: 20.6, re: re("so~yishxona|so~yish joy|qushxona") },
  qassob: { name: "qassob do‘koni", x: 48, z: 35.8, re: re("qassob|go~sht do~kon|go~shtxona") },
  temirchi: { name: "temirchi ustaxonasi", x: 77, z: 31, re: re("temirchi|temirxona") },
  otchi: { name: "otchi (ot sotuvchi)", x: 53, z: 44.6, re: re("otchi|ot sot|ot bozor") },
  bozor: { name: "bozor", x: 30, z: 37.2, re: re("bozor") },
  choyxona: { name: "choyxona", x: -24, z: 36, re: re("choyxona") },
  uyim: { name: "sizning hovlingiz", x: 0, z: -6, re: re("\\b(uyim|hovlim|uyimiz|hovlimiz)") },
  tomorqa: { name: "tomorqa", x: 28, z: -3, re: re("tomorqa|polizim|ekinzor") },
  yaylov: { name: "yaylov", x: -64, z: 180, re: re("yaylov|o~tloq|tog~(ga|lar|ga qarab)") },
  quduq: { name: "quduq", x: -7, z: -1.9, re: re("quduq") },
  asalari: { name: "asalarizor", x: -222, z: 186, re: re("asalari|asalzor") },
  orikzor: { name: "o‘rikzor", x: -38, z: 4, re: re("o~rikzor|bog~ga|bog~iga") },
  ariq: { name: "ariq bo‘yi", x: 0, z: 18, re: re("ariq|daryo|suv bo~y") },
  rais: { name: "rais turadigan maydon", x: -8, z: 37, re: re("\\brais") },
  ormon: { name: "o‘rmon", x: -155, z: -356, re: re("o~rmon|daraxtzor|to~qay") },
  qurol: { name: "qurol savdogari", x: 226, z: -118, re: re("qurol|miltiq|yarog") },
  posbon: { name: "posbonxona", x: 0, z: 70, re: re("posbon|qamoqxona") },
};

/** AI bergan kalit ("bozor") yoki matndagi so'z bo'yicha joy. law - posbonxonaning haqiqiy o'rni uchun. */
export function findPlace(text, social, from) {
  if (!text) return null;
  const match = (said) => Object.keys(PLACES).find((k) => PLACES[k].re.test(said));
  // ovozdan tanilgan matnda ortiqcha tutuq belgisi bo'lishi mumkin ("bo'zorga")
  const key = Object.hasOwn(PLACES, text) ? text : match(text) ?? match(text.replace(/[’‘'ʻ`]/g, ""));
  if (key === "posbon" && social.law) return { name: PLACES.posbon.name, x: social.law.site.x, z: social.law.site.z };
  if (key) return PLACES[key];
  return houseOf(text, social, from);
}

/** "Anvar akaning uyiga olib bor" - shu ismli odam yashaydigan eng yaqin uy. */
function houseOf(text, social, from) {
  if (!/uy/i.test(text)) return null;
  const low = text.toLowerCase();
  let best = null, d = Infinity;
  for (const entry of social.houses) {
    const member = (social.roster?.(entry) ?? household(entry.id)).find((m) => low.includes(m.name.split(" ")[0].toLowerCase()));
    if (!member) continue;
    const k = Math.hypot(entry.house.item.x - from.x, entry.house.item.z - from.z);
    if (k < d) { d = k; best = { entry, member }; }
  }
  const way = best && social.work.doorway({ house: best.entry.house });
  return way ? { name: `${best.member.name}ning uyi`, x: way.out.x, z: way.out.z } : null;
}

const nearestOf = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

/** Uzoq manzilga ko'chalar bo'ylab boradigan bo'laklar: [{x, z}] (oxirgisi manzil). */
export function route(from, to) {
  if (Math.hypot(to.x - from.x, to.z - from.z) < 55) return [{ x: to.x, z: to.z }];
  const z0 = nearestOf(STREETS_Z, from.z), z1 = nearestOf(STREETS_Z, to.z);
  const points = [{ x: from.x, z: z0 }];
  if (z0 !== z1) {
    // o'z hovlingiz orqasidan ko'cha o'tmaydi
    const blocked = (x) => x === 0 && Math.min(z0, z1) < 7 && Math.max(z0, z1) > -38;
    const x = STREETS_X.filter((s) => !blocked(s)).reduce((a, b) => (Math.abs(b - from.x) + Math.abs(b - to.x) < Math.abs(a - from.x) + Math.abs(a - to.x) ? b : a));
    points.push({ x, z: z0 }, { x, z: z1 });
  }
  points.push({ x: to.x, z: z1 }, { x: to.x, z: to.z });
  // A* yengil bo'lishi uchun har bir bo'lak 35 m dan oshmaydi
  const out = [];
  let a = from;
  for (const b of points) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 35));
    for (let i = 1; i <= n; i++) out.push({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n });
    a = b;
  }
  return out.filter((q, i) => i === out.length - 1 || Math.hypot(q.x - from.x, q.z - from.z) > 3);
}
