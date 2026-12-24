// Avlodlar: yillar o'tishi, to'y, farzand, ulg'ayish, qarish va vafot. Sof hisob: holat oddiy obyekt
// (o'yin bilan birga saqlanadi), Node'da o'nlab yillik sinovdan o'tadi.

export const SPEEDS = [1, 4, 12, 24]; // bir yil necha o'yin kuni
const ROOM = 7; // bir xonadonda ko'pi bilan
const BOYS = ["Alisher", "Sardor", "Temur", "Shohruh", "Azizbek", "Javohir", "Bekzod", "Jasur", "Otabek", "Doniyor", "Islom", "Sanjar", "Ulug‘bek", "Farrux", "Nodir", "Rustam", "Sherzod", "Akmal", "Diyor", "Umid", "Elyor", "Husan", "Zafar", "Ilyos"];
const GIRLS = ["Sevara", "Durdona", "Mubina", "Kamola", "Shirin", "Zuhra", "Madina", "Sevinch", "Zilola", "Robiya", "Nilufar", "Gulbahor", "Dildora", "Malika", "Nargiza", "Feruza", "Shahlo", "Mohira", "Oysha", "Lola", "Gulsanam", "Iroda", "Munisa", "Saida"];
const SUFFIX = / (aka|opa|bobo|buvi|ota)$/;

/** Yoshiga qarab murojaat: "Temur", "Temur aka", "Temur ota". */
export function callName(name, female, age) {
  if (age >= 62) return `${name} ${female ? "buvi" : "ota"}`;
  if (age >= 25) return `${name} ${female ? "opa" : "aka"}`;
  return name;
}

export const ageOf = (n, p) => Math.floor(n.t - p.born);

const note = (n, text) => {
  n.log.push({ year: Math.floor(n.t), text });
  if (n.log.length > 60) n.log.shift();
};

function add(n, data) {
  const id = data.id ?? `n${n.next++}`;
  return (n.people[id] = { father: null, mother: null, spouse: null, ...data, id });
}

/** houses: [{id, members: [{id, name, female, age, kin}]}] — o'yin boshidagi xonadonlar. */
export function newNasl(houses, day = 1) {
  const n = { t: 0, ticked: 0, day, speed: 4, people: {}, houses: {}, next: 1, log: [], born: 0, died: 0, wed: 0, target: 0, player: { spouse: null, children: [] }, public: {} };
  for (const { id, members } of houses) {
    const list = members.map((m) => add(n, { id: m.id, name: m.name.replace(SUFFIX, ""), female: m.female, born: -m.age - 0.01, house: id }));
    const by = (kin) => list[members.findIndex((m) => m.kin === kin)];
    const father = by("ota"), mother = by("ona"), elder = by("bobo") ?? by("buvi");
    if (father && mother) [father.spouse, mother.spouse] = [mother.id, father.id];
    for (let i = 0; i < members.length; i++)
      if (members[i].kin === "qiz" || members[i].kin === "o‘g‘il") Object.assign(list[i], { father: father?.id ?? null, mother: mother?.id ?? null });
    if (elder && father) father[elder.female ? "mother" : "father"] = elder.id;
    n.houses[id] = list.map((p) => p.id);
    n.target += list.length;
  }
  return n;
}

const living = (n, house) => (n.houses[house] ?? []).map((id) => n.people[id]);
const population = (n) => Object.values(n.houses).reduce((s, list) => s + list.length, 0);
const kinOfBlood = (a, b) => a.id === b.father || a.id === b.mother || b.id === a.father || b.id === a.mother
  || (a.father && a.father === b.father) || (a.mother && a.mother === b.mother);

function moveTo(n, p, house) {
  const old = n.houses[p.house];
  if (old) old.splice(old.indexOf(p.id), 1);
  p.house = house;
  n.houses[house].push(p.id);
}

function freshName(n, female, house, rnd) {
  const used = new Set(living(n, house).map((p) => p.name));
  const pool = (female ? GIRLS : BOYS).filter((name) => !used.has(name));
  return pool[Math.floor(rnd() * pool.length)] ?? (female ? "Gulnoza" : "Bobur");
}

