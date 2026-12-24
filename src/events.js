// Kalendar, bayramlar (tayyorgarligi bilan), mahalla raisi, haftalik majlis va odamlarning o'zaro suhbati.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero } from "./actors.js";
import { height } from "./layout.js";
import { clay } from "./world.js";
import * as talk from "./talk.js";
import { price } from "./life.js";
import { calendarDay, calendarDays, yearDays } from "./fasl.js";
import { pairTalk } from "./suhbat.js";

// Bayram taqvimi 24 birlikdan iborat (oyiga 2 ta). 1-kun - martning boshi.
// Fasl uzunligi o'zgarsa ham har bir bayram yiliga bir marta keladi (fasl.js).
const MONTHS = ["Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr", "Yanvar", "Fevral"];
export const YEAR = 24;
export const HOLIDAYS = {
  1: { name: "Navro‘z", date: "21-mart", greet: "Navro‘z muborak! Sumalak pishiramiz, hamma choyxona yoniga kelsin!", food: "sumalak" },
  2: { name: "To‘y", date: "mahalla to‘yi", greet: "Bugun qo‘shnining to‘yi! Hamma maydonga, karnay-surnay chalinadi!", food: "to‘y oshi", wedding: true },
  4: { name: "Ramazon hayiti", date: "aprel", greet: "Hayit muborak! Bugun eshiklar ochiq, qo‘ni-qo‘shnilarni yo‘qlang.", food: "bayram oshi", open: true },
  5: { name: "Xotira va qadrlash kuni", date: "9-may", greet: "Bugun Xotira kuni. Keksalarni ziyorat qilaylik.", food: "osh" },
  8: { name: "Qurbon hayiti", date: "iyun", greet: "Qurbon hayiti muborak! Uylarga mehmonga kiring.", food: "bayram oshi", open: true },
  9: { name: "Beshik to‘yi", date: "mahalla to‘yi", greet: "Bugun beshik to‘yi, marhamat, oshga!", food: "to‘y oshi" },
  12: { name: "Mustaqillik kuni", date: "1-sentabr", greet: "Mustaqillik bayrami muborak! Maydonda to‘y-tomosha!", food: "osh" },
  15: { name: "Hosil bayrami", date: "oktabr", greet: "Hosil bayrami! Kim eng ko‘p hosil oldi, qani ko‘raylik!", food: "osh" },
  17: { name: "To‘y", date: "mahalla to‘yi", greet: "Bugun yana to‘y! Kuyov bilan kelinni qutlanglar!", food: "to‘y oshi", wedding: true },
  20: { name: "Yangi yil", date: "1-yanvar", greet: "Yangi yil muborak! Hammaga sog‘liq va baraka!", food: "bayram oshi" },
};

export const holidayOn = (day) => calendarDays(day).map((i) => HOLIDAYS[i]).find(Boolean) ?? null;
export const monthOf = (day) => MONTHS[calendarDay(day) >> 1];
/** Haftalik mahalla majlisi: har 7 kunda (bayramga to'g'ri kelsa, o'tkazilmaydi). */
export const meetingOn = (day) => day % 7 === 4 && !holidayOn(day);
export const FINE = 10000;

/** Kelayotgan bayramlar: [{in, holiday}]. */
export function upcoming(day, count = 6) {
  const out = [];
  for (let i = 0; out.length < count && i < yearDays() * 2; i++) {
    const holiday = holidayOn(day + i);
    if (holiday) out.push({ in: i, holiday });
  }
  return out;
}

const SQUARE = { x: -8, z: 34 };
const TABLE = { x: -8.5, z: 38.6 }; // dasturxon o'rtasi
const DANCE = { x: -8, z: 33.4 }; // raqs davrasi'ning o'rtasi
const BUTCHER = { x: -12.2, z: 30.5 }; // tovuq so'yiladigan joy
const HOUSE = { x: -12, z: 46 }; // rais uyining oldi
const DISHES = 26;
const CHICKENS = 4;
const AGENDA = [
  "Birinchi masala: ariqlarni tozalaymiz. Har xonadondan bir kishi hasharga chiqadi.",
  "Ikkinchisi: kechqurun darvozalar berk bo‘lsin, mahallada o‘g‘ri yuribdi.",
  "Uchinchisi: yaylovda pichan o‘rimi boshlandi, erkaklar, ertalabdan chiqinglar.",
  "To‘rtinchisi: kim qarzdor bo‘lsa, muddatida uzsin, gap-so‘z bo‘lmasin.",
  "Oxirgisi: ishlagan yigit xor bo‘lmaydi. Bekor yurmanglar!",
];

