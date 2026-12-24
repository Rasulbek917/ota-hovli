// Vahima: rais yo'qolgani bilinsa butun qishloq sayr-u ishini tashlaydi. Guruhlarga bo'linib uyma-uy qidiradi,
// yopiq darvoza va eshiklarni sindiradi, oxiri sizning hovlingizga keladi. Topib olishsa hamma birga hujum qiladi.
import * as THREE from "three";
import { height, inYard } from "./layout.js";
import { add, ITEMS } from "./life.js";
import { CELLAR } from "./reja.js";

const DOOR = { x: CELLAR.x, z: CELLAR.z + 2.4 };
const KNOCK = { x: 0, z: 8.6 };
const SEARCHERS = 16; // uyma-uy yuradiganlar (kuchsiz kompyuter uchun chegara)
const SQUADS = 4;
const HOUSES_PER_SQUAD = 2; // shundan keyin hamma sizning hovlingizga keladi
const RUN = 2.9;
const DOOR_HP = 100;
const MOB = 14; // bir vaqtda hujum qiladiganlar
const SIGHT = 70;

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const som = (n) => `${Math.round(n).toLocaleString("ru-RU")} so‘m`;

const CRIES = {
  erkak: ["Rais shu yerdami?!", "Eshikni ochinglar!", "Chiq bu yoqqa!", "Raisni ko‘rganlar bormi?!", "Hovlini bir-bir qaranglar!"],
  ayol: ["Voy dod, rais aka qayerda?!", "Eshikni oching, qo‘shni!", "Raisni topinglar, odamlar!", "Ko‘nglim bir narsani sezyapti…"],
  qurolchi: ["Bolg‘am qo‘limda! Eshikni och, bo‘lmasa sindiraman!", "Men temirchiman, bu eshik menga hech gap emas!", "Kim yashirgan bo‘lsa, o‘zim gaplashaman!"],
};
const BREAK = ["Yana bir urdik — ochiladi!", "Sindiringlar!", "Kuchliroq uringlar!"];
const EMPTY = ["Bu yerda yo‘q! Keyingi uyga!", "Hech kim ko‘rinmaydi, yuringlar!", "Burchak-burchagini qaradim — yo‘q!"];

export class Panic {
  /** hooks: toast(matn, s), changed(), sound(tur, joy, masofa), announce(matn), down(), sneaking(), inventory() */
  constructor({ scene, social, work, law, life, raid, doors, homes, physics, hero, hooks }) {
    Object.assign(this, { scene, social, work, law, life, raid, doors, homes, physics, hero, hooks });
    this.active = false; // qidiruv
    this.fight = null; // jang
    this.squads = [];
    this.idle = [];
    this.suspicion = 0;
    this.hp = null; // {nom, qiymat} — hozir urilayotgan to'siq
    this.hud();
  }

  get fighting() { return !!this.fight; }
  get members() { return [...this.squads.flatMap((s) => s.members.map((m) => m.c)), ...this.idle.map((m) => m.c)]; }

  role(c) { return c.person?.trade === "temirchi" ? "qurolchi" : c.female ? "ayol" : "erkak"; }

  /** Qidiruvga chiqa oladigan katta odamlar. */
  able() {
    return this.social.all().filter((c) => !c.child && !c.baby && !c.officer && !c.chief && !c.sirdosh && !c.thief && !c.raid && !c.herder
      && c.mode !== "yiqildi" && (c.person || c.house));
  }

  // ---------------------------------------------------------------- boshlash
  start() {
    if (this.active || this.fight) return;
    const goal = this.goal();
    if (!goal) return;
    this.active = true;
    this.t = 0;
    this.suspicion = 0;
    const all = this.able().sort((a, b) => gap(a.body.root.position, KNOCK) - gap(b.body.root.position, KNOCK));
    // qurolchi albatta qidiruvchilar ichida
    const smith = all.find((c) => c.person?.trade === "temirchi");
    const men = all.filter((c) => c !== smith).slice(0, SEARCHERS - (smith ? 1 : 0));
    if (smith) men.push(smith);
    const houses = this.targets();
    this.squads = Array.from({ length: SQUADS }, (_, i) => {
      const route = houses.filter((_, k) => k % SQUADS === i).slice(0, HOUSES_PER_SQUAD);
      return { route, i: 0, step: "darvoza", t: 0, hp: null, members: [] };
    });
    men.forEach((c, i) => {
      const squad = this.squads[i % SQUADS];
      squad.members.push(this.enlist(c, squad.members.length, i * 0.25));
    });
    this.squads = this.squads.filter((s) => s.members.length);
    for (const s of this.squads) this.bring(s);
    // qolganlar ham sayrni to'xtatadi: tik turib xavotirlanadi
    this.idle = all.filter((c) => !men.includes(c)).map((c, i) => this.enlist(c, i, 0, "vahima"));
    this.hooks.announce?.("Odamlar, odamlar! Rais yo‘qoldi! Hamma uy-uyni tekshirsin!");
    this.hooks.toast("VAHIMA! Rais yo‘qolgani bilindi: butun qishloq uyma-uy qidiryapti.", 9);
  }

