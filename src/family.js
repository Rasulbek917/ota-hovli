// Oilalar: har uyda ota, ona, bolalar (ba'zida buvi yoki bobo) va ularning kun tartibi.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { paint } from "./material.js";
import { clay } from "./world.js";
import { Hero } from "./actors.js";
import { height } from "./layout.js";
import { CHILD } from "./people.js";

const FATHERS = ["Karim aka", "Anvar aka", "Ulug‘bek aka", "Shavkat aka", "Farhod aka", "Davron aka", "Aziz aka", "Bahodir aka", "Nurali aka"];
const MOTHERS = ["Mavluda opa", "Nargiza opa", "Feruza opa", "Shahlo opa", "Dilfuza opa", "Lola opa", "Muhabbat opa"];
const ELDERS = [["Ergash bobo", false], ["Qodir ota", false], ["Oysha buvi", true], ["Hanifa buvi", true]];
const BOYS = ["Alisher", "Sardorbek", "Temur", "Shohruh", "Azizbek", "Javohir"];
const GIRLS = ["Sevara", "Durdona", "Mubina", "Kamola", "Shirin", "Zuhra"];
const SHADES = [0x808080, 0x969696, 0x6a6a6a, 0xa8a8a8, 0x585858];

export const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** Kun bo'laklari: tun (uxlaydi), kech (ota darvozani yopadi), osh (davrada), kun (har kim o'z ishida). */
export function slotAt(hour) {
  if (hour < 6 || hour >= 21.5) return "tun";
  if (hour >= 20.25) return "kech";
  if (hour < 8 || (hour >= 12 && hour < 13) || hour >= 18.5) return "osh";
  return "kun";
}

/** Uy xo'jaligini tuzadi: kim kim, yoshi nechada. */
export function household(id) {
  const seed = hash(id);
  const at = (list, k) => list[(seed >>> k) % list.length];
  const list = [
    { id, kin: "ota", name: at(FATHERS, 0), female: false, age: 34 + (seed % 14) },
    { id: `${id}:2`, kin: "ona", name: at(MOTHERS, 3), female: true, age: 30 + (seed % 12) },
  ];
  const kids = 2 + (seed % 7 < 3 ? 1 : 0);
  for (let i = 0; i < kids; i++) {
    // ba'zi xonadonlarda to'ng'ich qiz balog'atga yetgan (sovchi kelishi mumkin)
    const grown = i === 0 && seed % 3 === 0;
    const female = grown || ((seed >>> (5 + i)) & 1) === 1;
    const age = grown ? 19 + (seed % 5) : 6 + ((seed >>> (9 + i)) % 7);
    if (grown) for (const parent of list.slice(0, 2)) parent.age = Math.max(parent.age, age + 20);
    list.push({ id: `${id}:${3 + i}`, kin: female ? "qiz" : "o‘g‘il", name: at(female ? GIRLS : BOYS, 7 + i * 4), female, child: age < 18, age });
  }
  if (seed % 5 < 2) {
    const [name, female] = at(ELDERS, 11);
    list.push({ id: `${id}:5`, kin: female ? "buvi" : "bobo", name, female, elder: true, age: 68 + (seed % 12) });
  }
  return list;
}

const ROLE = {
  ota: "shu xonadonning otasisan, dehqonchilik qilasan",
  ona: "shu xonadonning onasi, uy bekasisan",
  "o‘g‘il": "shu xonadonning o‘g‘lisan",
  kelin: "shu xonadonning kelinisan",
  xotin: "suhbatdoshingning xotinisan, uning hovlisida yashaysan va uni yaxshi ko‘rasan",
  qizingiz: "suhbatdoshingning qizisan, uni dada deysan",
  "o‘g‘lingiz": "suhbatdoshingning o‘g‘lisan, uni dada deysan",
  qiz: "shu xonadonning qizisan",
  bobo: "shu xonadonning bobosisan",
  buvi: "shu xonadonning buvisisan",
};

/** entry.family ni yaratadi. */
export function spawnFamily(social, entry) {
  const { house } = entry;
  const people = social.roster?.(entry) ?? household(entry.id);
  entry.family = people.map((m, index) => {
    const seed = hash(m.id);
    const body = new Hero(clone(social.models[m.female ? "ayol" : "qishloqi"]), SHADES[seed % SHADES.length], true);
    const scale = !m.child ? 1 : m.age < 2 ? 0.3 : m.age < 6 ? 0.4 + (m.age - 2) * 0.05 : CHILD + (m.age - 6) * 0.028;
    body.root.scale.setScalar(scale);
    body.animate(0, 0);
    social.scene.add(body.root);
    const c = social.character(m.id, {
      ...m, body, scale, index, entry, house, room: house.rooms[0],
      role: `${ROLE[m.kin]}, yoshing ${m.age} da`, baby: m.age < 2,
      indoors: true, slot: null, clock: seed % 9,
    });
    if (m.child) c.trait = ["sho‘x va qiziquvchan", "uyatchan", "gapga chechan", "mehribon"][seed % 4];
    c.home = social.homeSpot(house, c.room);
    body.root.position.set(c.home.x + index * 0.3, c.home.y, c.home.z);
    social.physics.actor([[0, 0, m.child ? 0.2 : 0.26]], m.child ? 1.1 : 1.7, () => (body.root.visible ? body.root : null));
    return c;
  });
}

