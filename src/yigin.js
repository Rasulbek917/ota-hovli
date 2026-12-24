// O'g'ri ushlangach: soqchilar uni rais oldiga yetaklab boradi, o'tirg'izib so'roq qiladi, mollarni olib keladi,
// mahalla yig'iladi, har kim qog'ozga taklifini yozadi, rais o'qib hukm chiqaradi.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero } from "./actors.js";
import { height } from "./layout.js";
import { clay } from "./world.js";
import * as talk from "./talk.js";

const CHIEF = { x: -8, z: 37.6 };
const SEAT = { x: -8, z: 34.6 }; // o'g'ri o'tirg'iziladigan joy
const TABLE = { x: -6.1, z: 36.4 }; // keltirilgan mollar qo'yiladigan stol
const STARTS = [{ x: 14, z: 33 }, { x: -30, z: 33 }, { x: -8, z: 14 }, { x: 8, z: 26 }];
const REWARD = 40000;

export const CHOICES = {
  topshir: { name: "Idoraga topshirilsin", paper: "Qonun bor. Soqchilar olib ketsin.", pause: 6 },
  mehnat: { name: "Zararni qoplab, hasharda ishlasin", paper: "Olganini qaytarsin, bir hafta ariq qazisin.", pause: 5 },
  haydash: { name: "Qishloqdan haydalsin", paper: "Bunaqasi mahallaga kerak emas, ketsin.", pause: 10, gone: true },
  kechirish: { name: "Va’da olib, kechirilsin", paper: "Bir marta kechiraylik, va’da bersin.", pause: 2 },
  qatl: { name: "Eng og‘ir jazo (qatl)", paper: "Qayta-qayta qilsa, eng og‘ir jazo berilsin.", pause: 12, gone: true },
};
const SHOUTS = ["Ana o‘g‘ri! Ko‘zingga qara!", "Uyalmaysanmi, qo‘shningnikini olishga?!", "Kechasi uxlay olmay qoldik-ku!", "Molimni ham shu olgan bo‘lsa kerak!", "Sekin, odamlar, urmanglar!", "Rais aka gapirsin, jim turinglar!"];
const PLEA = ["Kechiringlar! Bolalarim och edi…", "Shaytonga hay berdim, boshqa qilmayman!", "Urmanglar, hammasini qaytaraman!"];
const QUESTIONS = [
  ["head", "Qani, o‘tir bu yerga. Nega kechasi begona hovliga kirding?"],
  ["thief", "Och qoldim, rais aka… Ish topolmadim."],
  ["head", "Olgan narsalaring qani? Soqchilar, olib kelib stolga qo‘yinglar!"],
  ["thief", "Hammasi shu yerda, rais aka. Boshqa olganim yo‘q."],
];
// takliflar AI'siz: og'ir jazo kam uchraydi
const PLAIN = ["mehnat", "topshir", "kechirish", "mehnat", "haydash", "topshir", "qatl"];

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const el = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });

