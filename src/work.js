// Odamlarga buyurilgan ishlar: o'rish, sug'orish, ekish, yer chopish, yig'ish, ergashish.
import * as THREE from "three";
import { add, CELL, CROPS, Farm, isNight } from "./life.js";
import { height, HOME } from "./layout.js";
import { route } from "./places.js";
import { swing } from "./actors.js";

export const JOBS = {
  orish: "ekin o‘rish",
  otorish: "o‘t o‘rish",
  sugorish: "sug‘orish",
  ekish: "urug‘ ekish",
  chopish: "yer chopish",
  yigish: "pichan yig‘ish",
  ergash: "ergashish",
  kel: "yoningizga kelish",
  toxta: "to‘xtash",
  bekor: "har kungi ishni butunlay bekor qilish",
  uyga: "uyga qaytish",
  bor: "aytilgan joyga borish",
  yolko: "yo‘l ko‘rsatib olib borish",
  tur: "shu yerda kutib turish",
  ket: "nariroq ketish",
};

// ish turi: asbob, harakat, bir martalik vaqti (s), masofa
const HOW = {
  orish: { tool: "oroq", anim: "oroq", time: 2.2, stand: 0.62 },
  otorish: { tool: "oroq", anim: "oroq", time: 1.8, stand: 0.6 },
  sugorish: { tool: "leyka", anim: "leyka", time: 1.6, stand: 0.75 },
  ekish: { tool: "urug", anim: "urug", time: 1.3, stand: 0.65 },
  chopish: { tool: "ketmon", anim: "ketmon", time: 2.4, stand: 0.85 },
  yigish: { tool: "panshaxa", anim: "panshaxa", time: 1.5, stand: 0.9 },
};
const NEEDS_SICKLE = new Set(["orish", "otorish", "chopish"]);
const handAt = new THREE.Vector3();

export class Work {
  /** hooks: canTill(x, z), tool(id) - qo'ldagi asbob nusxasi, say(odam, gap, kayfiyat), note(matn) */
  constructor({ scene, nav, farm, farmView, world, life, doors, social, hooks }) {
    Object.assign(this, { scene, nav, farm, farmView, world, life, doors, social, hooks });
    this.busy = new Set(); // boshqa ishchi band qilgan joylar
    this.time = 0;
  }

  /** Ish ro'yxatini beradi. daily: har kuni ertalab takrorlaydi (o'rgatildi). */
  assign(c, list, daily = false, dest = null) {
    let jobs = list.filter((j) => j in JOBS && (dest || (j !== "bor" && j !== "yolko")));
    if (!jobs.length) return false;
    if (jobs.includes("toxta") || jobs.includes("bekor")) {
      this.stop(c);
      // "bugunga yetar" kunlik ishni o'chirmaydi: faqat "bekor" o'chiradi
      const rel = this.social.relation(c);
      if (jobs.includes("bekor") && rel.routine) { delete rel.routine; this.social.save(); }
      return true;
    }
    if (c.child) jobs = jobs.filter((j) => !NEEDS_SICKLE.has(j));
    if (!jobs.length) return false;
    if (daily) {
      const rel = this.social.relation(c);
      rel.routine = jobs.filter((j) => j in HOW);
      rel.day = this.life.day;
      this.social.save();
    }
    this.release(c);
    const quick = jobs.some((j) => ["bor", "yolko", "kel", "ergash", "tur", "ket"].includes(j));
    Object.assign(c, { lane: null, goal: null, legs: null, dest, entering: false, asleep: false, chore: null, pause: quick ? 1.4 : 3.5, stay: 0 });
    c.back ??= { ...c.body.root.position, yaw: c.body.root.rotation.y };
    c.jobs = jobs;
    c.task = null;
    c.count = 0;
    c.mode = "ish";
    return true;
  }

  release(c) {
    if (c.task?.key) this.busy.delete(c.task.key);
    c.task = null;
    c.path = null;
  }

  /** Ishni tugatadi va odatdagi joyiga qaytadi. */
  stop(c) {
    if (c.mode !== "ish") return;
    this.release(c);
    c.jobs = ["uyga"];
  }

  label(c) {
    return c.mode === "ish" ? JOBS[c.jobs?.[0]] ?? "" : "";
  }