/** Qarindoshlari haqida bir qator (AI uchun). */
export function kinship(c) {
  const others = c.entry.family.filter((m) => m !== c).map((m) => `${m.kin} ${m.name} (${m.age} yosh)`);
  return `Oilang bilan bir uyda yashaysan: ${others.join(", ")}.`;
}

// kunduzgi yumushlar: har kim o'z roliga qarab, har ikki soatda boshqasiga o'tadi
const CHORES = {
  ota: ["chopish", "otin", "ekish", "bozor", "sugorish", "orim"],
  ona: ["supurish", "pishirish", "sugorish", "tozalash", "bozor", "kir"],
  bola: ["play", "oqish", "suv", "play"],
  kichik: ["play", "sit", "play", "play"],
  keksa: ["sit", "sit", "bozor", "sit"],
};
export const DOING = {
  chopish: "hovlida yer chopyapsan", otin: "o‘tin tashiyapsan", ekish: "urug‘ ekyapsan", bozor: "bozorga borib kelyapsan",
  sugorish: "ekin sug‘oryapsan", orim: "o‘t o‘ryapsan", supurish: "hovli supuryapsan", pishirish: "ovqat tayyorlayapsan",
  tozalash: "uy tozalayapsan", kir: "kir yuvyapsan", play: "o‘ynayapsan", oqish: "kitob o‘qiyapsan", suv: "suv tashiyapsan", sit: "dam olib o‘tiribsan",
};

/** Kunning nechanchi bo'lagi va shu paytdagi yumush. */
export function choreAt(c, hour, day) {
  const block = Math.min(5, Math.max(0, Math.floor((hour - 8) / 1.75)));
  const list = CHORES[c.child ? (c.age < 6 ? "kichik" : "bola") : c.elder ? "keksa" : c.female ? "ona" : "ota"];
  return { block, chore: list[(hash(c.id) + block + day) % list.length] };
}

let material, shapes;
/** Yumush anjomi (qo'lda ko'rinadi): supurgi, o'tin bog'i, chelak. */
export function choreProp(id) {
  material ??= clay();
  shapes ??= {
    supurgi: mergeGeometries([
      paint(new THREE.CylinderGeometry(0.016, 0.018, 0.75, 6).translate(0, -0.2, 0), "taxta", 0x9a7a52),
      paint(new THREE.CylinderGeometry(0.05, 0.17, 0.34, 9, 1, true).translate(0, -0.72, 0), "somon", 0xd8bc78),
    ]),
    otin: mergeGeometries([[0, 0], [0.11, 0.01], [0.05, 0.09], [-0.06, 0.07]].map(([z, y]) =>
      paint(new THREE.CylinderGeometry(0.05, 0.055, 0.6, 7).rotateZ(Math.PI / 2).translate(0.18, y, z), "taxta", 0x6e503a))),
    chelak: mergeGeometries([
      paint(new THREE.CylinderGeometry(0.13, 0.1, 0.24, 12, 1, true).translate(0, -0.33, 0), "temir", 0x9aa3a8, 0.5, 0.6),
      paint(new THREE.TorusGeometry(0.11, 0.008, 4, 12, Math.PI).translate(0, -0.21, 0), "temir", 0x777d82, 0.5, 0.6),
    ]),
  };
  if (!shapes[id]) return null;
  const pivot = new THREE.Group();
  pivot.rotation.order = "YXZ";
  const mesh = new THREE.Mesh(shapes[id], material);
  mesh.castShadow = true;
  pivot.add(mesh);
  return pivot;
}