export class Court {
  /** hooks: toast(matn, s), changed(), honor(n), fade(fn), teleport(x, y, z, yaw), announce(matn) */
  constructor({ scene, social, people, work, life, law, events, ui, night, hooks }) {
    Object.assign(this, { scene, social, people, work, life, law, events, ui, night, hooks });
    this.session = null;
    const body = new Hero(clone(social.models.qishloqi), 0x1f2a44, true);
    if (people.hats?.telpak) body.wear(people.hats.telpak);
    body.animate(0, 0);
    body.root.visible = false;
    scene.add(body.root);
    this.guard = social.character("soqchi2", { body, name: "Soqchi Akbar", female: false, indoors: false, puppet: true, role: "mahalla soqchisisan: o‘g‘rini tutib, rais huzuriga olib borasan" });
    this.table = new THREE.Group();
    const part = (geometry, x, y, z) => {
      const m = new THREE.Mesh(geometry, clay(0x6e4c2c));
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      this.table.add(m);
    };
    part(new THREE.BoxGeometry(1.3, 0.06, 0.7), 0, 0.72, 0);
    for (const x of [-0.58, 0.58]) for (const z of [-0.28, 0.28]) part(new THREE.BoxGeometry(0.07, 0.7, 0.07), x, 0.35, z);
    this.table.position.set(TABLE.x, height(TABLE.x, TABLE.z), TABLE.z);
    this.table.visible = false;
    scene.add(this.table);
    this.goods = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 9).scale(1, 1.1, 0.9), clay(0x9a7a4a));
    this.goods.castShadow = true;
    this.goods.visible = false;
    scene.add(this.goods);
    const escort = law.escort;
    law.escort = (officer, dt) => this.officerStep(officer, dt) || escort?.(officer, dt);
  }

  /** Posbon o'g'rini yotqizdi: endi rais oldiga olib boriladi. */
  arrest(thief) {
    if (this.session) return;
    const at = thief.body.root.position, hour = this.life.time * 24;
    const loot = this.night.raid?.loot?.name, back = this.night.giveBack();
    this.life.money += REWARD;
    this.hooks.honor(2);
    const where = { x: at.x, z: at.z };
    this.night.end();
    const late = hour >= 20 || hour < 6, far = gap(where, SEAT) > 45;
    const near = STARTS.find((p) => this.work.nav.free(p.x, p.z) && this.work.nav.path(p, SEAT)) ?? STARTS[0];
    const from = late || far ? near : where;
    const begin = () => this.begin(thief, from, { loot, back, late, moved: late || far });
    if (late || far) this.hooks.fade(begin);
    else begin();
  }

  begin(thief, from, { loot, back, late, moved }) {
    if (late) {
      // tunda ushlangan bo'lsa, ertalabgacha soqchilar qo'riqlaydi
      if (this.life.time * 24 > 12) this.life.day++;
      this.life.time = 7.5 / 24;
    }
    const social = this.social, put = (body, x, z) => {
      body.root.position.set(x, height(x, z), z);
      body.root.visible = true;
    };
    const look = turn(from, SEAT);
    put(thief.body, from.x, from.z);
    thief.body.root.rotation.y = look;
    put(this.law.officer.body, from.x + Math.cos(look) * 0.75, from.z - Math.sin(look) * 0.75);
    put(this.guard.body, from.x - Math.cos(look) * 0.75, from.z + Math.sin(look) * 0.75);
    this.law.officer.path = null;
    Object.assign(thief, { free: false, path: null, thief: false, mode: "tinch", indoors: false });
    Object.assign(this.guard, { path: null, indoors: false });
    for (const c of [thief, this.guard]) if (!social.extra.includes(c)) social.extra.push(c);
    const crowd = social.villagers.filter((c) => c.person && !c.person.child && !c.person.poor && !["vendor", "sit", "mow"].includes(c.person.kind) && c.mode === "tinch").slice(12, 22);
    crowd.forEach((c, i) => {
      // o'g'rining janubidagi yarim doira
      const a = Math.PI * (0.55 + (i / Math.max(1, crowd.length - 1)) * 0.9), r = i % 2 ? 4.3 : 3.2;
      const spot = { x: SEAT.x + Math.sin(a) * r, z: SEAT.z + Math.cos(a) * r };
      const far = { x: spot.x + (spot.x - SEAT.x) * 2.2, z: spot.z + (spot.z - SEAT.z) * 2.2 };
      const p = this.work.nav.free(far.x, far.z) ? far : spot;
      put(c.body, p.x, p.z);
      Object.assign(c.person, { busy: true, away: null, gone: false, errand: null });
      Object.assign(c, { puppet: true, path: null, asleep: false, indoors: false, spot });
    });
    this.events.court = true;
    this.table.visible = true;
    this.session = { thief, crowd, loot, name: thief.name, t: 0, stage: "yurish", line: 0, wait: 0, papers: null, vote: null, ai: null };
    if (moved) {
      const x = from.x - Math.sin(look) * 4, z = from.z - Math.cos(look) * 4;
      this.hooks.teleport(x, height(x, z), z, look);
    }
    this.hooks.toast("Soqchilar o‘g‘rini rais oldiga olib ketyapti. Orqasidan yuring!", 7);
    if (back) this.hooks.toast(`${back} Sizga ${som(REWARD)} suyunchi.`, 7);
    this.hooks.announce?.(`O‘g‘ri ushlandi! ${thief.name} rais huzuriga olib ketilyapti. Hamma maydonga!`);
    this.prepare();
    this.hooks.changed();
  }

  /** Bitta so'rov: olomonning gaplari va har kimning qog'ozga yozgani (limit tejaladi). */
  async prepare() {
    const session = this.session, names = session.crowd.map((c) => c.name);
    const kinds = Object.keys(CHOICES);
    const plain = () => ({ gaplar: SHOUTS, takliflar: names.map((kim, i) => ({ kim, tur: PLAIN[(i + this.life.day) % PLAIN.length] })) });
    try {
      if (!(await talk.refresh()).ai) throw new Error("yoq");
      const answer = await talk.reply(
        `O‘zbek qishlog‘ida tungi o‘g‘ri ${session.thief.name} ushlandi${session.loot ? ` (olgani: ${session.loot})` : ""} va mahalla yig‘ildi. Yig‘ilganlar: ${names.join(", ")}. Javob faqat JSON: {"gaplar": ["olomonning 6 ta qisqa hayajonli gapi"], "takliflar": [{"kim": "ism", "yozuv": "qog‘ozga yozgan bitta jumlasi", "tur": "${kinds.join("|")}"}]}. Har bir yig‘ilgan odam uchun bitta taklif. Lotin yozuvida, sodda qishloq tilida.`,
        [{ role: "user", content: "Yig‘inni yozib ber." }],
      );
      const data = JSON.parse(/\{[\s\S]*\}/.exec(answer)[0]);
      const takliflar = data.takliflar.filter((t) => names.includes(t.kim) && CHOICES[t.tur]).map((t) => ({ kim: t.kim, tur: t.tur, yozuv: String(t.yozuv ?? "").slice(0, 140) }));
      const gaplar = data.gaplar.map((g) => String(g).slice(0, 140)).filter(Boolean);
      session.ai = { gaplar: gaplar.length ? gaplar : SHOUTS, takliflar: takliflar.length >= 3 ? takliflar : plain().takliflar };
    } catch {
      session.ai = plain();
    }
  }

  officerStep(officer, dt) {
    const s = this.session;
    if (!s) return false;
    const p = officer.body.root.position, t = s.thief.body.root.position;
    officer.speed = 0;
    officer.body.root.visible = true;
    if (s.stage === "yurish") {
      this.beside(officer, s.thief, 0.75, dt);
      officer.body.animate(dt, officer.speed);
    } else {
      // o'tirg'izib, yonida bosib turadi
      const hold = { x: t.x + 0.75, z: t.z + 0.2 };
      if (gap(p, hold) > 0.25) {
        this.work.go(officer, hold.x, hold.z, dt, 1.8, 0.15);
        officer.body.animate(dt, officer.speed);
      } else {
        officer.body.root.rotation.y = turn(p, t);
        officer.body.squat(0.3, 0.55);
      }
    }
    return true;
  }

  /** Soqchi o'g'rining yonida yuradi. side: o'ng (+) yoki chap (-). */
  beside(c, thief, side, dt) {
    const t = thief.body.root, yaw = t.rotation.y;
    const goal = { x: t.position.x + Math.cos(yaw) * side, z: t.position.z - Math.sin(yaw) * side };
    const p = c.body.root.position, d = gap(p, goal);
    if (d > 6) p.set(goal.x, height(goal.x, goal.z), goal.z);
    else if (d > 0.15) this.work.go(c, goal.x, goal.z, dt, Math.min(2.6, 1.2 + d), 0.1);
    else c.body.root.rotation.y = yaw;
  }

  /** choice: null bo'lsa siz yozmagansiz. */
  vote(choice) {
    const s = this.session;
    if (!s || s.vote !== null || s.stage !== "yozish") return;
    s.vote = choice ?? "";
    this.ui.close();
    s.papers = [...s.ai.takliflar, ...(choice ? [{ kim: "Siz", tur: choice, yozuv: CHOICES[choice].paper }] : [])];
    Object.assign(s, { stage: "oqish", line: 0, wait: 3.5 });
    this.social.shout(this.events.head, "Qog‘ozlarni yig‘ib oldim. Endi o‘qiyman, jim turinglar!", "tinch", true, true);
  }

  ballot() {
    this.ui.show("Qog‘ozga yozing", () => [
      el("p", "note", `Qo‘shnilar qog‘ozga taklifini yozyapti. ${this.session.name}ga nima qilinsin?`),
      ...Object.entries(CHOICES).map(([id, c]) => this.ui.row(c.name, c.paper, "Yozish", true, () => this.vote(id))),
    ]);
    this.shown = this.ui.view;
  }

  /** Eng ko'p ovoz; teng bo'lsa rais mehnatni tanlaydi. */
  tally(papers) {
    const count = {};
    for (const p of papers) count[p.tur] = (count[p.tur] ?? 0) + 1;
    const best = Math.max(...Object.values(count));
    const top = Object.keys(count).filter((k) => count[k] === best);
    return { choice: top.includes("mehnat") ? "mehnat" : top[0], count };
  }

  verdict() {
    const s = this.session, { choice, count } = this.tally(s.papers);
    const sum = Object.entries(count).map(([k, n]) => `${CHOICES[k].name.toLowerCase()} — ${n}`).join(", ");
    const text = {
      topshir: `Mahalla so‘zi: ${s.name} idoraga topshirilsin! Soqchilar, olib boringlar.`,
      mehnat: `Hukmim shu: ${s.name} zararni to‘liq qoplaydi va bir hafta hasharda ariq qazadi!`,
      haydash: `Mahalla qarori: ${s.name} bu qishloqdan chiqib ketadi. Qaytib qorasini ko‘rsatmasin!`,
      kechirish: `Bu safar kechiramiz. ${s.name}, hammaning oldida va’da ber — takrorlansa, qamaladi!`,
      qatl: `Hukm: ${s.name}ga eng og‘ir jazo — qatl! Soqchilar, olib ketinglar.`,
    }[choice];
    this.social.shout(this.events.head, text, "jahldor", true, true);
    this.hooks.toast(`Ovozlar: ${sum}.`, 8);
    this.life.tungi.next = this.life.day + CHOICES[choice].pause;
    if (choice === "mehnat") this.life.money += 30000;
    if (s.vote === choice) this.hooks.honor(1);
    Object.assign(s, { choice, stage: "hukm", t: 0 });
    this.hooks.announce?.(`Rais hukmi: ${text}`);
    this.hooks.changed();
  }

  end() {
    const s = this.session;
    if (!s) return;
    for (const c of s.crowd) {
      Object.assign(c, { puppet: false, path: null, mode: "tinch" });
      c.person.busy = false;
    }
    for (const c of [s.thief, this.guard]) {
      const i = this.social.extra.indexOf(c);
      if (i >= 0) this.social.extra.splice(i, 1);
      c.body.root.visible = false;
    }
    this.events.court = false;
    this.table.visible = this.goods.visible = false;
    this.law.officer.path = null;
    this.session = null;
    if (this.shown && this.ui.view === this.shown) this.ui.close();
    // haydalgan yoki jazolangan o'g'ri qaytmaydi: keyin boshqasi paydo bo'ladi
    if (CHOICES[s.choice]?.gone) this.night.replace(s.thief);
    this.hooks.toast(s.choice === "qatl" ? `Hukm ijro etildi. ${s.name} endi qaytmaydi.` : "Yig‘in tugadi, odamlar tarqaldi.", 6);
    this.hooks.changed();
  }

  update(dt, player) {
    const s = this.session;
    if (!s) return;
    s.t += dt;
    const thief = s.thief.body, t = thief.root.position, head = this.events.head, guard = this.guard;
    head.body.root.visible = true;
    head.body.root.position.set(CHIEF.x, height(CHIEF.x, CHIEF.z), CHIEF.z);
    head.body.root.rotation.y = Math.PI;
    if (head.gesture > 0) { head.gesture -= dt; head.body.work("jahl", Math.max(0, head.gesture % 0.7) / 0.7); }
    else head.body.animate(dt, 0);

    for (const [i, c] of s.crowd.entries()) {
      const p = c.body.root.position;
      c.speed = 0;
      const there = gap(p, c.spot) < 0.35;
      if (!there) this.work.go(c, c.spot.x, c.spot.z, dt, 2.2, 0.3);
      else c.body.root.rotation.y = turn(p, t);
      if (there && c.gesture > 0) { c.gesture -= dt; c.body.work("jahl", Math.max(0, c.gesture % 0.7) / 0.7); }
      else if (there && s.stage === "yozish") c.body.work("uzat", 0.45 + Math.sin(s.t * 5 + i) * 0.12); // qog'ozga yozyapti
      else c.body.animate(dt, c.speed);
    }

    guard.speed = 0;
    guard.body.root.visible = true;
    this.goods.visible = !!s.loot;
    const carry = () => {
      guard.body.hand(this.goods.position);
      this.goods.position.y -= 0.12;
    };

    if (s.stage === "yurish") {
      this.beside(guard, s.thief, -0.75, dt);
      guard.body.animate(dt, guard.speed);
      // yo'lda tipirchilaydi: bir zum to'xtab, yana yetaklab ketiladi
      s.thief.speed = 0;
      if (s.t % 7 > 5.6) thief.work("tipir", s.t % 1);
      else {
        this.work.go(s.thief, SEAT.x, SEAT.z, dt, 1.35, 0.2);
        thief.animate(dt, s.thief.speed);
      }
      carry(); // mollarni soqchi ko'tarib keladi
      if (gap(t, SEAT) < 0.35 || s.t > 90) {
        t.set(SEAT.x, height(SEAT.x, SEAT.z), SEAT.z);
        Object.assign(s, { stage: "soroq", t: 0, wait: 2, line: 0 });
      }
      return;
    }
    // o'g'ri yerda o'tiradi, vaqti-vaqti bilan silkinadi
    thief.root.rotation.y = turn(t, head.body.root.position);
    if (s.stage !== "hukm" && s.t % 9 > 7.8) thief.work("tipir", s.t % 1);
    else thief.sit(dt, true);
    // soqchi mollarni stolga qo'yib, yonida turadi
    const post = { x: TABLE.x + 0.1, z: TABLE.z - 0.9 };
    if (!s.placed && gap(guard.body.root.position, post) > 0.3) {
      this.work.go(guard, post.x, post.z, dt, 1.8, 0.2);
      guard.body.animate(dt, guard.speed);
      carry();
    } else {
      s.placed = true;
      guard.body.root.rotation.y = turn(guard.body.root.position, t);
      guard.body.animate(dt, 0);
      this.goods.position.set(TABLE.x, height(TABLE.x, TABLE.z) + 0.99, TABLE.z);
    }

    // o'yinchi ketib qolsa ham yig'in davom etadi va hukm bilan tugaydi
    if ((s.wait -= dt) > 0) return;
    if (s.stage === "soroq") {
      if (s.line < QUESTIONS.length) {
        const [who, text] = QUESTIONS[s.line];
        this.social.shout(who === "head" ? head : s.thief, text, who === "head" ? "jahldor" : "xafa", s.line < 2, s.line < 2);
        s.line++;
        s.wait = 3.6;
      } else if (s.ai) Object.assign(s, { stage: "shovqin", line: 0, wait: 0.5 });
    } else if (s.stage === "shovqin") {
      // shovqin: navbat bilan baqirishadi, birinchi ikkitasi ovoz chiqarib
      if (s.line < s.ai.gaplar.length) {
        const c = s.crowd[(s.line * 3 + 1) % s.crowd.length];
        c.gesture = 1.6;
        this.social.shout(c, s.ai.gaplar[s.line], "gazabda", s.line < 2, s.line < 2);
        if (s.line === 3) this.social.shout(s.thief, pick(PLEA), "xafa", true, true);
        s.line++;
        s.wait = s.line < 4 ? 2.4 : 1.6;
      } else {
        Object.assign(s, { stage: "yozish", t: 0, wait: 2.5 });
        this.social.shout(head, "Shovqin bas! Har kim fikrini qog‘ozga yozib bersin.", "tinch", true, true);
      }
    } else if (s.stage === "yozish") {
      // siz yozmasangiz ham qo'shnilarniki bilan davom etadi
      if (s.t > 45 || gap(player, SEAT) > 40) return this.vote(null);
      if (!this.ui.view) this.ballot();
      s.wait = 6;
    } else if (s.stage === "oqish") {
      if (s.line < s.papers.length) {
        const paper = s.papers[s.line];
        const words = paper.yozuv || CHOICES[paper.tur].paper;
        this.social.shout(head, `${s.line + 1}-qog‘oz, ${paper.kim}: “${words}”`, "tinch", s.line < 2 || paper.kim === "Siz", true);
        s.line++;
        s.wait = 3;
      } else this.verdict();
    } else if (s.stage === "hukm" && s.t > 8) {
      s.wait = 99;
      if (s.choice === "qatl") this.hooks.fade(() => this.end());
      else this.end();
    }
  }
}