/** Bir yil o'tdi. Qaytaradi: [{kind, house, ids, text}] */
function tick(n, rnd) {
  const events = [];
  const emit = (kind, house, text, ids) => { events.push({ kind, house, text, ids }); note(n, text); };

  // vafot: keksalik bilan ehtimoli ortadi
  for (const list of Object.values(n.houses))
    for (const id of [...list]) {
      const p = n.people[id], age = ageOf(n, p);
      const risk = age >= 96 ? 1 : age >= 62 ? (age - 60) * (age - 60) * 0.00035 : 0.0008;
      if (rnd() >= risk) continue;
      p.died = Math.floor(n.t);
      list.splice(list.indexOf(id), 1);
      const mate = p.spouse && n.people[p.spouse];
      if (mate && !mate.died) mate.spouse = null;
      if (n.player.spouse === id) n.player.spouse = null;
      n.died++;
      emit("vafot", p.house, `${callName(p.name, p.female, age)} ${age} yoshida olamdan o‘tdi.`, [id]);
    }

  // to'y: turli xonadonning balog'atga yetgan yoshlari
  const single = (p) => !p.spouse;
  const everyone = Object.keys(n.houses).flatMap((h) => living(n, h));
  const grooms = everyone.filter((p) => !p.female && single(p) && ageOf(n, p) >= 20 && ageOf(n, p) <= 40);
  for (const bride of everyone.filter((p) => p.female && single(p) && ageOf(n, p) >= 18 && ageOf(n, p) <= 32)) {
    if (rnd() > 0.45) continue;
    const fit = grooms.filter((g) => !g.spouse && g.house !== bride.house && !kinOfBlood(g, bride) && Math.abs(ageOf(n, g) - ageOf(n, bride)) <= 10);
    if (!fit.length) continue;
    const groom = fit[Math.floor(rnd() * fit.length)];
    const home = n.houses[groom.house].length < ROOM ? groom.house : n.houses[bride.house].length < ROOM ? bride.house : null;
    if (!home) continue;
    [bride.spouse, groom.spouse] = [groom.id, bride.id];
    moveTo(n, home === groom.house ? bride : groom, home);
    n.wed++;
    emit("toy", home, `${groom.name} va ${bride.name} turmush qurishdi.`, [groom.id, bride.id]);
  }

  // farzand: aholi ko'payib ketsa kamroq tug'iladi
  const crowd = population(n) / Math.max(1, n.target);
  const chance = crowd > 1.2 ? 0.06 : crowd > 1 ? 0.18 : 0.34;
  for (const house of Object.keys(n.houses)) {
    for (const mother of living(n, house).filter((p) => p.female && p.spouse)) {
      const father = mother.spouse === "player" ? { id: "player" } : n.people[mother.spouse];
      const age = ageOf(n, mother), mine = house === "uyim";
      if (!father || age < 18 || age > 43 || n.houses[house].length >= (mine ? 5 : ROOM)) continue; // sizda: xotin va ko'pi bilan 4 farzand
      if (rnd() > (mine ? 0.4 : chance)) continue;
      const female = rnd() < 0.5;
      const child = add(n, { name: freshName(n, female, house, rnd), female, born: n.t - 0.001, house, father: father.id, mother: mother.id });
      n.houses[house].push(child.id);
      if (mine) n.player.children.push(child.id);
      n.born++;
      emit("farzand", house, `${mine ? "Sizning oilangizda" : `${mother.name}ning oilasida`} ${female ? "qiz" : "o‘g‘il"} tug‘ildi: ${child.name}.`, [child.id]);
    }
  }

  // bo'shab qolgan xonadonga yosh oila ko'chib keladi
  for (const [house, list] of Object.entries(n.houses)) {
    if (house === "uyim" || list.length > 1 || (list.length === 1 && population(n) >= n.target)) continue;
    const h = add(n, { name: freshName(n, false, house, rnd), female: false, born: n.t - 22 - Math.floor(rnd() * 6), house });
    list.push(h.id);
    const w = add(n, { name: freshName(n, true, house, rnd), female: true, born: n.t - 19 - Math.floor(rnd() * 6), house, spouse: h.id });
    list.push(w.id);
    h.spouse = w.id;
    emit("kochdi", house, `Mahallaga yosh oila ko‘chib keldi: ${h.name} va ${w.name}.`, [h.id, w.id]);
  }

  // bozorchi, qassob kabi ko'cha odamlari ham qariydi: ishni farzandiga topshiradi
  for (const [id, p] of Object.entries(n.public)) {
    if (ageOf(n, p) < 74) continue;
    const heir = (p.female ? GIRLS : BOYS)[Math.floor(rnd() * BOYS.length)];
    const words = p.name.split(" ");
    const name = words.length >= 3 ? `${words[0]} ${heir}` : /(xola|opa|sotuvchi|sotar)$/.test(p.name) ? p.name : heir;
    emit("voris", null, `${p.name} qarib, ishini ${p.female ? "qiziga" : "o‘g‘liga"} topshirdi.`, [id]);
    Object.assign(p, { name, born: n.t - 23 - Math.floor(rnd() * 8), gen: (p.gen ?? 1) + 1 });
  }

  prune(n);
  return events;
}