/** Shu bo'lakda qayerda va nima qilib turadi: {x, y, z, inside, pose, yaw}. */
function spotFor(social, c, slot, chore) {
  const { house, index: i } = c, room = house.rooms[0];
  const n = c.entry.family.length;
  const w = room.x1 - room.x0, d = room.z1 - room.z0;
  const inside = (x, z, pose, turn) => ({ ...social.spot(house, room, x, z), inside: true, pose, yaw: house.item.rot + turn });

  const meal = () => {
    // xontaxta atrofida davra qurib o'tirishadi
    const a = (i / n) * Math.PI * 2 + 0.4, k = house.k, t = house.table;
    const x = t.x + Math.sin(house.item.rot + a) * 0.82 * k, z = t.z + Math.cos(house.item.rot + a) * 0.82 * k;
    return { x, y: t.y, z, inside: true, pose: "sit", dine: true, yaw: house.item.rot + a + Math.PI };
  };
  if (c.baby) {
    // chaqaloq uyda, onasi yaqinida yotadi
    return inside(room.x0 + 0.55, (room.z0 + room.z1) / 2, "lie", 0);
  }
  if (slot === "tun") {
    // karavotda, sig'maganlar gilam ustida
    const bed = house.beds[i];
    if (bed) return { x: bed.x, y: bed.y + bed.lift, z: bed.z, inside: true, pose: "lie", yaw: bed.yaw };
    const step = Math.min(0.7, (w - 0.8) / Math.max(1, n - 1));
    return inside(room.x0 + 0.4 + i * step, room.z1 - Math.min(1.1, d / 2), "lie", 0);
  }
  if (slot === "osh") return meal();
  if (slot === "kech") {
    const gate = c.kin === "ota" ? social.homes?.gateFor(house) : null;
    if (!gate || gate.shut) return meal();
    gate.keeper = true;
    return { x: gate.inner.x, y: height(gate.inner.x, gate.inner.z), z: gate.inner.z, inside: false, pose: "close", yaw: gate.rot, gate, after: meal() };
  }

  // kunduzi: hovlida, eshik oldida
  const way = social.work.doorway(c);
  if (!way) return meal();
  const { door, out } = way;
  const side = [1.6, -1.6, 0.6, -2.6, 2.6][i], far = [1.4, 0.3, 1.9, 0.9, 0.2][i];
  let x = out.x + door.nz * side + door.nx * far, z = out.z - door.nx * side + door.nz * far;
  if (!social.work.nav.free(x, z) || !social.work.nav.clear(out.x, out.z, x, z)) { x = out.x + door.nx * i * 0.6; z = out.z + door.nz * i * 0.6; }
  const yaw = Math.atan2(door.nx, door.nz);
  const here = { x, y: height(x, z), z, inside: false, pose: "sit", yaw };
  /** Hovlidagi boshqa bo'sh nuqta. */
  const free = (dx, dz) => {
    const to = { x: x + dx, z: z + dz };
    return social.work.nav.free(to.x, to.z) && social.work.nav.clear(x, z, to.x, to.z) ? to : { x, z };
  };
  switch (chore) {
    case "chopish": return { ...here, pose: "ketmon" };
    case "ekish": return { ...here, pose: "urug" };
    case "sugorish": return { ...here, pose: "leyka" };
    case "orim": return { ...here, pose: "oroq" };
    case "pishirish": case "kir": return { ...here, pose: "squat" };
    case "supurish": return { ...here, pose: "supur" };
    case "tozalash": return { ...inside(room.x0 + 0.5 + (i % 3) * 0.7, (room.z0 + room.z1) / 2, "supur", 0) };
    case "otin": case "suv": return { ...here, pose: "tashish", to: free(-door.nz * 3.2 + door.nx * 1.4, door.nx * 3.2 + door.nz * 1.4), prop: chore === "suv" ? "chelak" : "otin" };
    case "bozor": {
      // bozor rastalari orasida aylanib, keyin uyga qaytadi
      const k = hash(c.id) % 40;
      return { x: 11 + k, y: 0, z: k % 2 ? 37.4 : 45.6, inside: false, pose: "stand", yaw: k % 2 ? Math.PI : 0, prop: "chelak" };
    }
    case "play": return { ...here, pose: "play" };
    default: return here;
  }
}