  enlist(c, slot, delay, state = "qidiruv") {
    this.social.interrupt?.(c);
    const p = c.body.root.position;
    const saved = { gone: c.person?.gone, x: p.x, y: p.y, z: p.z, yaw: c.body.root.rotation.y };
    if (c.person) {
      c.person.busy = true;
      c.person.gone = false;
      if (c.person.seat) p.y = height(p.x, p.z); // o'tirgan joyidan turadi
    }
    Object.assign(c, { raid: state, mode: "tinch", path: null, asleep: false, punch: 0, chore: null });
    this.work.hold(c);
    return { c, slot, delay, saved, shout: 2 + Math.random() * 8 };
  }

  release(m) {
    const { c, saved } = m;
    if (c.raid !== "qidiruv" && c.raid !== "vahima") return;
    c.raid = null;
    c.path = null;
    const p = c.body.root.position;
    if (c.person) c.person.gone = saved.gone;
    if (c.house) c.slot = undefined;
    else if (gap(p, saved) > 0.6) Object.assign(c, { mode: "qaytish", timer: 0, back: { x: saved.x, y: saved.y, z: saved.z, yaw: saved.yaw } }); // joyiga qaytadi
    else {
      p.set(saved.x, saved.y, saved.z);
      c.body.root.rotation.y = saved.yaw;
      if (c.person) c.person.busy = false;
    }
  }

  stop() {
    for (const s of this.squads) for (const m of s.members) this.release(m);
    for (const m of this.idle) this.release(m);
    this.squads = [];
    this.idle = [];
    this.active = false;
    this.suspicion = 0;
    this.hp = null;
    for (const g of this.homes.mine) g.broken = false;
  }

  /** Tekshiriladigan uylar: hovlingizga yaqin, eshigi bor. */
  targets() {
    const out = [];
    const near = [...this.social.houses].sort((a, b) => gap(a.house.item, KNOCK) - gap(b.house.item, KNOCK));
    for (const { house, family } of near) {
      if (gap(house.item, KNOCK) > 110 || gap(house.item, KNOCK) < 14 || family?.[0]?.entry.id === "uyim") continue;
      const room = house.rooms[0];
      const door = this.doors.list.find((d) => d.family && this.doors.roomAt({ x: d.x - d.nx * 0.7, y: d.y, z: d.z - d.nz * 0.7 })?.house === house);
      if (!door || !room) continue;
      const at = this.outside(door);
      if (!this.reachable(door, at)) continue; // devor bilan o'ralgan hovliga yo'l qidirib vaqt ketmaydi
      out.push({ house, door, room, gate: this.homes.gateFor(house), at });
      if (out.length >= SQUADS * HOUSES_PER_SQUAD) break;
    }
    return out;
  }

  /** Ko'chadan shu eshikka yurib borsa bo'ladimi (natija eslab qolinadi). */
  reachable(door, at) {
    return (door.reachable ??= (() => {
      const path = this.work.nav.path(KNOCK, at, true);
      return !!path && !path.short;
    })());
  }

  /** Eshik tashqarisidagi bo'sh joy: olomon shu yerda to'planadi. */
  outside(door) {
    for (const d of [0.9, 1.3, 1.8, 2.4, 3])
      for (const side of [0, 0.8, -0.8]) {
        const x = door.x + door.nx * d + door.nz * side, z = door.z + door.nz * d - door.nx * side;
        if (this.work.nav.free(x, z)) return { x, z };
      }
    return { x: door.x + door.nx * 0.9, z: door.z + door.nz * 0.9 };
  }

