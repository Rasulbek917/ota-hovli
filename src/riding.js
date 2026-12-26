// Ot minish: minish va tushish harakati, yurish turlari, burilish, tosiq oldida tormozlanish, sakrash.
import * as THREE from "three";
import { height } from "./layout.js";

export const SPEED = { walk: 1.7, trot: 4.0, canter: 6.8, gallop: 11.8 };
// ot gavdasi uzunchoq: oldinga qarab uchta doira (siljish, radius)
const BODY = [[0.86, 0.38], [0.15, 0.42], [-0.56, 0.4]];
const SEAT = 0.73; // egar balandligi (chavandozning tik turgandagi son suyagiga qoshiladi)
const SIDE = 0.82; // otning yonida turiladigan masofa
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const smooth = THREE.MathUtils.smoothstep;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Otning uch doirasi (olam koordinatasi). */
export function horseCircles(horse, out = []) {
  const { x, y, z } = horse.root.position, yaw = horse.root.rotation.y;
  for (const [off, r] of BODY) out.push({ x: x + Math.sin(yaw) * off, y, z: z + Math.cos(yaw) * off, r });
  return out;
}

export class Riding {
  /** game: { hero, stable, walker, rider, grid, physics, toast(matn) } */
  constructor(game) {
    Object.assign(this, game);
    this.horse = null; // minib turgan ot
    this.move = null; // minish yoki tushish jarayoni
    this.speed = 0;
    this.yawRate = 0;
    this.walkOnly = false;
    this.seatPos = new THREE.Vector3();
    this.seatQuat = new THREE.Quaternion();
    this.safeYaw = 0;
    this.rider.constrain = (feet) => this.constrain(feet);
    this.reset();
  }

  reset() {
    this.hold = this.spur = this.back = this.stuck = 0;
    this.halting = false;
    this.speed = this.yawRate = 0;
    this.brakeNote = false;
  }

  /** Minish yoki tushish davom etyapti. */
  get busy() { return !!this.move; }
  /** Hozir band (yaylov harakati toxtaydigan) ot. */
  get taken() { return this.horse ?? this.move?.horse ?? null; }

  // ---------------------------------------------------------------- toqnashuv
  /** Ot gavdasini devor va boshqa otlardan itaradi. feet ozgaradi; qolgan botish qaytadi. */
  push(feet, yaw, self) {
    const others = [];
    for (const h of this.stable.horses) {
      if (h === self) continue;
      const p = h.root.position;
      if (Math.abs(p.x - feet.x) < 4 && Math.abs(p.z - feet.z) < 4) horseCircles(h, others);
    }
    // mol va odamlar ham ot gavdasini toxtatadi; sakraganda past bolsa ustidan otadi
    for (const o of this.physics.circles(feet.x, feet.z, 4)) if (o.top > feet.y + 0.35) others.push(o);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const probe = new THREE.Vector3();
    let deepest = 0;
    for (let pass = 0; pass < 3; pass++) {
      deepest = 0;
      for (const [off, r] of BODY) {
        const cx = feet.x + fx * off, cz = feet.z + fz * off;
        probe.set(cx, feet.y, cz);
        this.grid.collide(probe, r);
        for (const o of others) {
          const dx = probe.x - o.x, dz = probe.z - o.z, d = Math.hypot(dx, dz), min = r + o.r;
          if (d < min && d > 1e-4) { probe.x += (dx / d) * (min - d); probe.z += (dz / d) * (min - d); }
        }
        const dx = probe.x - cx, dz = probe.z - cz;
        deepest = Math.max(deepest, Math.hypot(dx, dz));
        feet.x += dx;
        feet.z += dz;
      }
      if (deepest < 0.005) break;
    }
    return deepest;
  }

  constrain(feet) {
    if (this.horse) this.push(feet, this.horse.root.rotation.y, this.horse);
  }

