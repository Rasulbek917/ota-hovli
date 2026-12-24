// Tog' bag'ridagi pichan o'rimi: erkaklar ertalab birga chiqadi, kechgacha chalg'i tortadi va birga qaytadi.
import { yearT } from "./fasl.js";
import * as THREE from "three";
import { height } from "./layout.js";
import { holidayOn } from "./events.js";
import { bump } from "./life.js";

const OUT = 5.8, ARRIVE = 7.8, LUNCH = 12, BACK = 13, STOP = 17.3, HOME = 19.4; // soatlar
const PAY = 120, CAP = 60000; // bir katak haqi va kunlik eng ko'pi
export const inMeadow = (p) => p.x > -178 && p.x < -16 && p.z > 178 && p.z < 318;

const clamp = THREE.MathUtils.clamp;
const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;

/** Yo'l bo'ylab s (0..1) ulushidagi nuqta. */
function along(path, s) {
  const lengths = path.slice(1).map((b, i) => Math.hypot(b.x - path[i].x, b.z - path[i].z));
  let left = clamp(s, 0, 1) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const a = path[i], b = path[i + 1], k = lengths[i] ? Math.min(1, left / lengths[i]) : 0;
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
    }
    left -= lengths[i];
  }
}

/** Pichan o'rimi bahor o'rtasidan kuz o'rtasigacha. */
const hayTime = (life) => { const t = yearT(life.day, life.time); return t >= 0.5 && t < 2.7; };

export class Mowers {
  /** hooks: tool() - chalg'i modeli, mow(x, z), toast(), changed() */
  constructor({ people, scene, life, hooks }) {
    Object.assign(this, { scene, life, hooks });
    this.list = people.list.filter((p) => p.kind === "mow");
    this.hand = new THREE.Vector3();
    this.told = 0;
    people.mowing = (p, dt, dist) => this.step(p, dt, dist);
  }

  get chief() { return this.list[0]; }

  /** Shu paytda o'roqchi qayerda va nima qilishi kerak. null: uyida. */
  plan(i) {
    const life = this.life, hour = life.time * 24;
    const start = OUT + i * 0.04;
    if (holidayOn(life.day) || !hayTime(life) || hour < start || hour >= HOME) return null;
    const lane = -92 + i * 7;
    const gate = { x: -66 + (i % 3) * 1.6, z: 148 - i * 1.2 }, pass = { x: -66 + (i % 3) * 1.6, z: 182 };
    if (hour < ARRIVE) return { ...along([gate, pass, { x: lane, z: 290 }], (hour - start) / (ARRIVE - OUT - 0.4)), pose: "yur" };
    if (hour >= STOP) {
      const s = (hour - STOP - i * 0.04) / (HOME - STOP - 0.4);
      return { ...along([{ x: lane, z: 312 }, pass, gate], s), pose: "yur" };
    }
    // yomg'irda o'rmay, o'tirib kutishadi
    if ((hour >= LUNCH && hour < BACK) || (life.havo?.rain ?? 0) > 0.25) {
      const a = (i / this.list.length) * Math.PI * 2;
      return { x: -60 + Math.sin(a) * 3, z: 288 + Math.cos(a) * 3, yaw: a + Math.PI, pose: "otir" };
    }
    return { x: lane, z: 290 + 22 * clamp((hour - ARRIVE) / (STOP - ARRIVE), 0, 1), yaw: 0, pose: "or" };
  }