  /** Uzoqdagi va ko'rinmayotgan guruh birinchi uyga yaqinroqdan kirib keladi. */
  bring(squad) {
    const to = squad.route[0]?.at ?? KNOCK, player = this.hero.root.position;
    for (const [i, m] of squad.members.entries()) {
      const p = m.c.body.root.position;
      if (gap(p, to) < 45 || gap(p, player) < 40) continue;
      for (let k = 0; k < 12; k++) {
        const a = i * 1.7 + k * 0.9, x = to.x + Math.sin(a) * 14, z = to.z + Math.cos(a) * 14;
        if (!this.work.nav.free(x, z) || gap({ x, z }, player) < 30) continue;
        p.set(x, height(x, z), z);
        m.c.indoors = false;
        break;
      }
    }
  }

  /** Asir yerto'lada bo'lmasa, odamlar to'g'ri uning (va sizning) oldingizga keladi. */
  goal() { return this.raid.goal(); }
  get stored() { return this.raid.held("rais")?.state === "yertola"; }

  // ---------------------------------------------------------------- yurish
  walk(m, spot, dt, reach = 0.7, speed = RUN) {
    const c = m.c, p = c.body.root.position;
    const key = `${Math.round(spot.x * 2)},${Math.round(spot.z * 2)}`;
    c.speed = 0;
    // yo'l yo'qligi bir marta aniqlansa, qayta-qayta izlanmaydi: borgan joyidan baqiradi
    if (m.blocked === key) {
      c.body.animate(dt, 0);
      return gap(p, spot) < 9;
    }
    const there = this.work.go(c, spot.x, spot.z, dt, speed, reach) || gap(p, spot) < reach + 0.2;
    if (c.path?.short && !c.path.points.length && gap(p, spot) > reach + 0.6) m.blocked = key;
    c.body.animate(dt, c.speed / (c.scale ?? 1));
    return there && gap(p, spot) < reach + 1.2;
  }

  /** To'siq oldida turib urish: har zarba mustahkamlikni kamaytiradi. */
  bang(m, face, squad, dt) {
    const c = m.c;
    c.body.root.rotation.y = turn(c.body.root.position, face);
    m.swing = (m.swing ?? Math.random()) + dt / 1.1;
    c.body.work("musht", m.swing % 1);
    if (m.swing < 1) return;
    m.swing -= 1;
    squad.hp -= this.role(c) === "qurolchi" ? 18 : 6;
    this.hooks.sound?.("darvoza", c.body.root.position, 45);
    if (Math.random() < 0.18) this.cry(c, pick(BREAK));
  }

  look(m, dt, around) {
    const c = m.c;
    c.body.root.rotation.y += Math.sin((this.t + m.slot * 2) * 1.3) * dt * 1.6;
    if (around) c.body.work("hayrat", 0.5);
    else c.body.animate(dt, 0);
  }

  cry(c, text) {
    if (gap(c.body.root.position, this.hero.root.position) > 45) return;
    this.social.shout(c, text ?? pick(CRIES[this.role(c)]), "gazabda", (this.voiced = (this.voiced ?? 0) + 1) % 3 === 1);
  }

  ring(at, slot, r = 1) {
    const a = slot * 2.1;
    const spot = { x: at.x + Math.sin(a) * r * (slot ? 1 : 0), z: at.z + Math.cos(a) * r * (slot ? 1 : 0) };
    return this.work.nav.free(spot.x, spot.z) ? spot : at;
  }

  next(squad) {
    Object.assign(squad, { i: squad.i + 1, step: "darvoza", t: 0, hp: null });
  }

