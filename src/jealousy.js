// Rashkchi er: birovning ayoliga gap otsangiz eri yugurib kelib mahallani boshiga ko'taradi.
import { height } from "./layout.js";

const CALL = [
  "Haloyiq! Buni qaranglar-a! Xotinimga gap otyapti!",
  "Voy haloyiq! Ayolim bilan gaplashib turibdi bu!",
  "Hoy, odamlar! Mening xotinimda nima ishing bor?!",
];
const DEMAND = ["O‘zi nima gaping bor edi ayolimda? Gapir!", "Erkak bo‘lsang menga ayt, xotinimga emas!"];
const WARN = "Yana bir marta ko‘rsam, o‘zingdan ko‘r!";
const LEAVE = ["Qochyapsanmi? Ko‘zimga ko‘rinma!", "Shu gal qo‘ydim, boshqa takrorlama."];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export class Jealousy {
  constructor(social) {
    this.social = social;
    this.pending = null;
    // ko'chadagi ayollarning erlari: ko'chada yurgan erkaklardan biri
    const women = social.villagers.filter((c) => c.female && !c.child && c.person.kind !== "vendor");
    const men = social.villagers.filter((c) => !c.female && !c.child && c.person.kind === "walk");
    this.pairs = new Map(women.map((w, i) => [w, men[i % men.length]]));
  }

  husbandOf(c) {
    if (c.entry) return c.kin === "ona" ? c.entry.family.find((m) => m.kin === "ota") : null;
    return this.pairs.get(c) ?? null;
  }

  /** O'yinchi ayolga gap aytdi. Eri bir necha soniyada eshitib yetib keladi. */
  notice(wife) {
    const husband = this.husbandOf(wife), { social } = this;
    const day = social.work.life.day;
    if (!husband || wife.jealousDay === day || this.pending || social.relation(husband).f >= 40) return;
    if (["yiqildi", "urish", "olomon", "rashk", "bayram"].includes(husband.mode)) return;
    wife.jealousDay = day;
    this.pending = { husband, wife, t: 3 };
  }

  /** Eri uzoqda bo'lsa, yaqin atrofdagi ko'rinmas tomondan chiqib keladi. */
  arrive(husband) {
    const { social } = this, at = social.player, p = husband.body.root.position;
    const room = social.doors.roomAt(at);
    if (husband.indoors && husband.house && room?.house === husband.house) return;
    if (!husband.indoors && husband.body.root.visible && Math.hypot(p.x - at.x, p.z - at.z) < 26) return;
    let spot = room && social.work.doorway({ house: room.house })?.out;
    if (!spot) {
      const behind = social.hooks.yaw() + Math.PI;
      for (const [turn, far] of [[0, 20], [0.7, 20], [-0.7, 20], [1.6, 18], [-1.6, 18], [0, 10], [3.14, 16], [0, 5]]) {
        const x = at.x + Math.sin(behind + turn) * far, z = at.z + Math.cos(behind + turn) * far;
        if (social.work.nav.free(x, z)) { spot = { x, z }; break; }
      }
    }
    if (!spot) return;
    husband.indoors = false;
    husband.path = null;
    p.set(spot.x, height(spot.x, spot.z), spot.z);
    husband.body.root.visible = true;
  }

  start({ husband, wife }) {
    const { social } = this;
    if (["yiqildi", "urish", "olomon"].includes(husband.mode)) return;
    social.interrupt(husband);
    if (husband.person) {
      husband.person.busy = true;
      husband.person.gone = false;
      husband.back ??= { ...husband.body.root.position, yaw: husband.body.root.rotation.y };
    }
    this.arrive(husband);
    Object.assign(husband, { mode: "rashk", timer: 0, path: null, step: 0, met: 0, wife, asleep: false, chore: null, slot: null });
    const rel = social.relation(husband);
    rel.met = true;
    rel.a = Math.max(rel.a, 70);
    rel.f = Math.max(-100, rel.f - 6);
    social.remember(husband, "user", `[Voqea: yigit xotiningiz ${wife.name} bilan gaplashdi, siz rashk qildingiz]`);
    social.shout(husband, pick(CALL), "gazabda", true, true);
    social.hooks.toast(`${wife.name}ning eri ${husband.name} yugurib kelyapti! Uzr so‘rang (T) yoki keting.`);
    social.onQuarrel?.(wife);
  }

  update(dt) {
    if (!this.pending || (this.pending.t -= dt) > 0) return;
    const next = this.pending;
    this.pending = null;
    this.start(next);
  }

  /** social.act chaqiradi (mode === "rashk"). Yurish tezligini qaytaradi. */
  act(c, dt, player) {
    const { social } = this, p = c.body.root.position;
    const d = Math.hypot(player.x - p.x, player.z - p.z);
    let speed = 0;
    if (d > 1.9) {
      if (c.indoors) speed = social.walk(c, player.x, player.z, 2.4, 1.7, dt);
      else {
        c.speed = 0;
        social.work.go(c, player.x, player.z, dt, 3.8, 1.7);
        speed = c.speed;
      }
    } else c.body.root.rotation.y = Math.atan2(player.x - p.x, player.z - p.z);

    if (!c.met && d < 3.2) {
      c.met = c.timer || 0.01;
      social.crowd.start(player, c, `${c.name} "yigit xotinim bilan gaplashdi" deb baqirib mahallani yig‘di`, null, true);
    }
    const since = c.met ? c.timer - c.met : -1;
    if (since > 1.5 && c.step === 0) { c.step = 1; social.shout(c, pick(DEMAND), "gazabda", true, true); }
    if (since > 9 && c.step === 1) { c.step = 2; social.shout(c, WARN, "jahldor", true, true); }
    if (c.gesture === 0 && d <= 2.2) c.gesture = 1.4;
    if (since > 16 || (since > 2 && d > 16) || c.timer > 45 || social.hooks.down()) this.end(c, pick(LEAVE));
    return speed;
  }

  end(c, text) {
    this.social.shout(c, text, "jahldor", true, true);
    c.gesture = 0;
    c.path = null;
    this.social.calm(c, 40);
    this.social.crowd.end();
  }
}