  step(p, dt, dist) {
    const i = this.list.indexOf(p), body = p.body, root = body.root, pos = root.position;
    if (p.busy) { // suhbat, urish yoki bayram: harakatni social.js boshqaradi
      root.visible = dist < 75 && !p.gone;
      if (p.blade) p.blade.visible = false;
      return;
    }
    const goal = this.plan(i);
    p.gone = !goal;
    if (!goal) {
      root.visible = false;
      if (p.blade) p.blade.visible = false;
      return;
    }
    const gap = Math.hypot(goal.x - pos.x, goal.z - pos.z);
    let speed = 0;
    if (gap > 30 || dist > 80) {
      pos.set(goal.x, pos.y, goal.z); // ko'rinmaydigan joyda yurishsiz
    } else if (gap > 0.35) {
      speed = Math.min(gap / dt, 3.2);
      pos.x += ((goal.x - pos.x) / gap) * speed * dt;
      pos.z += ((goal.z - pos.z) / gap) * speed * dt;
    }
    const yaw = gap > 0.35 && speed ? Math.atan2(goal.x - pos.x, goal.z - pos.z) : goal.yaw;
    if (!p.talk) root.rotation.y += Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y)) * Math.min(1, dt * 6);
    pos.y = height(pos.x, pos.z);
    root.visible = dist < 90;
    const t = ((p.t + i * 0.37) % 1.8) / 1.8;
    const mowing = !speed && goal.pose === "or" && !p.talk;
    // chalg'i zarbi: o't orilib boradi
    if (mowing && t >= 0.5 && !p.swung) {
      p.swung = true;
      for (const side of [-0.9, 0, 0.9]) this.hooks.mow(pos.x + side, pos.z + 1.2);
    } else if (t < 0.5) p.swung = false;
    if (!root.visible) {
      if (p.blade) p.blade.visible = false;
      return;
    }
    if (speed) body.animate(dt, speed);
    else if (mowing) body.work("chalgi", t);
    else if (goal.pose === "otir" && !p.talk) body.sit(dt, true);
    else body.animate(dt, 0);
    if (!p.blade) {
      p.blade = this.hooks.tool();
      this.scene.add(p.blade);
    }
    p.blade.visible = goal.pose !== "otir";
    if (!p.blade.visible) return;
    body.hand(this.hand);
    p.blade.position.copy(this.hand);
    p.blade.rotation.set(mowing ? -0.55 : -0.15, root.rotation.y - (mowing ? Math.cos(t * Math.PI * 2) * 0.9 : 0), 0);
  }

  /** Siz brigadaga yozilganmisiz (bugun va hali haq olmagansiz). */
  get hired() {
    const job = this.life.job;
    return !!job && job.day === this.life.day && !job.paid;
  }

  /** Siz organ kataklar: brigada hisobiga yoziladi. */
  count(cells) {
    this.life.job.cells += cells;
  }

  owed() {
    return Math.min(CAP, (this.life.job?.cells ?? 0) * PAY);
  }

  pay(by = "Hamro aka") {
    const sum = this.owed(), life = this.life;
    life.job.paid = true;
    if (!sum) return;
    life.money += sum;
    bump(life, "earned", sum);
    this.hooks.toast(`${by}: barakalla! ${life.job.cells} katak o‘ribsiz — ${som(sum)} haqingiz.`, 6);
    this.hooks.changed();
  }

  /** E tugmasi: [yozuv, ish] yoki null. */
  nearby(at) {
    const chief = this.chief?.body.root, hour = this.life.time * 24;
    if (!chief?.visible || Math.hypot(at.x - chief.position.x, at.z - chief.position.z) > 3.2 || hour < ARRIVE || hour >= STOP) return null;
    if (this.life.job?.day !== this.life.day)
      return [`E — o‘rimga qo‘shilish (har katakka ${PAY} so‘m) · T — gaplashish`, () => {
        this.life.job = { day: this.life.day, cells: 0, paid: false };
        this.hooks.changed();
        this.hooks.toast("Hamro aka: chalg‘ini oling (7) va yonimizda o‘ring. Kechqurun haqingizni beraman.", 6);
      }];
    if (this.hired && this.owed()) return [`E — haqni olish (${som(this.owed())}) · T — gaplashish`, () => this.pay()];
    return null;
  }

  update(player) {
    const life = this.life, hour = life.time * 24;
    if (life.job && !life.job.paid && (life.job.day < life.day || (life.job.day === life.day && hour >= STOP))) this.pay("Hamro aka (haqni berib yubordi)");
    if (this.told !== life.day && !holidayOn(life.day) && hayTime(life) && hour >= OUT && hour < ARRIVE && Math.hypot(player.x, player.z - 100) < 160) {
      this.told = life.day;
      this.hooks.toast("O‘roqchilar tog‘ bag‘riga yo‘l oldi. Pul topmoqchi bo‘lsangiz, pichanzorga boring.", 6);
    }
  }
}