/** Xonadonsiz ko'cha odamini ro'yxatga oladi (bir marta). */
export function register(n, id, name, female, age) {
  return (n.public[id] ??= { name, female, born: n.t - age - 0.01, gen: 1 });
}

/** Saqlanadigan yozuv cheksiz o'smasin: eng eski marhumlar o'chiriladi (tiriklarning ota-onasi qoladi). */
function prune(n) {
  const dead = Object.values(n.people).filter((p) => p.died !== undefined);
  if (dead.length <= 300) return;
  const needed = new Set(Object.values(n.houses).flat().flatMap((id) => [n.people[id].father, n.people[id].mother]));
  dead.sort((a, b) => a.died - b.died);
  for (const p of dead.slice(0, dead.length - 300)) if (!needed.has(p.id)) delete n.people[p.id];
}

/** O'yin kuni o'zgarganda chaqiriladi. */
export function passDays(n, day, rnd = Math.random) {
  if (day <= n.day) return [];
  n.t += (day - n.day) / n.speed;
  n.day = day;
  const events = [];
  while (Math.floor(n.t) > n.ticked) {
    n.ticked++;
    events.push(...tick(n, rnd));
  }
  return events;
}

/** Xonadon a'zolari o'yin uchun: kim kimga kim, yoshi va hayot davri. */
export function roster(n, house) {
  const list = living(n, house);
  const here = new Set(list.map((p) => p.id));
  // ro'zg'or boshi: shu uyda tug'ilmagan yoki eng katta (60 dan kichik) erkak
  const adults = list.filter((p) => ageOf(n, p) >= 18);
  const head = [...adults].filter((p) => !p.female && ageOf(n, p) < 62).sort((a, b) => a.born - b.born)[0];
  const lady = head?.spouse && here.has(head.spouse) ? n.people[head.spouse] : [...adults].filter((p) => p.female && ageOf(n, p) < 62).sort((a, b) => a.born - b.born)[0];
  return list.map((p) => {
    const age = ageOf(n, p), child = age < 18, elder = age >= 62;
    let kin = p.female ? "qiz" : "o‘g‘il";
    if (house === "uyim") kin = p.id === n.player.spouse ? "xotin" : p.female ? "qizingiz" : "o‘g‘lingiz";
    else if (elder) kin = p.female ? "buvi" : "bobo";
    else if (p === head) kin = "ota";
    else if (p === lady) kin = "ona";
    else if (!child && p.spouse && here.has(p.spouse)) kin = p.female ? "kelin" : "o‘g‘il";
    const stage = age < 2 ? "chaqaloq" : age < 6 ? "kichkintoy" : age < 13 ? "bola" : age < 18 ? "o‘smir" : elder ? "keksa" : "katta";
    return { id: p.id, name: callName(p.name, p.female, age), female: p.female, age, child, elder, kin, stage, spouse: p.spouse };
  }).sort((a, b) => order(a) - order(b) || b.age - a.age);
}
const order = (m) => (m.kin === "ota" || m.kin === "xotin" ? 0 : m.kin === "ona" ? 1 : m.elder ? 3 : 2);

/** Ota-onasining ismlari. */
export function parents(n, id) {
  const p = n.people[id];
  if (!p) return [];
  return [p.father, p.mother].map((k) => (k === "player" ? "siz" : n.people[k]?.name)).filter(Boolean);
}

/** Sizga turmushga chiqa oladimi: bo'ydoq, 18–30 yosh, va siz hali uylanmagansiz. */
export function eligible(n, id) {
  const p = n.people[id];
  if (!p || n.player.spouse || p.died !== undefined || !p.female || p.spouse) return false;
  const age = ageOf(n, p);
  return age >= 18 && age <= 30;
}

export function marryPlayer(n, id) {
  if (!eligible(n, id)) return false;
  const p = n.people[id];
  n.houses.uyim ??= [];
  p.spouse = "player";
  moveTo(n, p, "uyim");
  n.player.spouse = id;
  n.wed++;
  note(n, `Siz va ${p.name} turmush qurdingiz.`);
  return true;
}

export function summary(n) {
  return { year: Math.floor(n.t), people: population(n), born: n.born, died: n.died, wed: n.wed };
}