  /** Oldinda tosiq: tezlik chegarasi (ot devorga borib urilmaydi). */
  lookAhead(pos, yaw, airborne) {
    if (airborne) return Infinity;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const reach = 1.3 + (this.speed * this.speed) / 11 + 1.2;
    const beasts = this.physics.circles(pos.x, pos.z, reach + 1);
    for (let d = 1.35; d <= reach; d += 0.3) {
      const x = pos.x + fx * d, z = pos.z + fz * d;
      // oldinda mol yoki odam: baland tosiq kabi sekinlaydi
      const top = beasts.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 0.3) ? 2 : this.grid.hit(x, z, 0.3, pos.y);
      if (top === null) continue;
      const free = d - 1.35;
      // baland devor: oldindan sekinlaydi
      if (top > 1.3) return Math.sqrt(2 * 5.5 * Math.max(0, free - 0.15)) + (free > 0.2 ? 0.6 : 0);
      // past tosiqdan sakrash mumkin: juda yaqin kelgandagina toxtaydi
      return free < 0.9 ? free * 2 : Infinity;
    }
    return Infinity;
  }

  // ---------------------------------------------------------------- boshqaruv
  /** Fizika qadamidan oldin: tugmalarga qarab tezlik va yonalish. */
  drive(dt, { forward, turn, sprint, boost }) {
    const horse = this.horse, rider = this.rider, root = horse.root;
    const air = !rider.grounded && rider.airTime > 0.08;
    let want = 0, rate = 2.6;
    if (this.halting) { forward = 0; turn = 0; rate = 6; }
    if (forward > 0) {
      this.hold += dt;
      this.back = 0;
      this.spur = sprint ? this.spur + dt : 0;
      // bosib tursa: qadam -> yorga; Shift: yengil chopish -> chopish
      if (sprint) want = this.spur > 1.3 || this.speed > SPEED.canter + 0.5 ? SPEED.gallop : SPEED.canter;
      else want = this.walkOnly || this.hold < 1.1 ? Math.max(SPEED.walk, this.speed > 2.5 && !this.walkOnly ? SPEED.trot : 0) : SPEED.trot;
      want *= boost * (horse.pace ?? 1);
      rate = want > this.speed ? (this.speed < SPEED.walk ? 2.2 : this.speed < SPEED.canter ? 2.8 : 3.0) : 3.2;
    } else {
      this.hold = this.spur = 0;
      if (forward < 0) {
        // jilovni tortish; toliq toxtagach orqaga yuradi
        if (this.speed > 0.15) { rate = 7.5; this.back = 0; }
        else if ((this.back += dt) > 0.3) { want = -1.1; rate = 3; }
      } else this.back = 0;
    }

    // qiyalik: tepalikka sekinroq
    const fx = Math.sin(root.rotation.y), fz = Math.cos(root.rotation.y);
    const pos = root.position;
    const grade = (height(pos.x + fx * 1.2, pos.z + fz * 1.2) - height(pos.x - fx * 1.2, pos.z - fz * 1.2)) / 2.4;
    if (want > 0) want *= 1 - clamp(grade * 1.1, 0, 0.62) - clamp(-grade - 0.25, 0, 0.4);
    horse.slope = rider.grounded ? clamp(-Math.atan(grade), -0.45, 0.45) : 0;

    if (want > 0) {
      const cap = this.lookAhead(pos, root.rotation.y, air);
      if (cap < want) {
        want = cap;
        rate = Math.max(rate, 7);
        if (cap < 0.3 && forward > 0 && !this.brakeNote) { this.brakeNote = true; this.toast("Ot to‘siq oldida to‘xtadi. Buriling yoki tezlik bilan sakrang."); }
      } else this.brakeNote = false;
    }

    if (!air) this.speed += clamp(want - this.speed, -rate * dt, rate * dt);
    // urilib qolsa tezlik haqiqiy harakatga tushadi
    if (Math.abs(this.speed) > 1.2 && rider.speed < Math.abs(this.speed) * 0.4) this.stuck += dt;
    else this.stuck = 0;
    if (this.stuck > 0.12) this.speed = Math.sign(this.speed) * Math.max(rider.speed, 0.5);

    // burilish: tez chopganda yoy kengayadi, keskin buralmaydi
    const v = Math.abs(this.speed);
    const max = v <= 1.7 ? 1.55 : v <= 4 ? lerp(1.55, 1.35, (v - 1.7) / 2.3) : v <= 6.8 ? lerp(1.35, 1.05, (v - 4) / 2.8) : lerp(1.05, 0.72, clamp((v - 6.8) / 5, 0, 1));
    const target = air ? 0 : -turn * max * (this.speed < -0.1 ? -1 : 1);
    this.yawRate += (target - this.yawRate) * Math.min(1, dt * 6);
    if (Math.abs(this.yawRate) > 1e-3) {
      const yaw = root.rotation.y + this.yawRate * dt;
      // burilganda orqa yoki old devorga kirib ketsa, yon beradi; joy bolmasa burilmaydi
      const test = rider.curr.clone();
      if (this.push(test, yaw, horse) < 0.06 && test.distanceTo(rider.curr) < 0.35) {
        root.rotation.y = yaw;
        if (test.distanceToSquared(rider.curr) > 1e-8) rider.teleportKeep(test);
      } else this.yawRate = 0;
    }
    horse.lean += (clamp(this.yawRate * this.speed * 0.022, -0.16, 0.16) - horse.lean) * Math.min(1, dt * 6);

    rider.vx = Math.sin(root.rotation.y) * this.speed;
    rider.vz = Math.cos(root.rotation.y) * this.speed;
    if (this.speed > 2.5) {
      const ax = Math.sin(root.rotation.y), az = Math.cos(root.rotation.y);
      this.physics.shove(pos.x + ax * 1.5, pos.y + 0.5, pos.z + az * 1.5, 0.6, ax, az, this.speed);
    }
  }

  jump() {
    if (!this.horse) return;
    if (this.speed < 3) return this.toast("Sakrash uchun ot tezroq yurishi kerak.");
    // sakrash masofasida baland devor bolsa ot bosh tortadi (ustidan oshib otolmaydi)
    const root = this.horse.root, fx = Math.sin(root.rotation.y), fz = Math.cos(root.rotation.y);
    for (let d = 1.35; d <= 2 + this.speed * 0.9; d += 0.3) {
      const top = this.grid.hit(root.position.x + fx * d, root.position.z + fz * d, 0.3, root.position.y);
      if (top !== null && top > 1.3) return this.toast("Ot bunday baland to‘siqdan sakramaydi.");
    }
    this.rider.jump(7.4);
  }

  toggleWalk() {
    this.walkOnly = !this.walkOnly;
    this.toast(this.walkOnly ? "Ot faqat qadamlab yuradi (C - bekor qilish)." : "Ot erkin yuradi.");
  }

  /** Fizika qadamidan keyin: ot va chavandozni joylaydi. */
  pose(dt) {
    const horse = this.horse, rider = this.rider;
    horse.root.position.copy(rider.pos);
    const air = !rider.grounded && rider.airTime > 0.1;
    if (air) horse.leap(dt, rider.vy);
    else horse.animate(dt, this.speed, this.yawRate);
    const lean = air ? clamp(rider.vy / 6, -1, 1) || 0.02 : 0;
    // egardan qilich urish: zarba o'rtasida dushmanga tegadi
    let slash;
    if (this.swing) {
      const was = this.swing.t;
      this.swing.t += dt / 0.65;
      if (was < 0.55 && this.swing.t >= 0.55) this.swing.hit(Math.abs(this.speed));
      if (this.swing.t >= 1) this.swing = null;
      else slash = this.swing.t;
    }
    this.hero.ride(Math.abs(this.speed), horse.phase, horse.gait, lean, slash);
    this.sit(1);
    if (this.halting && Math.abs(this.speed) < 0.25) { this.halting = false; this.dismount(); }
  }

  /** Chavandozni egarga qoyadi: ot bilan birga kotariladi, egiladi va buriladi. */
  sit(k) {
    const hero = this.hero, horse = this.horse ?? this.move.horse;
    horse.seat(this.seatPos, this.seatQuat, hero.hipHeight + SEAT);
    const q = this.seatQuat;
    const offset = new THREE.Vector3(0, hero.hipHeight, 0).applyQuaternion(q);
    if (k >= 1) {
      hero.root.position.copy(this.seatPos).sub(offset);
      hero.root.quaternion.copy(q);
    }
    return this.seatPos.clone().sub(offset);
  }

  // ---------------------------------------------------------------- minish va tushish
  sideSpot(horse, side, out = new THREE.Vector3()) {
    const { x, y, z } = horse.root.position, yaw = horse.root.rotation.y;
    return out.set(x + Math.cos(yaw) * side * SIDE + Math.sin(yaw) * 0.12, y, z - Math.sin(yaw) * side * SIDE + Math.cos(yaw) * 0.12);
  }

  /** Shu yonga tushib (yoki shu yondan minib) boladimi. */
  free(horse, side) {
    const spot = this.sideSpot(horse, side);
    spot.y = Math.max(height(spot.x, spot.z), horse.root.position.y - 0.4);
    const probe = spot.clone();
    this.grid.collide(probe, 0.28);
    if (probe.distanceTo(spot) > 0.04) return null;
    for (const other of this.stable.horses)
      if (other !== horse && horseCircles(other).some((c) => Math.hypot(spot.x - c.x, spot.z - c.z) < c.r + 0.25)) return null;
    if (this.physics.circles(spot.x, spot.z, 2).some((c) => Math.hypot(spot.x - c.x, spot.z - c.z) < c.r + 0.25)) return null;
    const chest = (p) => new THREE.Vector3(p.x, p.y + 1.0, p.z);
    if (!this.physics.clear(spot.x, spot.y, spot.z, 0.26, 0.5) || this.physics.blocked(chest(horse.root.position), chest(spot))) return null;
    return spot;
  }

  /** E bosildi: ot yoniga borib (chap tomondan) minadi. */
  mount(horse) {
    if (this.busy || this.horse) return;
    const p = this.walker.pos, yaw = horse.root.rotation.y;
    const dx = p.x - horse.root.position.x, dz = p.z - horse.root.position.z;
    const across = dx * Math.cos(yaw) - dz * Math.sin(yaw), along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    // turgan tomoni (old yoki orqada tursa - chap); u band bolsa narigisi
    const first = across < -0.35 ? -1 : 1;
    const side = this.free(horse, first) ? first : this.free(horse, -first) ? -first : 0;
    if (!side) return this.toast("Otning yonida joy yo‘q. Uni ochiqroq joyga olib chiqing.");
    const path = [];
    // ot narigi tomonda bolsa, boshi oldidan aylanib otadi
    if (across * side < -0.2) {
      const end = along >= 0 ? 1.95 : -1.7;
      for (const s of [-side, side]) {
        path.push(new THREE.Vector3(
          horse.root.position.x + Math.sin(yaw) * end + Math.cos(yaw) * s * 0.9, 0,
          horse.root.position.z + Math.cos(yaw) * end - Math.sin(yaw) * s * 0.9));
      }
    }
    path.push(this.sideSpot(horse, side));
    horse.range = 0;
    horse.target = null;
    this.move = { type: "walk", horse, side, path, t: 0 };
  }

  dismount() {
    if (this.busy || !this.horse) return;
    if (Math.abs(this.speed) > 0.25 || !this.rider.grounded) {
      this.halting = true;
      return;
    }
    const horse = this.horse;
    const spot = this.free(horse, 1), side = spot ? 1 : -1;
    const target = spot ?? this.free(horse, -1);
    if (!target) return this.toast("Bu yerda otdan tushib bo‘lmaydi: ikki yoni ham band.");
    this.park(horse);
    this.move = { type: "down", horse, side, t: 1, spot: target };
  }

  park(horse) {
    horse.home.set(horse.root.position.x, horse.root.position.z);
    horse.range = 0;
    horse.lean = 0;
    this.horse = null;
    this.speed = this.yawRate = 0;
    this.rider.setEnabled(false);
  }

  /** Jarayonsiz darhol tushirish (hushdan ketganda). */
  drop() {
    if (this.horse) this.park(this.horse);
    this.move = null;
    this.reset();
    this.rider.setEnabled(false);
    this.walker.setEnabled(true);
    this.hero.root.quaternion.identity();
  }

  /** Minish/tushish jarayonini yuritadi (fizikadan keyin chaqiriladi). */
  step(dt) {
    const m = this.move;
    if (!m) return;
    const { horse, side } = m, hero = this.hero, walker = this.walker;
    horse.slope *= 0.9;
    horse.animate(dt, 0);
    m.t += m.type === "down" ? -dt / 1.15 : dt;

    if (m.type === "walk") {
      const goal = m.path[0];
      const dx = goal.x - walker.pos.x, dz = goal.z - walker.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.14 || (m.path.length > 1 && d < 0.35)) m.path.shift();
      if (m.path.length && m.t < 4) {
        const speed = Math.min(2.2, 0.6 + d * 3);
        walker.vx = (dx / d) * speed;
        walker.vz = (dz / d) * speed;
        hero.root.rotation.y += wrap(Math.atan2(dx, dz) - hero.root.rotation.y) * Math.min(1, dt * 12);
        hero.root.position.copy(walker.pos);
        hero.animate(dt, speed);
        return;
      }
      walker.vx = walker.vz = 0;
      const spot = this.sideSpot(horse, side);
      if (Math.hypot(spot.x - walker.pos.x, spot.z - walker.pos.z) > 0.6) {
        this.move = null;
        return this.toast("Otga yetib borib bo‘lmadi.");
      }
      Object.assign(m, { type: "up", t: 0, from: walker.pos.clone(), turn: hero.root.rotation.y });
      walker.setEnabled(false);
      return;
    }

    if (m.type === "up") {
      const t = Math.min(1, m.t / 1.25);
      this.climb(t, side, m.from, m.turn);
      if (t < 1) return;
      this.move = null;
      this.horse = horse;
      this.reset();
      this.rider.setEnabled(true);
      const p = horse.root.position;
      this.rider.teleport(p.x, p.y, p.z);
      return;
    }

    // tushish: minishning teskarisi
    const t = Math.max(0, m.t);
    this.climb(t, side, m.spot, horse.root.rotation.y - side * 1.2);
    if (t > 0) return;
    this.move = null;
    walker.setEnabled(true);
    walker.teleport(m.spot.x, m.spot.y, m.spot.z);
    hero.root.quaternion.identity();
    hero.root.rotation.set(0, horse.root.rotation.y, 0);
    hero.root.position.copy(walker.pos);
  }

  /** t: 0 = ot yonida yerda, 1 = egarda. */
  climb(t, side, ground, groundYaw) {
    const hero = this.hero, horse = this.move.horse;
    const saddle = this.sit(0);
    const yaw = horse.root.rotation.y;
    // avval egarga yuzlanadi, oyogini uzangiga qoyadi, keyin oldinga buriladi
    const facing = yaw - side * 0.95;
    const turn = t < 0.3 ? groundYaw + wrap(facing - groundYaw) * smooth(t, 0, 0.25) : facing + wrap(yaw - facing) * smooth(t, 0.4, 0.9);
    const along = smooth(t, 0.3, 0.92), up = smooth(t, 0.26, 0.7);
    hero.root.position.set(
      lerp(ground.x, saddle.x, along),
      lerp(ground.y, saddle.y, up) + Math.sin(Math.PI * smooth(t, 0.3, 0.92)) * 0.24,
      lerp(ground.z, saddle.z, along),
    );
    hero.root.quaternion.identity();
    hero.root.rotation.set(0, turn, 0);
    hero.mounting(t, side);
  }
}