  squadStep(squad, dt) {
    squad.t += dt;
    const home = squad.i >= squad.route.length;
    if (home) return this.homeStep(squad, dt);
    const stop = squad.route[squad.i], lead = squad.members[0];
    if (squad.step === "darvoza") {
      const g = stop.gate;
      if (!g?.shut) { squad.step = "eshik"; squad.t = 0; return; }
      const out = { x: g.x + Math.sin(g.rot) * 1.1, z: g.z + Math.cos(g.rot) * 1.1 };
      let there = 0;
      for (const m of squad.members) {
        if ((m.delay -= dt) > 0) continue;
        if (this.walk(m, this.ring(out, m.slot), dt, 0.9)) { there++; squad.hp ??= DOOR_HP; this.bang(m, g, squad, dt); }
      }
      if (there) this.hp = { name: "Qo‘shni darvozasi", value: squad.hp, at: g };
      if (squad.hp !== null && squad.hp <= 0) { g.open = true; squad.hp = null; squad.step = "eshik"; squad.t = 0; this.cry(lead.c, "Darvoza ochildi! Kiringlar!"); }
      else if (squad.t > 40) this.next(squad);
      return;
    }
    if (squad.step === "eshik") {
      const { door, at } = stop;
      let there = 0;
      for (const m of squad.members) {
        if ((m.delay -= dt) > 0) continue;
        if (!this.walk(m, this.ring(at, m.slot), dt, 0.8)) continue;
        there++;
        if (door.locked && !door.open) { squad.hp ??= DOOR_HP; this.bang(m, door, squad, dt); }
        else { m.c.body.root.rotation.y = turn(m.c.body.root.position, door); }
      }
      if (door.locked && there) this.hp = { name: "Eshik mustahkamligi", value: squad.hp ?? DOOR_HP, at: door };
      if (door.locked && squad.hp !== null && squad.hp <= 0) {
        // eshik sindi: tongacha qayta ilinmaydi
        Object.assign(door, { locked: false, picked: true });
        this.doors.toggle(door, lead.c.body.root.position, true);
        squad.hp = null;
        this.cry(lead.c, "Eshik sindi! Ichkariga!");
      }
      if (!door.locked && there >= Math.min(2, squad.members.length)) {
        if (!door.open) this.doors.toggle(door, lead.c.body.root.position, true);
        squad.step = "ichkari";
        squad.t = 0;
        this.cry(lead.c);
      } else if (squad.t > 60) this.next(squad);
      return;
    }
    // ichkarida: ikki kishi burchaklarni qaraydi, qolganlar eshik oldida kutadi
    const room = stop.room, spots = [
      this.social.spot(stop.house, room, room.x0 + 0.7, room.z0 + 0.9),
      this.social.spot(stop.house, room, room.x1 - 0.7, room.z1 - 0.9),
    ];
    for (const [k, m] of squad.members.entries()) {
      const c = m.c;
      if (k < 2) {
        const spot = spots[(k + Math.floor(squad.t / 4)) % 2];
        c.speed = 0;
        if (this.work.moveTo(c, { ...spot, inside: true, house: stop.house }, dt, 2)) this.look(m, dt, true);
        else c.body.animate(dt, c.speed / (c.scale ?? 1));
      } else this.look(m, dt, false);
    }
    if (squad.t > 11) {
      this.cry(lead.c, pick(EMPTY));
      this.next(squad);
    }
  }

  /** Oxirgi manzil: sizning darvozangiz, keyin yerto'la. */
  homeStep(squad, dt) {
    const closed = this.homes.closed();
    const gate = this.homes.mine.reduce((best, g) => (!best || gap(g, KNOCK) < gap(best, KNOCK) ? g : best), null);
    if (closed && gate) {
      this.gateHp ??= DOOR_HP;
      let there = 0;
      for (const m of squad.members) {
        if ((m.delay -= dt) > 0) continue;
        if (!this.walk(m, this.ring(KNOCK, m.slot, 1.4), dt, 1.2)) continue;
        there++;
        const shared = { hp: this.gateHp };
        this.bang(m, gate, shared, dt);
        this.gateHp = shared.hp;
      }
      if (there) this.hp = { name: "Darvozangiz mustahkamligi", value: this.gateHp, at: gate };
      if (there && !this.warnedGate) {
        this.warnedGate = true;
        this.hooks.toast("Olomon darvozangizni urayapti! Ushlab qololmaydi — asirni yeching yoki yashirining.", 8);
      }
      if (this.gateHp <= 0) {
        gate.broken = true;
        this.homes.latch(gate, false);
        this.hooks.toast("Darvoza sindi! Odamlar hovliga bostirib kirishdi.", 7);
        this.cry(squad.members[0].c, "Darvoza sindi! Kiringlar!");
      }
      return;
    }
    const lock = this.stored ? (this.raid.locked ? DOOR_HP : 30) : 0;
    const to = this.stored ? DOOR : this.goal();
    if (!to) return;
    let there = 0;
    for (const m of squad.members) {
      if ((m.delay -= dt) > 0) continue;
      if (!this.walk(m, this.ring(to, m.slot, 1.2), dt, 1.1)) continue;
      there++;
      if (!this.stored) return this.raid.found(m.c);
      this.lockHp ??= lock;
      const shared = { hp: this.lockHp };
      this.bang(m, CELLAR, shared, dt);
      this.lockHp = shared.hp;
      if (this.lockHp <= 0) return this.raid.found(m.c);
    }
    if (there) this.hp = { name: "Yerto‘la qulfi", value: (this.lockHp / lock) * 100, at: DOOR };
  }