/** Davra raqsida har 16 zarbning oxirgi 4 tasida bir marta o'z atrofida aylanadi. */
export const spin = (beat) => THREE.MathUtils.smoothstep(beat % 16, 12, 16) * Math.PI * 2;

export class Events {
  /** hooks: toast(), chicken(), honor(n), perform(clip, sekund, keyin), talk(c), changed(), beat(), dance() */
  constructor({ social, work, life, hooks }) {
    Object.assign(this, { social, work, life, hooks });
    this.guests = [];
    this.stage = null;
    this.announced = 0;
    this.chatIn = 45;
    this.queue = [];
    this.queueIn = 0;
    const body = new Hero(clone(social.models.qishloqi), 0x9a9a9a, true);
    body.root.position.set(HOUSE.x, height(HOUSE.x, HOUSE.z), HOUSE.z);
    body.animate(0, 0);
    social.scene.add(body.root);
    this.head = social.character("rais", { body, name: "Rais Ilhom aka", female: false, indoors: false, chief: true, puppet: true, role: "mahalla raisisan: majlis va bayramlarni o‘tkazasan, kelmaganlardan hisob so‘raysan" });
    social.extra.push(this.head);
    // kelin-kuyov: faqat to'y kuni maydon o'rtasida turadi
    this.couple = [["ayol", 0xe4e4e4, -0.45], ["qishloqi", 0x2e2e2e, 0.45]].map(([model, shade, dx]) => {
      const one = new Hero(clone(social.models[model]), shade, true);
      one.root.position.set(SQUARE.x + dx, height(SQUARE.x, SQUARE.z), SQUARE.z);
      one.root.visible = false;
      one.animate(0, 0);
      social.scene.add(one.root);
      return one;
    });
    this.build();
  }

  get today() {
    // bayram bo'lmagan kuni ham mahallada kimdir uylansa — to'y
    // o'zingizning to'yingiz bayramdan ham ustun
    const toy = this.life.toy === this.life.day ? { name: "To‘y", date: "mahalla to‘yi", greet: this.life.toyText, food: "to‘y oshi", wedding: true } : null;
    if (toy && this.life.wedding === this.life.day) return toy;
    return holidayOn(this.life.day) ?? toy;
  }
  /** Bayramning qaysi payti: "tayyorgarlik", "bayram", "majlis" yoki null. */
  get phase() {
    if (this.court) return null; // mahalla yig'ini tugaguncha maydon band
    const hour = this.life.time * 24;
    if (this.today) return hour >= 7 && hour < 10.5 ? "tayyorgarlik" : hour >= 10.5 && hour < 19 ? "bayram" : null;
    return meetingOn(this.life.day) && hour >= 16 && hour < 18.5 && !this.head?.raid ? "majlis" : null;
  }
  get festival() { return this.phase === "bayram"; }

