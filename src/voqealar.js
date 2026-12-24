// Hikoyaning ko'rinadigan qismi: daftar oynasi, qarz beruvchi, raqib, tungi o'g'ri va yomg'ir.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero } from "./actors.js";
import { apply, caught, CHOICES, choose, deadline, DEBT, dueDay, left, morning, newStory, owed, pay, rivalWorth, rob, TOTAL, worth } from "./hikoya.js";
import { ready, TRIP } from "./final.js";
import { WET_TIME } from "./life.js";
import { height } from "./layout.js";

const GATE = { x: 2.2, z: 4.6 };
const DOOR = { x: 0.5, z: 9.5 };
const STORE = { x: -11.4, z: -11 };
const RIVAL = { x: 6, z: 42 };
const DROPS = 700;

const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export class Story {
  /** hooks: toast(), changed(), remove(uid), report(sabab), free(): yangi oyna ochsa bo'ladimi */
  constructor({ scene, social, work, life, ui, hooks }) {
    Object.assign(this, { scene, social, work, life, ui, hooks });
    life.story = { ...newStory(life.day), ...(life.story ?? {}) };
    apply(life);
    this.boy = this.person("boy", "G‘ani boy", 0x4a4a4a, GATE, "otasi qarz bo‘lib ketgan boy odamsan: qarzni muddatida talab qilasan, qattiqqo‘l, lekin adolatli");
    this.rival = this.person("sardor", "Davlat", 0x777777, RIVAL, "shu yigitning raqibisan: o‘zing ham dehqonsan, maqtanchoq, kinoya bilan gapirasan");
    this.thief = this.person("ogrivoy", "Noma’lum odam", 0x262626, DOOR, "kechasi birovning hovlisiga o‘g‘irlikka tushgan odamsan: qo‘rqasan, bahona qilasan");
    this.thief.thief = true;
    social.onThief = (c) => this.struck(c);
    this.heist = null;
    this.chip = el("button", "debt-chip");
    this.chip.type = "button";
    this.chip.addEventListener("click", () => { this.chip.blur(); this.book(); });
    document.getElementById("top").after(this.chip);
    this.rain();
  }

  person(id, name, color, at, role) {
    const body = new Hero(clone(this.social.models.qishloqi), color, true);
    body.root.position.set(at.x, height(at.x, at.z), at.z);
    body.root.visible = false;
    body.animate(0, 0);
    this.scene.add(body.root);
    const c = this.social.character(id, { body, name, female: false, indoors: false, puppet: true, mode: "ozi", role });
    c.mode = "ozi";
    this.social.extra.push(c);
    return c;
  }

  rain() {
    const at = new Float32Array(DROPS * 6);
    for (let i = 0; i < DROPS; i++) {
      const x = Math.random() * 36 - 18, y = Math.random() * 12, z = Math.random() * 36 - 18;
      at.set([x, y, z, x + 0.05, y - 0.75, z], i * 6);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
    this.drops = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x8aa4c8, transparent: true, opacity: 0.55 }));
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    this.scene.add(this.drops);
  }

  // ---------------------------------------------------------------- oynalar
  intro() {
    this.ui.show("Otangizning qarzi", () => [
      el("p", "note", `${this.life.profile ? `${this.life.profile.ism}, ` : ""}otangiz olamdan o‘tdi. Sizga hovli, bitta ot, pishgan bug‘doy va G‘ani boydan olingan qarz qoldi.`),
      el("p", "note", `Qarz: ${som(TOTAL)}. To‘lov muddatlari: ${DEBT.map(([, n], i) => `${dueDay(this.life.story, i)}-kuni ${som(n)}`).join(", ")}. Kech qolsangiz, molingizni olib ketadi.`),
      el("p", "note", "Qarzdan qutuling, qo‘shni Davlatdan o‘zib keting va obro‘ qozoning. Daftar: tepadagi “Qarz” tugmasi yoki L."),
      this.ui.row("Boshladik", "Uy ham, yer ham endi sizning qo‘lingizda", "Boshlash", true, () => { this.life.story.intro = true; this.ui.close(); }),
    ]);
  }

  book() {
    this.ui.show("Daftar", () => {
      const life = this.life, s = life.story, out = [];
      if (s.news.length) {
        out.push(el("h3", "", "Bugungi xabarlar"));
        for (const line of s.news) out.push(el("p", "note", line));
      }
      const choice = CHOICES[s.choice];
      if (choice) {
        out.push(el("h3", "", choice.title), el("p", "note", choice.text));
        choice.options.forEach(([label, detail, can], i) => out.push(this.ui.row(label, detail, "Tanlash", can(life), () => {
          const result = choose(life, i);
          if (result) this.answered(result);
        })));
      }
      if (this.result) out.push(el("p", "note", this.result));
      out.push(el("h3", "", "Qarz"));
      if (s.free) out.push(el("p", "note", "Qarz uzildi. Otangizning yeri to‘liq sizniki!"));
      else {
        out.push(el("p", "note", `Qolgan qarz: ${som(left(s))}. Muddat: ${deadline(s)}-kun (bugun ${life.day}-kun).`));
        const due = owed(s);
        if (due) out.push(this.ui.row("Shu muddat to‘lovi", som(due), "To‘lash", life.money > 0, () => this.give(due)));
        else out.push(el("p", "note", "Bu muddat uchun to‘lab bo‘lgansiz."));
        out.push(this.ui.row("Hamma pulni berish", `Hamyonda ${som(life.money)}`, "Berish", life.money > 0, () => this.give(life.money)));
      }
      out.push(el("h3", "", "Shaharga yo‘l"));
      out.push(el("p", "note", s.ended ? "Shaharga borib keldingiz. Qishloqdagi hayot davom etadi." : ready(life) ? "Mashina katta yo‘lda kutyapti: darvozadan chiqib, ko‘prikdan o‘ting va E bosing." : `Qarzni to‘liq uzing va qo‘lda ${som(TRIP)} yig‘ing${s.free ? ` (hozir ${som(life.money)})` : ""}. Shunda yakun boshlanadi.`));
      out.push(el("h3", "", "Mahalladagi o‘rningiz"));
      out.push(this.ui.row("Obro‘", s.honor >= 4 ? "Hurmatli yigit: bozorda narx foydangizga" : s.honor <= -3 ? "Yomon nom chiqqan: kam haq to‘lashadi" : "Oddiy", null));
      out.push(this.ui.row("Siz", som(worth(life)), null));
      out.push(this.ui.row("Raqibingiz Davlat", som(rivalWorth(life.day)), null));
      if (s.bet) out.push(el("p", "note", `Garov: ${s.bet.day}-kungacha ${som(s.bet.need)} lik savdo. Hozircha ${som((life.stats.earned ?? 0) - s.bet.base)}.`));
      return out;
    });
  }

  answered(result) {
    const s = this.life.story;
    this.result = result;
    apply(this.life);
    if (s.lost) {
      this.hooks.remove(s.lost);
      s.lost = null;
    }
  }

  give(amount) {
    const free = this.life.story.free, n = pay(this.life, amount);
    if (!n) return;
    apply(this.life);
    this.social.shout(this.boy, this.life.story.free && !free ? "Barakalla! Otang ham sendan rozi bo‘lardi. Hisob-kitob tamom." : "Mayli, oldim. Qolganini unutma.", "xursand");
    this.result = this.life.story.free ? "Qarz to‘liq uzildi! Endi boylik o‘zingiz uchun." : `${som(n)} to‘landi.`;
    this.hooks.changed();
  }

  /** E tugmasi uchun: qarz beruvchi yonida. */
  prompt(at) {
    const p = this.boy.body.root.position;
    if (!this.boy.body.root.visible || Math.hypot(at.x - p.x, at.z - p.z) > 2.2) return null;
    return [`E — G‘ani boy bilan hisoblashish (${som(owed(this.life.story))})`, () => this.book()];
  }

  // ---------------------------------------------------------------- tungi o'g'ri
  struck(c) {
    const h = this.heist;
    if (c !== this.thief || !h || h.stage === "down") return;
    if (++h.hits >= 2) {
      Object.assign(h, { stage: "down", t: 0 });
      caught(this.life);
      this.hooks.toast("O‘g‘rini ushladingiz! Posbon 50 000 so‘m mukofot berdi, obro‘yingiz oshdi.", 7);
      this.hooks.changed();
    } else {
      h.stage = "flee";
      h.stun = 1.8; // gandiraklaydi: ikkinchi zarbaga ulgurasiz
      h.t = 0;
      c.path = null;
      this.social.shout(c, "Voy! Urmang, ketyapman!", "xafa");
    }
  }

  burgle(dt, player) {
    const c = this.thief, root = c.body.root, p = root.position, hour = this.life.time * 24;
    const s = this.life.story;
    if (!this.heist) {
      if (s.thief !== this.life.day || hour < 21.5 || Math.hypot(player.x, player.z) > 60) return;
      if (this.hooks.closed?.()) {
        this.hooks.toast("Kimdir darvozani turtib ko‘rdi: ilingan ekan, o‘g‘ri kirolmay ketdi.", 7);
        s.thief = 0;
        return this.hooks.changed();
      }
      this.heist = { stage: "in", t: 0, hits: 0 };
      p.set(DOOR.x, height(DOOR.x, DOOR.z), DOOR.z);
      root.visible = true;
      c.path = null;
      this.hooks.toast("Hovlida qadam tovushi… O‘g‘ri omborga ketyapti!", 5);
    }
    const h = this.heist;
    h.t += dt;
    c.speed = 0;
    const end = () => { root.visible = false; this.heist = null; };
    if (h.stage === "down") {
      c.body.lie(dt, Math.min(1, h.t * 2.5));
      if (h.t > 9) end();
      return;
    }
    if (h.stage === "in") {
      if (this.work.go(c, STORE.x, STORE.z, dt, 1.7, 0.5) || h.t > 30) Object.assign(h, { stage: "take", t: 0 });
      c.body.animate(dt, c.speed);
    } else if (h.stage === "take") {
      c.body.squat((h.t % 1.2) / 1.2, 1);
      if (h.t > 6) {
        this.hooks.toast(rob(this.life), 6);
        s.thief = 0;
        this.hooks.changed();
        Object.assign(h, { stage: "flee", t: 0 });
        c.path = null;
      }
    } else {
      // qochadi: ko'chaga chiqib ketsa, g'oyib bo'ladi
      if (h.stun > 0) {
        h.stun -= dt;
        h.t = 0;
        root.rotation.y = Math.atan2(player.x - p.x, player.z - p.z);
        return c.body.animate(dt, 0);
      }
      const out = this.work.go(c, DOOR.x, DOOR.z + 4, dt, 3, 0.6);
      c.body.animate(dt, c.speed);
      if (out || h.t > 14) {
        if (s.thief) { this.hooks.toast("O‘g‘ri hech narsa ololmay qochib ketdi.", 5); s.thief = 0; }
        end();
      }
    }
  }

  // ---------------------------------------------------------------- har kadr
  update(dt, player, farm) {
    const life = this.life, s = life.story, hour = life.time * 24;
    if (!s.day) s.day = life.day;
    else if (s.day !== life.day) {
      const { uid, report } = morning(life);
      this.result = "";
      if (uid) this.hooks.remove(uid);
      if (report) this.hooks.report(report);
      this.unread = s.news.length > 0 || !!s.choice;
      this.hooks.changed();
    }
    if (this.hooks.free() && !this.ui.open) {
      if (!s.intro) this.intro();
      else if (this.unread && hour >= 5) { this.unread = false; this.book(); }
    }

    const near = (at, reach) => Math.hypot(player.x - at.x, player.z - at.z) < reach;
    // G‘ani boy muddat kuni (va bir kun oldin) darvozada kutadi
    const waiting = !s.free && owed(s) > 0 && deadline(s) - life.day <= 1 && hour >= 7 && hour < 21;
    this.boy.body.root.position.z = this.hooks.closed?.() ? 8.6 : GATE.z; // darvoza ilingan bo'lsa ko'chada kutadi
    this.stand(this.boy, waiting && near(GATE, 60), player, dt);
    this.stand(this.rival, hour >= 8 && hour < 19 && near(RIVAL, 45), player, dt);
    this.burgle(dt, player);

    const raining = s.rain === life.day && hour < 10;
    this.drops.visible = raining;
    if (raining) {
      this.drops.position.set(player.x, player.y - ((performance.now() / 1000) * 11 % 6), player.z);
      for (const cell of farm.cells.values()) cell.wet = WET_TIME;
    }

    const days = deadline(s) - life.day, due = owed(s);
    const text = s.free ? "Qarzsiz" : due ? `Qarz ${Math.round(due / 1000)} ming · ${days > 0 ? `${days} kun` : "bugun"}` : "Daftar";
    if (this.chip.textContent !== text) this.chip.textContent = text;
    this.chip.classList.toggle("urgent", !s.free && due > 0 && days <= 1);
  }

  stand(c, on, player, dt) {
    const root = c.body.root;
    root.visible = on;
    if (!on) return;
    const p = root.position;
    if (Math.hypot(player.x - p.x, player.z - p.z) < 8) root.rotation.y = Math.atan2(player.x - p.x, player.z - p.z);
    if (c.gesture > 0) c.body.work("jahl", (c.gesture % 0.7) / 0.7);
    else c.body.animate(dt, 0);
  }
}