  // ---------------------------------------------------------------- shubha
  /** Odam sizni ko'ryaptimi: old tomonida va devor to'smagan. Pusib yursangiz yaqindan ko'radi. */
  sees(c, range) {
    const p = c.body.root.position, at = this.hero.root.position, d = gap(p, at);
    if (d > range || !c.body.root.visible || Math.abs(p.y - at.y) > 2) return false;
    const yaw = c.body.root.rotation.y;
    if (((at.x - p.x) * Math.sin(yaw) + (at.z - p.z) * Math.cos(yaw)) / (d || 1) < 0.35) return false;
    return !this.physics.blocked({ x: p.x, y: p.y + 1.4, z: p.z }, { x: at.x, y: at.y + (this.hooks.sneaking() ? 0.7 : 1.3), z: at.z });
  }

  watch(dt) {
    const at = this.hero.root.position;
    const risky = this.raid.carrying || gap(at, CELLAR) < 7 || (inYard(at) && this.homes.mine.some((g) => g.broken));
    let seen = null;
    if (risky) {
      const range = this.hooks.sneaking() ? 4.5 : 10;
      // qidiruvchi ham, oddiy o‘tkinchi ham guvoh bo‘la oladi
      seen = this.members.find((c) => this.sees(c, range)) ?? null;
    }
    this.suspicion = Math.max(0, Math.min(100, this.suspicion + dt * (seen ? (this.raid.carrying ? 90 : 35) : -8)));
    // qo'lga tushdingiz: asirni ham topishadi, hamma sizga tashlanadi
    if (seen && this.suspicion >= 100) this.raid.found(seen);
  }

  // ---------------------------------------------------------------- jang
  attack(men, leader) {
    const at = this.hero.root.position, far = (c) => gap(c.body.root.position, at);
    const near = men.filter((c) => c && !c.child && c.mode !== "yiqildi" && far(c) < 30).sort((a, b) => far(a) - far(b));
    const smith = near.find((c) => this.role(c) === "qurolchi");
    const crew = near.filter((c) => c !== smith).slice(0, MOB - (smith ? 1 : 0));
    this.fight = { t: 0, men: smith ? [smith, ...crew] : crew };
    for (const c of this.fight.men) {
      const smith = this.role(c) === "qurolchi";
      c.power = smith ? 12 : c.female ? 3 : 6;
      c.tough = smith ? 7 : c.female ? 3 : 4;
      c.hits = 0;
      this.social.relation(c).a = 95;
      if (smith) this.arm(c);
      if (c.person) c.person.busy = true;
      this.social.fight(c);
    }
    this.hooks.toast("Butun qishloq sizga tashlandi! G — urish · F — yiqilganning pulini olish · C — pusish.", 9);
    if (leader) this.social.shout(leader, "Hamma birgalikda! Qochirmanglar!", "gazabda", true, true);
  }