  // ---------------------------------------------------------------- dasturxon, qozon, bezak
  build() {
    const scene = this.social.scene;
    const mat = {
      cloth: clay(0xe8e0cc), bread: clay(0xc4863e, { roughness: 0.7 }), pot: clay(0x2a2725, { roughness: 0.5, metalness: 0.4 }),
      china: clay(0xe6e9ee, { roughness: 0.2 }), food: clay(0xb8772c, { roughness: 0.6 }), wood: clay(0x6e4c2c), flag: clay(0x2e7a56), dark: clay(0x9a2f2a),
      blood: new THREE.MeshStandardMaterial({ color: 0x4a0806, roughness: 0.16, metalness: 0.15 }),
    };
    const mesh = (parent, geometry, material, x, y, z) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const base = height(TABLE.x, TABLE.z);
    this.cloth = mesh(scene, new THREE.BoxGeometry(6.2, 0.02, 1.2), mat.cloth, TABLE.x, base + 0.025, TABLE.z);
    this.dishes = [];
    for (let i = 0; i < DISHES; i++) {
      const dish = new THREE.Group(), kind = i % 5;
      if (kind === 0) mesh(dish, new THREE.CylinderGeometry(0.17, 0.18, 0.05, 16), mat.bread, 0, 0.025, 0);
      else if (kind === 1) {
        mesh(dish, new THREE.CylinderGeometry(0.26, 0.18, 0.06, 20), mat.china, 0, 0.03, 0);
        mesh(dish, new THREE.SphereGeometry(0.19, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat.food, 0, 0.05, 0).scale.y = 0.55;
      } else if (kind === 2) {
        mesh(dish, new THREE.SphereGeometry(0.11, 14, 10), mat.china, 0, 0.1, 0);
        mesh(dish, new THREE.CylinderGeometry(0.014, 0.024, 0.15, 8), mat.china, 0.13, 0.13, 0).rotation.z = -0.9;
        mesh(dish, new THREE.SphereGeometry(0.03, 8, 6), mat.dark, 0, 0.22, 0);
      } else if (kind === 3) for (const dx of [-0.09, 0.09]) mesh(dish, new THREE.CylinderGeometry(0.06, 0.035, 0.06, 12), mat.china, dx, 0.03, 0);
      else for (const [dx, dz] of [[0, 0], [0.09, 0.04], [-0.08, 0.05], [0.02, -0.08]]) mesh(dish, new THREE.SphereGeometry(0.055, 10, 8), mat.food, dx, 0.055, dz);
      const row = i % 2 ? 0.25 : -0.25;
      dish.position.set(TABLE.x - 2.8 + (i * 5.6) / (DISHES - 1), base + 0.035, TABLE.z + row);
      scene.add(dish);
      this.dishes.push(dish);
    }
    // qozon va o'choq
    this.kazan = new THREE.Group();
    mesh(this.kazan, new THREE.CylinderGeometry(0.5, 0.56, 0.42, 16, 1, true), mat.dark, 0, 0.21, 0);
    mesh(this.kazan, new THREE.SphereGeometry(0.55, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat.pot, 0, 0.66, 0);
    mesh(this.kazan, new THREE.TorusGeometry(0.55, 0.035, 8, 24), mat.pot, 0, 0.66, 0).rotation.x = Math.PI / 2;
    this.kazan.position.set(BUTCHER.x + 0.2, height(BUTCHER.x, BUTCHER.z), BUTCHER.z + 2.3);
    scene.add(this.kazan);
    // ikki ustun orasida bayroqchalar
    this.flags = [];
    this.posts = [];
    for (const z of [TABLE.z + 2, SQUARE.z - 3.4]) {
      for (const x of [SQUARE.x - 4.6, SQUARE.x + 3.8]) this.posts.push(mesh(scene, new THREE.CylinderGeometry(0.05, 0.07, 3, 8), mat.wood, x, height(x, z) + 1.5, z));
      for (let i = 0; i < 16; i++) {
        const t = (i + 0.5) / 16, x = SQUARE.x - 4.6 + 8.4 * t, y = height(x, z) + 2.92 - Math.sin(t * Math.PI) * 0.35;
        const flag = mesh(scene, new THREE.ConeGeometry(0.14, 0.34, 3), i % 2 ? mat.flag : mat.dark, x, y - 0.17, z);
        flag.rotation.x = Math.PI;
        flag.scale.z = 0.15;
        this.flags.push(flag);
      }
    }
    // tovuq so'yilgan joydagi qon
    this.blood = [];
    for (let i = 0; i < CHICKENS; i++) {
      const x = BUTCHER.x + (i % 2) * 0.7 - 0.3, z = BUTCHER.z + Math.floor(i / 2) * 0.6;
      this.blood.push(mesh(scene, new THREE.CircleGeometry(0.17 + (i % 3) * 0.04, 14).rotateX(-Math.PI / 2), mat.blood, x, height(x, z) + 0.02, z));
    }
    this.chickens = [];
    this.show(0, 0, 0);
  }

  /** Nechta idish, bayroqcha va so'yilgan tovuq ko'rinadi. */
  show(dishes, flags, killed) {
    const on = !!this.stage && this.stage !== "majlis";
    this.cloth.visible = this.kazan.visible = on;
    this.dishes.forEach((d, i) => { d.visible = i < dishes; });
    this.posts.forEach((p) => { p.visible = on; });
    this.flags.forEach((f, i) => { f.visible = i < flags; });
    this.blood.forEach((b, i) => { b.visible = i < killed; });
  }

  // ---------------------------------------------------------------- odamlar
  /** Bo'sh odamlardan n tasi (female: ayollar/erkaklar). */
  pick(female, n) {
    return this.social.villagers
      .filter((c) => c.mode === "tinch" && !!c.female === female && !c.child && !c.herder && !["vendor", "sit", "beg", ...(this.today ? [] : ["mow"])].includes(c.person.kind))
      .slice(0, n);
  }

  join(c, task) {
    const p = c.body.root.position;
    // uzoqdagilar maydon yaqinidan kirib keladi
    if (Math.hypot(p.x - task.x, p.z - task.z) > 24) {
      const x = SQUARE.x + (Math.random() - 0.5) * 3, z = SQUARE.z - 6 - Math.random() * 2;
      p.set(x, height(x, z), z);
    }
    Object.assign(c.person, { away: null, gone: false, errand: null });
    Object.assign(c, { mode: "bayram", path: null, task, asleep: false, clock: Math.random() * 3 });
    this.guests.push(c);
  }

  begin(stage) {
    this.end();
    this.stage = stage;
    if (stage === "tayyorgarlik") {
      this.made = this.hung = this.killed = 0;
      this.helped = false;
      this.pick(true, 5).forEach((c, i) => this.join(c, { type: "dastur", x: TABLE.x - 2.4 + i * 1.2, z: TABLE.z + (i % 2 ? 1 : -1), look: TABLE }));
      const men = this.pick(false, 5);
      men.slice(0, 2).forEach((c, i) => this.join(c, { type: "soy", x: BUTCHER.x + i * 0.9 - 0.5, z: BUTCHER.z - 0.8, look: { x: BUTCHER.x, z: BUTCHER.z + 2 } }));
      men.slice(2).forEach((c, i) => this.join(c, { type: "bezak", x: SQUARE.x - 4 + i * 3.6, z: SQUARE.z - 3, look: { x: SQUARE.x - 4 + i * 3.6, z: SQUARE.z - 5 } }));
      for (let i = this.chickens.length; i < CHICKENS; i++) {
        const model = this.hooks.chicken();
        this.social.scene.add(model);
        this.chickens.push(model);
      }
      this.chickens.forEach((m, i) => {
        const x = BUTCHER.x + (i % 2) * 0.7 - 0.3, z = BUTCHER.z + Math.floor(i / 2) * 0.6;
        m.position.set(x, height(x, z), z);
        m.rotation.set(0, i, 0, "YXZ");
      });
    } else if (stage === "bayram") {
      [...this.pick(true, 7), ...this.pick(false, 9)].forEach((c, i) => {
        const dancer = [0, 2, 4, 7, 9, 11].indexOf(i), clapper = [1, 8, 13].indexOf(i);
        if (dancer >= 0) {
          const angle = (dancer / 6) * Math.PI * 2;
          this.join(c, { type: "raqs", angle, x: DANCE.x + Math.sin(angle) * 2, z: DANCE.z + Math.cos(angle) * 2, look: DANCE });
        } else if (clapper >= 0) {
          const x = DANCE.x - 3.2 + clapper * 3.2, z = DANCE.z - (clapper === 1 ? 3.3 : 2.6);
          this.join(c, { type: "qarsak", x, z, look: DANCE });
        } else {
          const x = TABLE.x - 2.7 + Math.floor(i / 2) * 0.72;
          this.join(c, { type: "otir", x, z: TABLE.z + (i % 2 ? 0.95 : -0.95), look: { x, z: TABLE.z } });
        }
      });
    } else if (stage === "majlis") {
      this.agenda = 0;
      this.saidIn = 3;
      this.attended = false;
      [...this.pick(false, 12), ...this.pick(true, 3)].forEach((c, i) => {
        const x = SQUARE.x - 2.8 + (i % 5) * 1.4, z = SQUARE.z - 0.4 + Math.floor(i / 5) * 1.3;
        this.join(c, { type: "tingla", x, z, look: { x: SQUARE.x, z: SQUARE.z + 4 } });
      });
    }
  }

  end() {
    for (const c of this.guests) {
      if (c.mode !== "bayram") continue;
      c.mode = "tinch";
      c.path = null;
      this.work.assign(c, ["uyga"]);
      c.pause = 0;
    }
    this.guests = [];
    if (this.stage === "majlis" && !this.attended) {
      this.life.summon = this.life.day + 1;
      this.hooks.toast(`Majlisga bormadingiz. Rais chaqiryapti: ertaga kechgacha uyiga boring, bo‘lmasa ${FINE.toLocaleString("ru-RU")} so‘m jarima.`, 9);
      this.hooks.changed();
    }
    this.stage = null;
  }

  /** social.act chaqiradi. */
  act(c, dt, player) {
    c.clock += dt;
    const t = c.task, root = c.body.root, p = root.position;
    // davraga yetib kelgan raqqos kuyga mos aylanib o'ynaydi
    if (t.type === "raqs" && t.joined && this.social.partner !== c) {
      const beat = this.hooks.beat(), a = t.angle + beat * 0.06;
      const x = DANCE.x + Math.sin(a) * 2, z = DANCE.z + Math.cos(a) * 2, k = Math.min(1, dt * 3);
      p.x += (x - p.x) * k;
      p.z += (z - p.z) * k;
      p.y = height(p.x, p.z);
      root.rotation.y = Math.atan2(DANCE.x - p.x, DANCE.z - p.z) + spin(beat + t.angle);
      return c.body.work("raqs", ((beat + Math.round(t.angle * 2)) / 16) % 1); // butun zarbga surilgan: usul buzilmaydi
    }
    if (!this.work.moveTo(c, { x: t.x, z: t.z, inside: false }, dt, 2.2) && Math.hypot(t.x - p.x, t.z - p.z) > 0.4)
      return c.body.animate(dt, c.speed / (c.scale ?? 1));
    if (t.type === "raqs") t.joined = true;
    const chatting = this.social.partner === c;
    root.rotation.y = chatting ? Math.atan2(player.x - p.x, player.z - p.z) : Math.atan2(t.look.x - p.x, t.look.z - p.z);
    if (chatting) return c.body.animate(dt, 0);
    if (t.type === "dastur") {
      // cho'kkalab idish qo'yadi, keyin keyingi joyga o'tadi
      c.body.squat((c.clock % 2) / 2, 0.85);
      if (c.clock > 9) {
        c.clock = 0;
        this.made = Math.min(DISHES, this.made + 1);
        t.x = TABLE.x - 2.8 + Math.random() * 5.6;
        c.path = null;
      }
    } else if (t.type === "soy") {
      c.body.squat((c.clock % 1.4) / 1.4, 0.85); // cho'kkalab parranda tozalaydi
      if (c.clock > 14 && this.killed < this.chickens.length) {
        c.clock = 0;
        const bird = this.chickens[this.killed++];
        bird.rotation.x = 1.5;
        bird.position.y += 0.08;
      }
    } else if (t.type === "bezak") {
      c.body.work("urug", (c.clock % 1.6) / 1.6); // bayroqchalarni qo'lda osadi
      if (c.clock > 1.6) {
        c.clock = 0;
        this.hung = Math.min(this.flags.length, this.hung + 1);
      }
    } else if (t.type === "otir") c.body.sit(dt, true, undefined, this.stage === "bayram");
    else if (t.type === "qarsak") c.body.work("qarsak", (this.hooks.beat() / 16) % 1);
    else if (c.gesture > 0) c.body.work("jahl", (c.gesture % 0.7) / 0.7);
    else c.body.sit(dt, true);
  }

  /** E tugmasi: [yozuv, ish] yoki null. */
  nearby(at) {
    const near = (spot, reach) => Math.hypot(at.x - spot.x, at.z - spot.z) < reach;
    const life = this.life, head = this.head.body.root;
    if (life.summon && head.visible && near(head.position, 2.4)) return ["E — rais bilan gaplashish (sizni chaqirgan edi)", () => {
      life.summon = 0;
      this.hooks.changed();
      this.social.shout(this.head, "Kelding-mi. Majlis — mahallaning ishi, bundan keyin qolma. Qani, nima gaping bor?", "jahldor");
      this.hooks.talk(this.head);
    }];
    if (this.stage === "tayyorgarlik" && !this.helped && near(TABLE, 3)) return ["E — dasturxon yozishga yordam berish", () => this.hooks.perform("ol", 2, () => {
      this.helped = true;
      this.made = Math.min(DISHES, this.made + 5);
      this.hooks.honor(1);
      this.hooks.toast("Rais: Barakalla! Yigit degan hasharda bilinadi.", 5);
    })];
    if (this.festival && this.today.wedding && life.gift !== life.day && near(SQUARE, 2.2)) return ["E — kelin-kuyovga to‘yona berish (20 000 so‘m)", () => {
      if (life.money < 20000) return this.hooks.toast("To‘yonaga pul yetmaydi.");
      life.money -= 20000;
      life.gift = life.day;
      this.hooks.honor(1);
      this.hooks.toast("Baxtli bo‘lishsin! Mahallada obro‘yingiz oshdi.", 5);
    }];
    if (this.festival && life.feast !== life.day && near(TABLE, 3.6)) return [`E — dasturxonga o‘tirib ${this.today.food} yeyish`, () => this.hooks.perform("ich", 1.6, () => {
      life.feast = life.day;
      life.food = life.water = 100;
      life.energy = Math.min(100, life.energy + 30);
      this.hooks.toast(`${this.today?.name ?? "Bayram"} muborak! To‘yib ovqatlandingiz.`);
    })];
    if (this.festival && near(DANCE, 4.5)) return ["E — o‘yinga qo‘shilish", () => this.hooks.dance()];
    return null;
  }

  /** Musiqa balandligi: maydonga yaqinlashgan sari kuchayadi. */
  loudness(pos) {
    return this.festival ? Math.max(0, 1 - Math.hypot(pos.x - SQUARE.x, pos.z - SQUARE.z) / 60) : 0;
  }

  update(dt, player) {
    const hour = this.life.time * 24, phase = this.phase, life = this.life;
    if ((this.today || meetingOn(life.day)) && this.announced !== life.day && hour >= 7 && !this.head.raid) {
      this.announced = life.day;
      const text = this.today?.greet ?? "Bugun soat to‘rtda maydonda mahalla majlisi. Hamma kelsin!";
      this.hooks.toast(`Rais: ${text}`, 8);
      talk.say(text, { female: false, voice: this.head.voice, mood: "xursand", volume: 0.9 });
      this.hooks.announce?.(text); // jarchi ko'chalarda takrorlaydi
    }
    if (life.summon && life.day > life.summon) {
      life.summon = 0;
      life.money = Math.max(0, life.money - FINE);
      this.hooks.honor(-1);
      this.hooks.toast(`Rais chaqiruviga bormadingiz: ${FINE.toLocaleString("ru-RU")} so‘m jarima yozildi.`, 7);
      this.hooks.changed();
    }
    const away = Math.hypot(player.x - SQUARE.x, player.z - SQUARE.z);
    if (phase !== this.stage) {
      if (phase) this.begin(phase);
      else this.end();
    }
    if (this.stage === "tayyorgarlik") this.show(this.made, this.hung, this.killed);
    else if (this.stage === "bayram") this.show(DISHES, this.flags.length, CHICKENS);
    else this.show(0, 0, 0);
    for (const m of this.chickens) m.visible = this.stage === "tayyorgarlik";

    // rais: kunduzi uyi oldida, majlis va bayramda maydonda
    // reja: kechqurun rais yolg'iz chiqadi. Asir yoki yiqitilgan bo'lsa joyini o'zgartirmaymiz
    const head = this.head.body.root, lure = this.raid?.lure("rais"), out = !!phase || !!lure || (hour >= 8 && hour < 20);
    const goal = lure ?? (phase === "majlis" ? { x: SQUARE.x, z: SQUARE.z + 3.6 } : phase ? { x: SQUARE.x + 3.6, z: TABLE.z } : HOUSE);
    const free = !this.head.raid && this.head.mode === "tinch" && !this.court; // yig'inda yigin.js yuritadi
    if (free) head.visible = out && Math.hypot(player.x - goal.x, player.z - goal.z) < 90;
    if (free && head.visible) {
      head.position.set(goal.x, height(goal.x, goal.z), goal.z);
      const close = Math.hypot(player.x - goal.x, player.z - goal.z) < 8;
      head.rotation.y = close && phase !== "majlis" ? Math.atan2(player.x - goal.x, player.z - goal.z) : Math.PI;
      if (this.head.gesture > 0) this.head.body.work("jahl", (this.head.gesture % 0.7) / 0.7);
      else this.head.body.animate(dt, 0);
    }
    if (this.stage === "majlis") this.meeting(dt, player);

    const married = this.festival && !!this.today.wedding && away < 75;
    for (const one of this.couple) {
      one.root.visible = married;
      if (married) one.animate(dt, 0);
    }
    this.gossip(dt, player);
  }

  /** Majlis: rais kun tartibini aytadi; yaqinida tursangiz qatnashgan hisoblanasiz. */
  meeting(dt, player) {
    if (Math.hypot(player.x - SQUARE.x, player.z - SQUARE.z) > 8) return;
    if (!this.attended) {
      this.attended = true;
      this.life.summon = 0;
      this.hooks.honor(1);
      this.hooks.toast("Majlisga keldingiz. Rais sizni ko‘rib qoldi.", 4);
    }
    if ((this.saidIn -= dt) > 0 || this.agenda >= AGENDA.length) return;
    this.saidIn = 6;
    this.social.shout(this.head, AGENDA[this.agenda++], "xursand", this.agenda <= 2);
  }

  /** Yaqindagi ikki odam vaqti-vaqti bilan o'zaro gaplashadi (AI ulangan bo'lsa u yozadi). */
  gossip(dt, player) {
    // vahimada hech kim bamaylixotir gurunglashmaydi
    if (this.social.panic?.active || this.social.panic?.fighting) return;
    if (this.queue.length) {
      if ((this.queueIn -= dt) > 0) return;
      const { who, text } = this.queue.shift();
      this.hooks.toast(`${who.name}: ${text}`, 3.2);
      this.queueIn = 3.4;
      return;
    }
    if ((this.chatIn -= dt) > 0) return;
    this.chatIn = 240;
    const near = this.social.all().filter((c) => !c.child && !c.officer && !c.puppet && !c.asleep && c.mode === "tinch" && c.body.root.visible
      && Math.hypot(c.body.root.position.x - player.x, c.body.root.position.z - player.z) < 10);
    if (near.length < 2) { this.chatIn = 20; return; }
    this.write(near[0], near[1]);
  }

  /** AI chaqirilmaydi: limit faqat siz gapirganingizda sarflanadi. Mavzu qishloqdagi voqealardan, ikkinchisi birinchisiga javob beradi. */
  write(a, b) {
    this.queue = pairTalk(a, b, {
      gosht: price("gosht", this.life.day, true), holiday: this.today?.name,
      thief: this.life.ogri?.news && this.life.day - this.life.ogri.news.day <= 3 ? this.life.ogri.news : null,
      shot: [a, b].some((c) => this.social.rel[c.id]?.ev?.some((e) => e.tag === "otdi" && this.life.day - e.day <= 3)) || (this.life.hunt?.shotDay ?? -9) >= this.life.day - 1,
    });
  }
}