/** Tinch paytda oila a'zosining bir kadri. */
export function live(social, c, dt, slot) {
  const { work } = social, root = c.body.root, p = root.position;
  let chore = null;
  if (slot === "kun") {
    const now = choreAt(c, work.life.time * 24, work.life.day);
    chore = now.chore;
    slot = `kun${now.block}`;
  }
  if (c.slot !== slot) {
    const snap = c.slot === null; // ko'rinmay turganida: darhol joyiga qo'yiladi
    c.slot = slot;
    c.spot = spotFor(social, c, chore ? "kun" : slot, chore);
    c.doing = chore ? DOING[chore] : null;
    c.wait = snap ? 0 : Math.random() * 5;
    Object.assign(c, { path: null, entering: false, play: null });
    if (snap) {
      p.set(c.spot.x, c.spot.y, c.spot.z);
      root.rotation.y = c.spot.yaw;
      c.indoors = c.spot.inside;
    }
  }
  c.clock += dt;
  c.seated = c.asleep = false;
  c.chore = null;
  c.speed = 0;
  if (c.wait > 0) {
    c.wait -= dt;
    c.body.animate(dt, 0);
    return work.hold(c);
  }

  let target = c.spot, pace = c.elder ? 1 : 1.5;
  if (c.spot.pose === "tashish") {
    // ikki joy orasida yuk tashiydi: olib, eltib qo'yadi
    target = c.leg ? { ...c.spot.to, inside: false } : c.spot;
    pace = 1.1;
  }
  if (c.spot.pose === "supur" && !c.spot.inside) {
    if (!c.play || (c.play.time -= dt) <= 0) {
      const x = c.spot.x + (Math.random() - 0.5) * 2.2, z = c.spot.z + (Math.random() - 0.5) * 2.2;
      c.play = { time: 4 + Math.random() * 3, x, z, inside: false };
      if (!work.nav.free(x, z) || !work.nav.clear(p.x, p.z, x, z)) Object.assign(c.play, { x: c.spot.x, z: c.spot.z });
      c.path = null;
    }
    target = c.play;
    pace = 0.45;
  }
  if (c.spot.pose === "play") {
    // bola hovlida yugurib o'ynaydi
    if (!c.play || (c.play.time -= dt) <= 0) {
      const x = c.spot.x + (Math.random() - 0.5) * 3.4, z = c.spot.z + (Math.random() - 0.5) * 3.4;
      c.play = { time: 2 + Math.random() * 4, x, z, inside: false };
      if (c.indoors || !work.nav.free(x, z) || !work.nav.clear(p.x, p.z, x, z)) Object.assign(c.play, { x: c.spot.x, z: c.spot.z });
      c.path = null;
    }
    target = c.play;
    pace = 2.4;
  }

  if (!work.moveTo(c, target, dt, pace)) {
    c.body.animate(dt, c.speed / c.scale);
    c.chore = c.spot.pose === "supur" ? "supurgi" : c.spot.pose === "tashish" ? (c.leg ? c.spot.prop : null) : c.spot.prop ?? null;
    if (c.spot.pose === "supur") c.body.work("supur", (c.clock % 1.6) / 1.6);
    // qotib qolmaslik: uzoq vaqt siljimasa, joyiga o'tkaziladi
    if ((c.still = (c.still ?? 0) + dt) > 6) {
      if (c.last && Math.hypot(p.x - c.last.x, p.z - c.last.z) < 0.4) {
        p.set(target.x, target.y ?? height(target.x, target.z), target.z);
        c.indoors = !!target.inside;
        c.entering = false;
        c.path = null;
      }
      c.last = { x: p.x, z: p.z };
      c.still = 0;
    }
    return work.hold(c);
  }
  c.still = 0;
  const { pose, yaw } = c.spot;
  if (pose !== "play" && pose !== "supur") root.rotation.y = yaw;
  if (pose === "tashish") {
    // yetib bordi: engashib yukni oladi yoki qo'yadi, keyin narigi tomonga
    c.chore = null;
    c.body.squat((c.clock % 1.6) / 1.6, 0.8);
    if ((c.turn = (c.turn ?? 1.6) - dt) <= 0) { c.leg = !c.leg; c.turn = 1.6; c.path = null; }
  } else if (pose === "supur") {
    c.chore = "supurgi";
    c.body.work("supur", (c.clock % 1.6) / 1.6);
  } else if (pose === "squat") {
    p.y = c.spot.y;
    c.body.squat((c.clock % 1.7) / 1.7, 0.85);
  } else if (pose === "stand") {
    c.chore = c.spot.prop;
    root.rotation.y = yaw + Math.sin(c.clock * 0.4) * 0.5;
    c.body.animate(dt, 0);
  } else if (pose === "urug" || pose === "oroq") {
    p.y = height(p.x, p.z);
    c.chore = pose;
    if (pose === "oroq") c.body.work("oroq", (c.clock % 1.2) / 1.2);
    else c.body.work("urug", (c.clock % 1.7) / 1.7);
  } else if (pose === "close") {
    // darvozani itarib yopadi, keyin davraga qaytadi
    c.spot.gate.hand = true;
    c.body.animate(dt, 0);
    if ((c.spot.hold = (c.spot.hold ?? 1.8) - dt) <= 0) { c.spot = c.spot.after; c.path = null; }
    return work.hold(c);
  }
  if (["tashish", "supur", "squat", "stand", "urug", "oroq"].includes(pose)) return work.hold(c); // holat yuqorida berildi
  if (pose === "lie") {
    c.asleep = true;
    c.body.lie(dt);
  } else if (pose === "sit") {
    c.seated = true;
    c.body.sit(dt, true, undefined, c.spot.dine);
  } else if (pose === "ketmon" || pose === "leyka") {
    p.y = height(p.x, p.z);
    c.chore = pose;
    c.body.work(pose, (c.clock % 1.7) / 1.7);
  } else c.body.animate(dt, 0);
  work.hold(c);
}