  /** Qurolchining qo'liga bolg'a. */
  arm(c) {
    const bone = c.body.rig?.bones.handR?.node;
    if (!bone || c.hammer) return;
    const hammer = new THREE.Group();
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.18), new THREE.MeshStandardMaterial({ color: 0x55585c, metalness: 0.8, roughness: 0.35 }));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.8 }));
    head.position.y = -0.34;
    grip.position.y = -0.14;
    hammer.add(head, grip);
    hammer.position.y = -0.05;
    bone.add(hammer);
    c.hammer = hammer;
  }

  disarm(c) {
    c.hammer?.parent?.remove(c.hammer);
    delete c.hammer;
    delete c.power;
    delete c.tough;
  }

  /** social.knockout chaqiradi: jangda yiqilgan odam uchun alohida yig'in va shikoyat yo'q. */
  knocked(c) {
    if (!this.fight?.men.includes(c)) return false;
    this.social.interrupt(c);
    Object.assign(c, { mode: "yiqildi", timer: 0, hits: 0, punch: 0, gesture: 0, path: null });
    if (c.person) c.person.busy = true;
    this.hooks.toast(`${c.name} yiqildi. Yaqinlashib F bosing — pulini olasiz.`, 4);
    return true;
  }

  fightStep(dt) {
    const f = this.fight, at = this.hero.root.position;
    f.t += dt;
    const up = f.men.filter((c) => c.mode !== "yiqildi" && gap(c.body.root.position, at) < 30);
    if (f.t > 60 || !up.length || this.hooks.down() || this.law.jailed) return this.peace();
    up.sort((a, b) => gap(a.body.root.position, at) - gap(b.body.root.position, at));
    for (const [i, c] of up.entries()) {
      if (c.mode !== "urish") this.social.fight(c);
      c.timer = c.away = 0;
      // bir vaqtda faqat ikkitasi uradi, qolganlari o'rab turadi: o'zingizni himoya qilishga ulgurasiz
      if (i >= 2 && !c.punch) c.cool = Math.max(c.cool, 0.8);
    }
  }

  peace() {
    for (const c of this.fight.men) {
      this.disarm(c);
      if (c.mode === "urish") this.social.calm(c, 45);
    }
    this.fight = null;
    this.hooks.changed();
  }

  /** Hamroh yelkama-yelka jang qiladi (hamroh.js chaqiradi). */
  ally(ham, dt, player) {
    const c = ham.c, body = c.body, p = body.root.position;
    body.root.visible = true;
    if (gap(p, player) > 14) {
      ham.place(player.x - 1.4, player.z - 1.4);
      this.social.shout(c, "Yolg‘iz qoldirmayman, brat! Orqang menda.", "shivir");
    }
    const foe = this.fight.men
      .filter((o) => o.mode !== "yiqildi" && o.body.root.visible && gap(o.body.root.position, player) < 7)
      .sort((a, b) => gap(a.body.root.position, p) - gap(b.body.root.position, p))[0];
    c.speed = 0;
    ham.swing = Math.max(0, (ham.swing ?? 0) - dt);
    if (!foe) {
      const side = { x: player.x + Math.cos(this.hero.root.rotation.y) * 1.1, z: player.z - Math.sin(this.hero.root.rotation.y) * 1.1 };
      if (gap(p, side) > 0.8) this.work.go(c, side.x, side.z, dt, 3.5, 0.5);
      return body.animate(dt, c.speed);
    }
    const to = foe.body.root.position;
    if (gap(p, to) > 1.2) {
      this.work.go(c, to.x, to.z, dt, 4, 1);
      return body.animate(dt, c.speed);
    }
    body.root.rotation.y = turn(p, to);
    if (!ham.swing) {
      ham.swing = 1.2;
      foe.hits += 1;
      foe.reel = 0.35;
      const d = gap(p, to) || 1;
      foe.push = { x: (to.x - p.x) / d, z: (to.z - p.z) / d };
      this.hooks.sound?.("musht", to, 25);
      if (foe.hits >= (foe.tough ?? 4)) this.knocked(foe);
    }
    body.work("musht", 1 - ham.swing / 1.2);
  }

  // ---------------------------------------------------------------- cho'ntak
  /** F: yiqilgan odamning puli yoki orqasidan pusib borib cho'ntagini kesish. */
  lootTarget(at) {
    const yaw = this.hero.root.rotation.y;
    for (const c of this.social.all()) {
      if (c.child || c.chief || c.officer || c.sirdosh || !c.body.root.visible || c.raid === "asir" || c.raid === "sherik") continue;
      const p = c.body.root.position;
      if (Math.abs(p.y - at.y) > 1.4 || gap(at, p) > 1.7 || this.looted(c)) continue;
      if (c.mode === "yiqildi") return { c, down: true };
      // pusib, orqasidan yaqinlashilsa
      const facing = c.body.root.rotation.y;
      const behind = Math.cos(facing - yaw) > 0.5 && (at.x - p.x) * Math.sin(facing) + (at.z - p.z) * Math.cos(facing) < 0;
      if (behind && this.hooks.sneaking() && gap(at, p) < 1.4) return { c, down: false };
    }
    return null;
  }

  looted(c) { return (this.life.cho ??= {})[c.id] === this.life.day; }

  loot(target) {
    const { c, down } = target, smith = this.role(c) === "qurolchi", vendor = c.person?.kind === "vendor";
    (this.life.cho ??= {})[c.id] = this.life.day;
    if (!down && Math.random() > 0.7) {
      this.social.shout(c, "Cho‘ntagimga qo‘l solma, o‘g‘ri!", "gazabda", true, true);
      return this.law.report("cho‘ntak kesayotganda ushlandingiz", 20000, c);
    }
    const [low, high] = smith ? [150000, 400000] : vendor ? [30000, 150000] : [5000, 45000];
    const sum = Math.round((low + Math.random() * (high - low)) / 1000) * 1000;
    this.life.money += sum;
    this.law.take({ money: sum });
    let extra = "";
    if (smith && down) {
      const item = pick(["qulf", "arqon", "oq"]);
      add(this.life, item, 1);
      extra = ` va ${(ITEMS[item]?.name ?? item).toLowerCase()}`;
    }
    this.hooks.toast(`${c.name} cho‘ntagidan ${som(sum)}${extra} oldingiz.`, 5);
    this.hooks.changed();
  }

  // ---------------------------------------------------------------- har kadr
  update(dt) {
    this.hp = null;
    if (this.fight) this.fightStep(dt);
    if (this.active) {
      this.t += dt;
      if (!this.raid.held("rais")) this.stop();
      else {
        for (const squad of this.squads) {
          if (!this.active) break;
          squad.members = squad.members.filter((m) => m.c.raid === "qidiruv");
          if (!squad.members.length) continue;
          this.squadStep(squad, dt);
          for (const m of squad.members) {
            m.c.body.root.visible = gap(m.c.body.root.position, this.hero.root.position) < 80;
            if ((m.shout -= dt) <= 0) { m.shout = 9 + Math.random() * 14; this.cry(m.c); }
          }
        }
        if (this.active) {
          this.idle = this.idle.filter((m) => m.c.raid === "vahima");
          for (const m of this.idle) {
            const root = m.c.body.root;
            root.visible = gap(root.position, this.hero.root.position) < SIGHT;
            if (!root.visible) continue;
            this.look(m, dt, (this.t + m.slot) % 7 < 2);
            if ((m.shout -= dt) <= 0) { m.shout = 14 + Math.random() * 20; this.cry(m.c); }
          }
          this.watch(dt);
          // hamma urib yiqitilgan bo'lsa bir ozdan keyin yangilari chiqadi
          if (!this.squads.some((s) => s.members.length)) this.stop();
        }
      }
    } else {
      this.gateHp = this.lockHp = undefined;
      this.warnedGate = false;
    }
    this.draw();
  }

  // ---------------------------------------------------------------- ekran
  hud() {
    const el = document.createElement("div");
    el.id = "vahima";
    el.hidden = true;
    el.innerHTML = "<strong></strong><span></span><label class=hp><em></em><progress max=100></progress></label><label class=shubha><em>Shubha</em><progress max=100></progress></label>";
    (document.getElementById("hud") ?? document.body).append(el);
    this.el = { root: el, title: el.querySelector("strong"), text: el.querySelector("span"), hp: el.querySelector(".hp"), sus: el.querySelector(".shubha") };
  }

  draw() {
    const on = this.active || !!this.fight, e = this.el;
    if (e.root.hidden === on) e.root.hidden = !on;
    if (!on) return;
    const title = this.fight ? "JANG!" : "VAHIMA";
    const text = this.fight ? `${this.fight.men.filter((c) => c.mode !== "yiqildi").length} kishi oyoqda` : "Rais yo‘qoldi — qishloq qidiryapti";
    if (e.title.textContent !== title) e.title.textContent = title;
    if (e.text.textContent !== text) e.text.textContent = text;
    const near = this.hp && gap(this.hp.at, this.hero.root.position) < 45;
    e.hp.hidden = !near;
    if (near) {
      e.hp.firstChild.textContent = `${this.hp.name}: ${Math.max(0, Math.ceil(this.hp.value))}%`;
      e.hp.lastChild.value = Math.max(0, this.hp.value);
    }
    e.sus.hidden = this.suspicion < 1;
    e.sus.lastChild.value = this.suspicion;
  }
}