  /** Navbatdagi ish joyi: {x, z, key, act()} yoki null. */
  find(c, job) {
    const p = c.body.root.position;
    const near = (list) => {
      let best = null, d = Infinity;
      for (const t of list) {
        if (this.busy.has(t.key)) continue;
        const k = Math.hypot(t.x - p.x, t.z - p.z);
        if (k < d) { d = k; best = t; }
      }
      return best;
    };
    const cells = (test) => this.farm.list().filter(test).map((cell) => {
      const [x, z] = Farm.centre(cell.i, cell.j);
      return { x, z, key: `${cell.i},${cell.j}` };
    });
    const { farm, life } = this;
    if (job === "orish") {
      const t = near(cells((cell) => cell.crop && cell.g >= 1));
      return t && { ...t, act: () => {
        const got = farm.harvest(t.x, t.z, life);
        if (got) this.hooks.note(`${c.name}: +${got.n} ${CROPS[got.crop].name}`);
      } };
    }
    if (job === "sugorish") {
      const t = near(cells((cell) => cell.crop && !cell.dead && cell.g < 1 && cell.wet < 60));
      return t && { ...t, act: () => farm.water(t.x, t.z) };
    }
    if (job === "ekish") {
      const usable = (id) => life.inv[`urug_${id}`] && !Farm.offSeason(id, life.day);
      const seed = [life.seed, ...Object.keys(CROPS)].find(usable);
      if (!seed) return null;
      const t = near(cells((cell) => !cell.crop));
      return t && { ...t, act: () => {
        const keep = life.seed;
        life.seed = [keep, ...Object.keys(CROPS)].find(usable) ?? keep;
        farm.sow(t.x, t.z, life);
        life.seed = keep;
      } };
    }
    if (job === "chopish") {
      if (c.count >= 12) return null;
      const list = [];
      for (const cell of this.farm.list())
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const [x, z] = Farm.centre(cell.i + di, cell.j + dj);
          if (!farm.at(x, z) && this.hooks.canTill(x, z)) list.push({ x, z, key: `${cell.i + di},${cell.j + dj}` });
        }
      const t = near(list);
      return t && { ...t, act: () => { farm.till(t.x, t.z); this.world.redrawGrass(p); } };
    }
    if (job === "yigish") {
      // uzoq daladagi uyumlarga bormaydi: o'ziga yoki sizning hovlingizga yaqinlari
      const close = (q) => Math.hypot(q.x - p.x, q.z - p.z) < 60 || Math.hypot(q.x - HOME.x, q.z - HOME.z) < 90;
      const t = near(this.farmView.piles.filter(close).map((pile) => ({ x: pile.x, z: pile.z, key: `p${pile.x},${pile.z}` })));
      return t && { ...t, act: () => {
        const got = this.farmView.gather(t.x, t.z, 1.2);
        if (got) { add(life, "pichan", got); this.hooks.note(`${c.name}: +${got} pichan`); }
      } };
    }
    if (job === "otorish") {
      if (c.count >= 14) return null;
      // o't o'rish: boshlagan joyidan qator bo'ylab siljiydi
      c.lane ??= { x: p.x, z: p.z, yaw: c.body.root.rotation.y };
      const along = 0.8 + Math.floor(c.count / 7) * 0.9, side = ((c.count % 7) - 3) * 0.8;
      const x = c.lane.x + Math.sin(c.lane.yaw) * along + Math.cos(c.lane.yaw) * side;
      const z = c.lane.z + Math.cos(c.lane.yaw) * along - Math.sin(c.lane.yaw) * side;
      if (!this.nav.free(x, z)) { c.count++; return this.find(c, job); }
      return { x, z, key: `o${c.id},${c.count}`, act: () => {
        const cut = this.world.mow(x, z, 0.65, this.time);
        if (cut) { this.farmView.addPile(x, z, 1); this.world.redrawGrass(p); }
      } };
    }
    return null;
  }

  /** Uy ichidagi odam eshik orqali chiqadi yoki kiradi (to'g'ri chiziq, balandlik asta o'zgaradi). */
  doorway(c) {
    // mehmon (olomon) o'zi yashamaydigan uyga ham kirib chiqadi
    const house = c.house ?? c.visit;
    if (!house) return null;
    if (house.way !== undefined) return house.way;
    const door = this.doors.list
      .filter((d) => Math.hypot(d.x - house.item.x, d.z - house.item.z) < house.reach)
      .find((d) => this.doors.roomAt({ x: d.x - d.nx * 0.7, y: d.y, z: d.z - d.nz * 0.7 })?.room === house.rooms[0]);
    if (!door) return (house.way = null);
    let far = 1.2;
    while (far < 6 && !this.nav.free(door.x + door.nx * far, door.z + door.nz * far)) far += 0.3;
    const out = { x: door.x + door.nx * far, z: door.z + door.nz * far };
    out.y = height(out.x, out.z);
    return (house.way = { door, in: { x: door.x - door.nx * 0.7, y: door.y, z: door.z - door.nz * 0.7 }, out });
  }

  /** Xona ichida to'g'ri yuradi. true: yetib keldi. */
  straight(c, spot, dt, speed) {
    const p = c.body.root.position, dx = spot.x - p.x, dz = spot.z - p.z, d = Math.hypot(dx, dz);
    c.path = null;
    if (d < 0.08) return true;
    const step = Math.min(speed * dt, d), root = c.body.root;
    p.x += (dx / d) * step;
    p.z += (dz / d) * step;
    p.y = spot.y;
    const want = Math.atan2(dx, dz);
    root.rotation.y += Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y)) * Math.min(1, dt * 8);
    c.speed = speed;
    return false;
  }

  /** Uy ichidagi yoki tashqaridagi joyga boradi (kerak bo'lsa eshikdan). spot: {x, y, z, inside}. */
  moveTo(c, spot, dt, speed) {
    const p = c.body.root.position;
    c.speed = 0;
    if (spot.house) c.visit = spot.house;
    if (!spot.inside) {
      if (!c.indoors && Math.hypot(spot.x - p.x, spot.z - p.z) < 0.15) return true;
      const there = this.go(c, spot.x, spot.z, dt, speed);
      if (there) c.path = null;
      return there;
    }
    if (c.indoors) return this.straight(c, spot, dt, speed);
    const way = this.doorway(c);
    if (!way) {
      p.set(spot.x, spot.y, spot.z);
      return (c.indoors = true);
    }
    if (c.entering) {
      if (this.go(c, spot.x, spot.z, dt, speed)) { c.entering = false; c.indoors = true; c.path = null; }
    } else if (this.go(c, way.out.x, way.out.z, dt, speed)) {
      if (!way.door.open) this.doors.toggle(way.door, p, true);
      c.entering = true;
      c.path = { x: spot.x, z: spot.z, points: [{ ...way.in }, { x: spot.x, y: spot.y, z: spot.z }] };
    }
    return false;
  }

  /** Nishonga yo'l bilan boradi. true: yetib keldi. */
  go(c, x, z, dt, speed, reach = 0.12) {
    const p = c.body.root.position;
    if (c.path?.wait > 0) {
      // yo'l yo'q yoki devorga taqaldi: tiqilib yugurmaydi, biroz turib qayta izlaydi
      c.path.wait -= dt;
      c.speed = 0;
      if (c.path.wait > 0 && Math.hypot(c.path.x - x, c.path.z - z) <= 3) return false;
      c.path = null;
    }
    const moved = !c.path || Math.hypot(c.path.x - x, c.path.z - z) > 1 || (!c.path.points.length && Math.hypot(x - p.x, z - p.z) > reach + 0.2);
    if (moved) {
      let points = null;
      if (c.indoors) {
        // avval uydan chiqadi
        const way = this.doorway(c);
        if (way) {
          if (!way.door.open) this.doors.toggle(way.door, p, true);
          const rest = this.nav.path(way.out, { x, z }, true) ?? [];
          points = [way.in, way.out, ...rest];
        }
      }
      points ??= this.nav.path(p, { x, z }, true) ?? [];
      const short = points.short || !points.length;
      c.path = { x, z, points, short };
    }
    const next = c.path.points[0];
    if (!next) {
      // yetib borib bo'lmaydi: eng yaqin joyda to'xtab turadi
      if (c.path.short && Math.hypot(x - p.x, z - p.z) > reach + 0.6) { c.path.wait = 2; c.speed = 0; return false; }
      return true;
    }
    const dx = next.x - p.x, dz = next.z - p.z, d = Math.hypot(dx, dz);
    const last = c.path.points.length === 1;
    const stop = last ? reach : 0.15;
    // bir joyda tiqilib qolsa yo'lni qaytadan topadi
    if (d < (c.path.best ?? Infinity) - 0.05) { c.path.best = d; c.path.stuck = 0; }
    else if ((c.path.stuck = (c.path.stuck ?? 0) + dt) > 3) { c.path = null; return false; }
    if (d <= stop) {
      c.path.best = undefined;
      c.path.points.shift();
      if (c.indoors && next.y !== undefined && this.doors.roomAt(p)?.house !== (c.house ?? c.visit)) c.indoors = false;
      return !c.path.points.length;
    }
    const step = Math.min(speed * dt, d), wasX = p.x, wasZ = p.z;
    p.x += (dx / d) * step;
    p.z += (dz / d) * step;
    // ko'chada devor va panjaradan o'tmaydi (eshik nuqtalari bundan mustasno)
    if (!c.indoors && next.y === undefined) {
      this.nav.grid.collide(p, 0.2, height(p.x, p.z));
      // devor qadamni yeb qo'ysa (tiqilib yoki sirg'alib yuryapti), yo'lni qayta izlaydi
      const went = ((p.x - wasX) * dx + (p.z - wasZ) * dz) / d;
      c.path.jam = went < step * 0.4 ? (c.path.jam ?? 0) + dt : 0;
      if (c.path.jam > 0.35) {
        if ((c.jams = (c.jams ?? 0) + 1) > 1) { c.jams = 0; c.path = { x, z, points: [], wait: 2 }; }
        else c.path = null;
        c.speed = 0;
        return false;
      }
    }
    p.y = next.y !== undefined ? p.y + (next.y - p.y) * Math.min(1, step / d) : height(p.x, p.z);
    const want = Math.atan2(dx, dz), root = c.body.root;
    root.rotation.y += Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y)) * Math.min(1, dt * 8);
    c.speed = speed;
    return false;
  }

  /** Bitta ishchining bir kadri. social.act chaqiradi (mode === "ish"). */
  step(c, dt, player) {
    const root = c.body.root, p = root.position;
    const job = c.jobs?.[0];
    c.speed = 0;
    if (!job) return this.finish(c);
    if (isNight(this.life.time) && job in HOW) {
      this.hooks.say(c, "Qorong‘i tushdi, qolganini ertaga qilaman.", "tinch");
      return this.stop(c);
    }

    if (c.pause > 0) {
      // avval javobini aytib bo'ladi, keyin yo'lga tushadi
      c.pause -= dt;
      const want = Math.atan2(player.x - p.x, player.z - p.z);
      root.rotation.y += Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y)) * Math.min(1, dt * 8);
      c.body.animate(dt, 0);
      return;
    }
    const together = c.indoors && this.doors.roomAt(player)?.house === c.house;

    if (job === "ergash") {
      const d = Math.hypot(player.x - p.x, player.z - p.z);
      if (d > 2) {
        if (together) this.straight(c, { x: player.x, y: p.y, z: player.z }, dt, 1.6);
        else this.go(c, player.x, player.z, dt, d > 6 ? 4.6 : 2.3, 1.8);
      } else c.path = null;
      if (d > 45 && this.social.relation(c).f >= 50) {
        // do'st orqada qolmaydi (otda ketsangiz ham): sal orqaroqda paydo bo'ladi
        const x = player.x + ((p.x - player.x) / d) * 3, z = player.z + ((p.z - player.z) / d) * 3;
        p.set(x, height(x, z), z);
        c.path = null;
      } else if (d > 60) { this.hooks.note(`${c.name} sizdan orqada qoldi.`); this.stop(c); }
    } else if (job === "kel" && c.stay > 0) {
      // yoningizda kutib turadi, keyin ishiga qaytadi
      c.stay -= dt;
      root.rotation.y = Math.atan2(player.x - p.x, player.z - p.z);
      if (c.stay <= 0) this.next(c);
    } else if (job === "kel") {
      c.goal ??= { x: player.x, z: player.z };
      const near = Math.hypot(c.goal.x - p.x, c.goal.z - p.z) < 1.3;
      if (near || (together ? this.straight(c, { ...c.goal, y: p.y }, dt, 1.6) : this.go(c, c.goal.x, c.goal.z, dt, 2.2, 1.3))) {
        c.goal = c.path = null;
        c.stay = 20;
        this.hooks.say(c, "Keldim, eshitaman.", "tinch");
      }
    } else if (job === "bor" || job === "yolko") {
      this.travel(c, job, dt, player);
    } else if (job === "tur") {
      c.stay ||= 90;
      c.stay -= dt;
      root.rotation.y = Math.atan2(player.x - p.x, player.z - p.z);
      if (c.stay <= 0) this.next(c);
    } else if (job === "ket") {
      if (!c.goal) {
        const away = Math.atan2(p.x - player.x, p.z - player.z);
        c.goal = [0, 0.8, -0.8, 1.6, -1.6]
          .map((turn) => ({ x: p.x + Math.sin(away + turn) * 12, z: p.z + Math.cos(away + turn) * 12 }))
          .find((g) => this.nav.free(g.x, g.z)) ?? { x: p.x, z: p.z };
      }
      c.stay += dt;
      if (this.go(c, c.goal.x, c.goal.z, dt, 2, 0.3) || c.stay > 12) this.next(c);
    } else if (job === "uyga") {
      if (c.house) {
        if (this.moveTo(c, { ...c.home, inside: true }, dt, 1.8)) return this.finish(c);
      } else if (this.go(c, c.back.x, c.back.z, dt, 1.8, c.person?.kind === "sit" ? 1.9 : 0.12)) return this.finish(c);
    } else {
      this.labour(c, job, dt);
    }
    if (c.mode === "ish" && !c.task?.working) c.body.animate(dt, c.speed);
    this.hold(c);
  }

  /** "Bozorga bor" (o'zi ketadi) yoki "yo'l ko'rsat" (sizni kutib, oldinda yuradi). */
  travel(c, job, dt, player) {
    const root = c.body.root, p = root.position, goal = c.dest;
    const gap = Math.hypot(player.x - p.x, player.z - p.z);
    const face = () => { root.rotation.y = Math.atan2(player.x - p.x, player.z - p.z); };
    if (!goal) return this.next(c);
    if (c.stay > 0) {
      c.stay -= dt;
      face();
      if (c.stay <= 0) this.next(c);
      return;
    }
    if (!c.legs) Object.assign(c, { legs: route(p, goal), waiting: false, nag: 3, check: 0, from: { x: p.x, z: p.z }, jam: 0 });
    if (job === "yolko") {
      if (gap > 70) { this.hooks.note(`${c.name} sizni kutib o‘tirmadi.`); return this.stop(c); }
      // orqada qolsangiz to'xtab chaqiradi
      if (gap > (c.waiting ? 4 : 9)) {
        c.waiting = true;
        c.path = null;
        face();
        if ((c.nag -= dt) <= 0) { c.nag = 9; this.hooks.say(c, "Yuring, orqamdan keling!", "tinch"); }
        return;
      }
      c.waiting = false;
    }
    const leg = c.legs[0], last = c.legs.length === 1;
    const reach = last ? 1.3 : 1.8;
    let done = this.go(c, leg.x, leg.z, dt, job === "bor" ? 2.6 : gap < 3 ? 2.7 : 2.15, reach) && Math.hypot(leg.x - p.x, leg.z - p.z) < reach + 1;
    done ||= Math.hypot(leg.x - p.x, leg.z - p.z) < reach;
    // bir joyda tiqilib qolsa yo'lni qayta hisoblaydi, bo'lmasa keyingi bo'lakka o'tadi
    if ((c.check += dt) > 4) {
      c.jam = Math.hypot(p.x - c.from.x, p.z - c.from.z) < 1 ? c.jam + 1 : 0;
      Object.assign(c, { check: 0, from: { x: p.x, z: p.z } });
      if (c.jam) c.path = null;
      if (c.jam > 2) { c.jam = 0; done = true; }
    }
    if (!done) return;
    c.legs.shift();
    c.path = null;
    if (c.legs.length) return;
    const there = Math.hypot(goal.x - p.x, goal.z - p.z) < 4;
    this.hooks.say(c, !there ? "U yerga o‘tolmadim, yo‘l to‘silgan ekan." : job === "yolko" ? `Mana, ${goal.name}. Yetib keldik.` : `Mana, ${goal.name}. Keldim.`, "tinch");
    c.stay = job === "yolko" ? 12 : 40;
  }

  labour(c, job, dt) {
    const how = HOW[job], root = c.body.root, p = root.position;
    if (!c.task) {
      const spot = this.find(c, job);
      if (!spot) return this.next(c);
      this.busy.add(spot.key);
      // ekin ustida emas, yonida turadi: ishchi qaysi tomondan kelgan bo'lsa o'sha yerda
      const dx = p.x - spot.x, dz = p.z - spot.z, d = Math.hypot(dx, dz) || 1;
      c.task = { ...spot, stand: { x: spot.x + (dx / d) * how.stand, z: spot.z + (dz / d) * how.stand }, t: 0, working: false, stuck: 0 };
    }
    const task = c.task;
    if (!task.working) {
      if (this.go(c, task.stand.x, task.stand.z, dt, 2.2, 0.15)) task.working = true;
      else if ((task.stuck += dt) > 150) { this.release(c); this.next(c); } // yetib bo'lmaydigan joy
      return;
    }
    root.rotation.y = Math.atan2(task.x - p.x, task.z - p.z);
    p.y = height(p.x, p.z);
    task.t += dt;
    const k = THREE.MathUtils.clamp(Math.min(task.t / 0.35, (how.time - task.t) / 0.3), 0, 1);
    const cycle = (task.t / 1.1) % 1;
    c.body.work(how.anim, how.anim === "oroq" ? cycle : Math.min(1, task.t / how.time), how.anim === "oroq" ? k : 1);
    if (task.t >= how.time) {
      task.act();
      this.busy.delete(task.key);
      c.count++;
      // keyingi poya yaqin bo'lsa cho'kkalagan holda davom etadi
      c.task = null;
      c.path = null;
    }
  }

  next(c) {
    const done = c.jobs.shift();
    Object.assign(c, { stay: 0, goal: null, legs: null });
    if (!c.count && done in HOW) this.hooks.say(c, `${JOBS[done][0].toUpperCase()}${JOBS[done].slice(1)} uchun hozircha ish topmadim.`, "tinch");
    c.count = 0;
    c.lane = null;
    this.release(c);
    if (!c.jobs.length) {
      if (c.count) this.hooks.say(c, "Bo‘ldi, ishni tugatdim.", "xursand");
      c.jobs = ["uyga"];
    }
  }

  finish(c) {
    this.release(c);
    c.jobs = null;
    c.mode = "tinch";
    c.slot = undefined;
    if (c.back && !c.house) {
      c.body.root.rotation.y = c.back.yaw;
      c.body.root.position.y = height(c.body.root.position.x, c.body.root.position.z) + (c.person?.seat ?? 0);
      if (c.person?.seat) c.body.root.position.set(c.back.x, c.back.y, c.back.z);
    }
    c.back = null;
    this.hold(c);
  }

  /** Qo'ldagi asbob: ish paytida ko'rinadi. */
  hold(c) {
    const task = c.mode === "ish" ? c.task : null;
    const id = task ? HOW[c.jobs[0]]?.tool : c.mode === "tinch" ? c.chore : null;
    if (c.tool && c.tool.id !== id) {
      this.scene.remove(c.tool.pivot);
      c.tool = null;
    }
    if (!id || !c.body.root.visible) {
      if (c.tool) c.tool.pivot.visible = false;
      return;
    }
    c.tool ??= { id, pivot: this.hooks.tool(id) };
    const { pivot } = c.tool;
    if (!pivot) return;
    if (!pivot.parent) this.scene.add(pivot);
    pivot.visible = true;
    c.body.hand(handAt);
    pivot.position.copy(handAt);
    // zarb faqat ishlayotganda: buyruq bo'yicha ish joyiga yetgan yoki o'z egatida chopayotgan
    const working = task ? task.working : !c.speed && c.spot?.pose === id;
    const digs = working && (id === "ketmon" || id === "belkurak" || id === "panshaxa");
    const reaps = working && id === "oroq";
    const t = !task ? (c.clock % 1.7) / 1.7 : reaps ? (task.t / 1.1) % 1 : Math.min(1, task.t / HOW[c.jobs[0]].time);
    const sweep = id === "supurgi" ? Math.sin(c.clock * 3.9) * 0.5 : reaps ? -Math.cos((task ? t : (c.clock % 1.2) / 1.2) * Math.PI * 2) * 0.9 : 0;
    const pitch = id === "otin" || id === "chelak" ? 0 : id === "supurgi" ? -0.65 : reaps ? -1.35 : digs ? swing(id, t) : -0.4;
    pivot.rotation.set(pitch, c.body.root.rotation.y + sweep, 0);
  }

  /** O'rgatilgan kunlik ishlar ertalab o'zi boshlanadi. */
  update(dt) {
    this.time += dt;
    const hour = this.life.time * 24;
    if (hour < 7 || hour > 17) return;
    for (const c of this.social.all()) {
      const rel = this.social.rel[c.id];
      if (!rel?.routine?.length || rel.day === this.life.day || c.mode !== "tinch" || c.asleep) continue;
      rel.day = this.life.day;
      this.assign(c, [...rel.routine]);
      this.social.save();
      this.hooks.note(`${c.name} har kungi ishiga kirishdi.`);
    }
  }
}
