// Niqobli sirli hamroh - Sherzod: qurol savdosi qiladi, ryukzak ko'taradi, ortingizdan yuradi, yordam beradi.
// U bilan hech kim gaplashmaydi: siz odamlar oldida gaplashsangiz, hamma og'zi ochilib qoladi.
import * as THREE from "three";
import { height, inYard } from "./layout.js";
import { add, ITEMS, price } from "./life.js";
import { GUN, SHELLS } from "./ov.js";
import { clay } from "./world.js";
import { Errands } from "./topshiriq.js";

export const HOUSE = { x: -40, z: -120 };
const DOOR = { x: HOUSE.x, z: HOUSE.z + 2.5 };
const GAPE = ["Voy… anavi niqobli bilan gaplashyaptimi?!", "Yo tavba! U bilan hech kim gaplashmaydi-ku!", "Ko‘rdingmi? Sirli odam bilan yuribdi!", "Og‘zim ochilib qoldi… Kim o‘zi u?"];
const RUMOR = ["Sizni niqobli odam bilan ko‘rishibdi. Ehtiyot bo‘ling, uka.", "Hoy, anavi niqobli kim? Mahalla gapirib yotibdi.", "U bilan yurmang, uning uyiga hech kim kirmagan."];
const HELLO = ["Sss… ketdik, birodar. Men ortingdaman.", "Ryukzak tayyor. Qayoqqa desang, o‘sha yoqqa.", "Gapni qisqa qil, brat. Yuraver."];

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const LEND = ["arqon", "niqob", "qulf", "oq", "non", "miltiq"]; // do'stga tekinga yoki qarzga beradigani
const LIMIT = 500000; // eng katta qarz
const som = (n) => `${Math.round(n).toLocaleString("ru-RU")} so‘m`;
/** Bir dona narsaning qarzdagi narxi. */
const worth = (id, life) => (id === "miltiq" ? GUN : id === "oq" ? SHELLS / 5 : price(id, life.day, true));
const turn = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

/** Narsani suyakka biriktiradi: dunyo koordinatasida joylab, tinch holatdagi suyakka bog'laydi. */
function fix(hero, object, bone, x, y, z) {
  for (const b of Object.values(hero.rig.bones)) { b.node.quaternion.copy(b.rest); b.node.position.copy(b.restPos); }
  hero.root.updateWorldMatrix(true, true);
  object.position.set(x, y, z);
  hero.root.localToWorld(object.position);
  hero.root.getWorldQuaternion(object.quaternion);
  object.updateMatrixWorld(true);
  hero.rig.bones[bone].node.attach(object);
}

const mesh = (geometry, color) => {
  const m = new THREE.Mesh(geometry, clay(color));
  m.castShadow = m.receiveShadow = true;
  return m;
};

export class Hamroh {
  /** hooks: toast(matn, s), changed(), yaw(), horse() */
  constructor({ scene, social, work, life, law, hunt, night, physics, world, raid, bazaar, hooks }) {
    Object.assign(this, { social, work, life, law, hunt, hooks });
    this.thieves = night;
    life.hamroh ??= { follow: false, seen: 0 };
    this.data = life.hamroh;
    this.c = hunt.dealer;
    this.c.name = "Sherzod";
    this.c.role = "isming Sherzod. Yuzingda niqob, orqangda ryukzak. Sirli odamsan: qishloqda sen bilan faqat shu o‘yinchi gaplashadi. Unga sodiq hamrohsan, yashirincha qurol va teri savdosi qilasan, ortingda iz qoldirmaysan";
    this.dress(this.c.body);
    this.house(scene, physics, world);
    this.out = 0; // eshik taqillatilganda tashqarida turadigan vaqt
    this.help = this.gape = 0;
    this.stunned = [];
    hunt.extra = () => this.rows();
    this.c.sirdosh = true; // sizni hech qachon sotmaydi: guvoh ham bo'lmaydi
    this.errands = new Errands({ ham: this, social, work, life, law, raid, bazaar, physics, hooks });
    this.c.command = (text) => this.errands.command(text);
    social.rumor = () => (this.data.seen > 0 && Math.random() < 0.25 ? pick(RUMOR) : null);
    if (this.data.follow) this.pending = true;
  }

  /** Niqob va ryukzak. */
  dress(hero) {
    hero.root.updateWorldMatrix(true, true);
    const head = hero.root.worldToLocal(hero.rig.bones.head.node.getWorldPosition(new THREE.Vector3()));
    const chest = hero.root.worldToLocal(hero.rig.bones.chest.node.getWorldPosition(new THREE.Vector3()));
    // niqob: ko'z ostidan iyakkacha yuzni o'raydi (model boshi: eni ~0.17, old qismi z ~0.1)
    const mask = mesh(new THREE.CylinderGeometry(0.113, 0.084, 0.098, 24, 3, true, -1.75, 3.5).scale(0.84, 1, 0.99), 0x17181c);
    mask.material.side = THREE.DoubleSide;
    fix(hero, mask, "head", 0, head.y + 0.015, head.z);
    // bosh o'ragi
    const hood = mesh(new THREE.SphereGeometry(0.128, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), 0x1d2024);
    fix(hero, hood, "head", 0, head.y + 0.12, head.z - 0.005);
    const pack = new THREE.Group();
    const bag = mesh(new THREE.SphereGeometry(0.18, 16, 12).scale(1, 1.3, 0.68), 0x4d3b24);
    const flap = mesh(new THREE.BoxGeometry(0.27, 0.11, 0.2), 0x38291a);
    flap.position.y = 0.17;
    const roll = mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.38, 12).rotateZ(Math.PI / 2), 0x565b3a);
    roll.position.y = 0.27;
    pack.add(bag, flap, roll);
    for (const side of [-0.11, 0.11]) {
      const strap = mesh(new THREE.TorusGeometry(0.17, 0.016, 6, 20, Math.PI * 1.15).rotateY(Math.PI / 2).rotateX(-0.25), 0x2a2017);
      strap.position.set(side, 0.05, 0.13);
      pack.add(strap);
    }
    fix(hero, pack, "chest", 0, chest.y + 0.02, chest.z - 0.24);
  }

  /** Sirli uy: derazasi xira yonadigan, eshigi doim yopiq loy kulba. */
  house(scene, physics, world) {
    const y = height(HOUSE.x, HOUSE.z), group = new THREE.Group();
    group.position.set(HOUSE.x, y, HOUSE.z);
    const add = (geometry, color, x, up, z) => {
      const m = mesh(geometry, color);
      m.position.set(x, up, z);
      group.add(m);
      return m;
    };
    add(new THREE.BoxGeometry(4.4, 2.7, 3.6), 0x7d6650, 0, 1.35, 0);
    add(new THREE.BoxGeometry(4.9, 0.22, 4.1), 0x4a3b2c, 0, 2.8, 0);
    for (let x = -1.9; x <= 1.9; x += 0.63) add(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8).rotateX(Math.PI / 2), 0x3b2a1b, x, 2.6, 1.95);
    add(new THREE.BoxGeometry(1.15, 2.1, 0.08), 0x2c2016, -0.5, 1.05, 1.82);
    add(new THREE.BoxGeometry(0.06, 0.06, 0.06), 0xb08a3a, -0.1, 1.05, 1.88);
    this.glow = new THREE.MeshStandardMaterial({ color: 0x120d08, emissive: 0xff8a2a, emissiveIntensity: 0.25 });
    const window = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.06), this.glow);
    window.position.set(1.25, 1.55, 1.82);
    group.add(window);
    for (const x of [1.05, 1.25, 1.45]) add(new THREE.BoxGeometry(0.03, 0.52, 0.03), 0x23180f, x, 1.55, 1.87);
    scene.add(group);
    const solid = { x: HOUSE.x, z: HOUSE.z, base: y, hw: 2.2, hd: 1.8, h: 2.9, rot: 0 };
    world.solids.push(solid);
    world.grid.add(solid);
    physics.solid(2.2, 1.4, 1.8, HOUSE.x, y + 1.4, HOUSE.z);
  }

  // ---------------------------------------------------------------- do'stlik
  get liking() { return this.social.relation(this.c).f; }
  get friend() { return this.liking >= 50; }

  bond(n) {
    const rel = this.social.relation(this.c), was = rel.f >= 50;
    rel.f = Math.max(-100, Math.min(100, rel.f + n));
    this.social.save();
    if (!was && rel.f >= 50) this.hooks.toast("Sherzod endi do‘stingiz: narsani tekinga beradi, so‘rasangiz qarzga ham beradi.", 9);
  }

  /** Bugun shu narsani tekinga bera oladimi. Miltiq faqat bir marta sovg'a qilinadi. */
  canGift(id) {
    if (!this.friend || !LEND.includes(id)) return false;
    const given = (this.data.gifts ??= {})[id];
    return id === "miltiq" ? given === undefined && !this.life.inv.miltiq : given !== this.life.day;
  }

  hand(id) {
    add(this.life, id, id === "oq" ? 5 : 1);
    if (id === "miltiq") add(this.life, "oq", 5);
    this.hooks.changed();
    this.hunt.ui.refresh();
  }

  /** Do'stga sovg'a. Javob matnini qaytaradi. */
  gift(id) {
    if (!this.friend) return "Hali do‘st bo‘lganimiz yo‘q, brat. Yonimda yur, ish qilaylik.";
    if (!LEND.includes(id)) return "Tekinga arqon, niqob, qulf, o‘q, non yoki miltiq beraman. Qaysi biri?";
    if (!this.canGift(id)) return id === "miltiq" ? "Miltiqni bir marta sovg‘a qilaman, brat." : "Bugun berdim-ku. Ertaga yana beraman.";
    this.data.gifts[id] = this.life.day;
    this.hand(id);
    this.hooks.toast(`Sherzod tekinga ${ITEMS[id].name} berdi.`, 6);
    return "Do‘stdan pul olinmaydi. Mana, brat.";
  }

  get owed() {
    return (this.data.debt ?? 0) + Object.entries(this.data.lent ?? {}).reduce((sum, [id, n]) => sum + worth(id, this.life) * n, 0);
  }

  /** Qarzga pul (id berilmasa) yoki narsa beradi. */
  lend(id, sum = 100000) {
    if (!this.friend) return "Qarzni do‘stga beraman, brat. Avval do‘st bo‘laylik.";
    if (this.data.debtDay !== undefined && this.life.day - this.data.debtDay > 7) return "Eski qarzni qaytarmading-ku. Avval o‘shani ber.";
    if (id && !LEND.includes(id)) return "Ryukzakda u yo‘q. Arqon, niqob, qulf, o‘q, non, miltiq yoki pul berib turaman.";
    const count = id === "oq" ? 5 : 1, value = id ? worth(id, this.life) * count : Math.max(1000, sum || 100000);
    if (this.owed + value > LIMIT) return `Qarzing ko‘payib ketadi: ${som(LIMIT)}dan oshirmayman.`;
    this.data.debtDay ??= this.life.day;
    if (id) {
      (this.data.lent ??= {})[id] = (this.data.lent[id] ?? 0) + count;
      this.hand(id);
    } else {
      this.data.debt = (this.data.debt ?? 0) + value;
      this.life.money += value;
      this.hooks.changed();
      this.hunt.ui.refresh();
    }
    this.hooks.toast(`Sherzod qarzga ${id ? ITEMS[id].name : som(value)} berdi. Qaytarish: “qarzni qaytaraman”.`, 7);
    return "Mayli, ol. Qaytarasan — shoshirmayman.";
  }

  /** Qarzga olingan narsani (bo'lsa) va pulni qaytaradi. */
  repay() {
    if (!this.owed) return "Sendan hech narsa olishim yo‘q, brat.";
    let debt = this.data.debt ?? 0;
    for (const [id, n] of Object.entries(this.data.lent ?? {})) {
      const back = Math.min(n, this.life.inv[id] ?? 0);
      if (back && !(this.life.inv[id] -= back)) delete this.life.inv[id];
      debt += worth(id, this.life) * (n - back); // ishlatilgan narsa pulga aylanadi
    }
    this.data.lent = {};
    const paid = Math.min(this.life.money, Math.round(debt));
    this.life.money -= paid;
    this.data.debt = Math.round(debt) - paid;
    this.hooks.changed();
    this.hunt.ui.refresh();
    if (this.data.debt) return `${som(paid)} oldim, yana ${som(this.data.debt)} qoldi.`;
    delete this.data.debtDay;
    this.bond(5);
    return "Hisob-kitob toza. Mard ekansan!";
  }

  get dark() { const h = (this.life.time * 24) % 24; return h >= 19 || h < 5; }

  /** Savdo oynasidagi qatorlar. */
  rows() {
    const ui = this.hunt.ui, out = [Object.assign(document.createElement("h3"), { textContent: "Sherzod — sirli hamroh" })];
    out.push(ui.row("Hamrohlik", this.data.follow ? "Ortingizdan yuribdi" : "Niqobda, ryukzak bilan yoningizda yuradi", this.data.follow ? "Qoling" : "Men bilan yur", true, () => this.follow(!this.data.follow)));
    this.friendRows(out);
    // tugma bilan buyurish: telefonda yozib o'tirmaysiz
    const order = (title, note, text) => out.push(ui.row(title, note, "Buyurish", true, () => {
      ui.close();
      const done = this.errands.command(text);
      if (done) this.social.shout(this.c, done.javob, "shivir");
    }));
    order("Urib pulini olsin", "Oldingizdagi yoki eng yaqin odam", "uni urib pulini ol");
    order("Cho‘ntagini kessin", "Urmasdan, sezdirmay pulini oladi", "uning pulini ogirla");
    order("Rastadan o‘g‘irlab kelsin", "Eng yaqin peshtaxtadan", "rastadan ogirlab kel");
    order("Uyga kirib o‘g‘irlasin", "Sandiqdan pul va narsa", "uyga kirib ogirla");
    order("Mol o‘g‘irlab kelsin", "Chorva bozoridan qo‘y yetaklab keladi", "qoy ogirlab kel");
    order("Raisni bog‘lab qamasin", "Yerto‘laga olib borib, hamyonini beradi", "raisni bogla va pulini ol");
    order("Posbonni bog‘lab qamasin", "Yerto‘laga olib borib, hamyonini beradi", "posbonni bogla va pulini ol");
    order("Poylab tursin", "Odam yaqinlashsa shivirlaydi", "poyla");
    if (Object.keys(this.errands.raid.data.held).length || this.errands.bound.length) order("Bog‘langanni qo‘yib yuborsin", "Arqonini yechadi", "qoyib yubor");
    if (this.law.wanted) {
      out.push(ui.row("Izni yo‘qotish", "Posbon sizni qidirmay qo‘yadi", "Yo‘qot", true, () => {
        this.law.wanted = null;
        this.hooks.toast("Sherzod izlarni yo‘qotdi: posbon adashib qoldi.", 6);
        this.hooks.changed();
      }));
    }
    return out;
  }

  friendRows(out) {
    const ui = this.hunt.ui, say = (text) => this.hooks.toast(`Sherzod: “${text}”`, 6);
    const note = Object.assign(document.createElement("p"), { className: "note", textContent: `Do‘stlik: ${Math.max(0, this.liking)}/100${this.friend ? " — do‘stsiz" : " (50 da do‘st bo‘lasiz)"}${this.owed ? ` · qarzingiz: ${som(this.owed)}` : ""}` });
    out.push(note);
    if (!this.friend) {
      out.push(ui.row("Do‘st bo‘lish", "Bir non ulashasiz yoki yana biroz birga yurasiz", "Taklif", true, () => { ui.close(); this.social.befriend(this.c); }));
      return;
    }
    for (const id of LEND) {
      if (this.canGift(id)) out.push(ui.row(`Tekinga: ${ITEMS[id].name}`, "Do‘stlik sovg‘asi", "Olish", true, () => say(this.gift(id))));
    }
    out.push(ui.row("Qarzga 100 000 so‘m", `Jami qarz ${som(LIMIT)}gacha`, "So‘rash", this.owed + 100000 <= LIMIT, () => say(this.lend(null, 100000))));
    if (this.owed) out.push(ui.row("Qarzni qaytarish", `${som(this.owed)} · narsa bo‘lsa o‘zini qaytarasiz`, "Berish", true, () => say(this.repay())));
  }

  follow(on) {
    this.data.follow = on;
    this.out = 0;
    this.hunt.ui.close();
    this.social.shout(this.c, on ? pick(HELLO) : "Bo‘pti, brat. Iz qoldirmay ketdim.", "shivir");
    this.hooks.toast(on ? "Sherzod endi ortingizdan yuradi. Savdo va narsalar uning ryukzagida." : "Sherzod o‘z yo‘liga ketdi: kunduzi uyida, tunda tog‘ etagida.", 6);
    this.hooks.changed();
  }

  /** E tugmasi: sirli uyning eshigi. */
  prompt(at) {
    if (gap(at, DOOR) > 2 || this.data.follow || this.out > 0) return null;
    return ["E — sirli uyning eshigini taqillatish", () => {
      if (this.dark) return this.hooks.toast("Jimjit. Chiroq xira yonib turibdi, lekin hech kim yo‘q — u tunda tog‘ etagida.", 6);
      this.out = 60;
      this.place(DOOR.x - 0.5, DOOR.z);
      this.social.shout(this.c, "Kim?.. Sen ekansan. Bu uyni hech kimga aytma, brat.", "shivir");
    }];
  }

  place(x, z) {
    this.c.body.root.position.set(x, height(x, z), z);
    this.c.path = null;
  }

  update(dt, player) {
    const c = this.c, body = c.body, p = body.root.position;
    this.glow.emissiveIntensity = this.dark ? 1.6 : 0.25;
    this.release(dt);
    const busy = this.errands.update(dt, player);
    // birga yurgan sari do'stlik ortadi
    if (this.data.follow && (this.walked = (this.walked ?? 0) + dt) > 15) {
      this.walked = 0;
      this.bond(1);
    }
    if (this.data.debtDay !== undefined && this.life.day - this.data.debtDay > 7 && this.data.nag !== this.life.day) {
      this.data.nag = this.life.day;
      this.bond(-5);
      this.hooks.toast("Sherzod: “Brat, qarz esingdami? Cho‘zilib ketdi.”", 7);
    }
    this.hunt.follows = this.data.follow || this.out > 0;
    // butun qishloq hujum qilsa hamroh yelkama-yelka turadi
    if (this.panic?.fighting && !busy) return this.panic.ally(this, dt, player);
    if (busy) {
      // topshiriqni errands o'zi yuritadi
    } else if (this.out > 0 && !this.data.follow) {
      this.out -= dt;
      body.root.visible = gap(p, player) < 70;
      body.root.rotation.y = gap(p, player) < 8 ? turn(p, player) : body.root.rotation.y;
      body.animate(dt, 0);
      if (this.out <= 0 || this.dark) {
        this.out = 0;
        this.back = true;
      }
    } else if (this.data.follow && this.errands.waiting) {
      body.root.visible = true;
      body.root.rotation.y = turn(p, player);
      body.animate(dt, 0);
    } else if (this.data.follow) this.escort(dt, player);
    // hamrohlik tugagach savdo joyiga qaytadi
    if (this.back && !this.data.follow) {
      this.back = false;
      this.place(228 - 0.1, -118);
      body.root.rotation.y = -Math.PI / 2;
    }
    if (this.wasFollowing && !this.data.follow) this.back = true;
    this.wasFollowing = this.data.follow;
    this.watch(dt, player);
  }

  escort(dt, player) {
    const c = this.c, body = c.body, p = body.root.position;
    const yaw = this.hooks.yaw();
    // sal orqada va yonda
    const goal = { x: player.x - Math.sin(yaw) * 1.7 + Math.cos(yaw) * 1.5, z: player.z - Math.cos(yaw) * 1.7 - Math.sin(yaw) * 1.5 };
    body.root.visible = true;
    c.speed = 0;
    // darvozalar ilingan bo'lsa devordan oshib o'tadi
    if (this.pending || gap(p, player) > 35 || (this.hooks.closed?.() && inYard(p) !== inYard(player) && gap(p, player) > 3)) {
      this.pending = false;
      this.place(goal.x, goal.z);
      this.work.nav.grid.collide(p, 0.25, p.y);
    }
    if (this.act(dt, player)) return;
    const d = gap(p, goal);
    if (d > 1.4) {
      const speed = d > 7 ? 5 : d > 3.5 ? 3 : 1.6;
      this.work.go(c, goal.x, goal.z, dt, speed, 1.2);
    } else {
      c.path = null;
      body.root.rotation.y = turn(p, player);
    }
    body.animate(dt, c.speed);
  }

  /** Yordam: sizga hujum qilayotgan odamni qaytaradi, qochayotgan o'g'rini tutadi. */
  act(dt, player) {
    const c = this.c, p = c.body.root.position;
    this.help = Math.max(0, this.help - dt);
    const raid = this.thieves.raid;
    let foe = raid && !raid.caught && raid.stage !== "lager" ? this.thieves.near(player, 14) : null;
    const thief = !!foe;
    foe ??= this.social.all().find((o) => o !== c && o.mode === "urish" && o.body.root.visible && gap(o.body.root.position, player) < 8);
    if (!foe || (!thief && this.help > 0)) return false;
    const at = foe.body.root.position;
    if (gap(p, at) > 1.3) {
      this.work.go(c, at.x, at.z, dt, 5.2, 1.1);
      c.body.animate(dt, c.speed);
      return true;
    }
    c.body.root.rotation.y = turn(p, at);
    this.help = 6;
    if (thief) {
      this.thieves.alarm(player);
      this.thieves.surrender(foe, "Bo‘ldi, bo‘ldi! Qo‘limni qayirma, taslimman!");
      this.social.shout(c, "Qo‘lga tushding, lox. Qimirlama!", "shivir");
    } else {
      Object.assign(foe, { mode: "tinch", punch: 0, hits: 0, path: null });
      this.social.shout(c, "Qo‘lingni tort, brat. U mening odamim!", "shivir");
    }
    return true;
  }

  /** Odamlar oldida u bilan gaplashsangiz, atrofdagilarning og'zi ochiladi. */
  watch(dt, player) {
    const c = this.c, p = c.body.root.position;
    this.gape -= dt;
    const talking = this.social.partner === c || (this.data.follow && this.hunt.ui.view && gap(p, player) < 3.5);
    if (!talking || this.gape > 0) return;
    const near = this.social.villagers
      .filter((o) => o.person && !o.puppet && !o.asleep && o.mode === "tinch" && o.body.root.visible && gap(o.body.root.position, player) < 12)
      .sort((a, b) => gap(a.body.root.position, player) - gap(b.body.root.position, player))
      .slice(0, 4);
    if (!near.length) return;
    this.gape = 30;
    this.data.seen++;
    for (const o of near) {
      o.puppet = true;
      o.person.busy = true;
      this.stunned.push({ c: o, t: 4 + Math.random() * 1.5 });
    }
    this.social.shout(near[0], pick(GAPE), "tinch");
  }

  /** Hang-mang bo'lib qarab turganlar. */
  release(dt) {
    for (let i = this.stunned.length - 1; i >= 0; i--) {
      const s = this.stunned[i], body = s.c.body;
      if ((s.t -= dt) <= 0 || this.social.partner === s.c) {
        s.c.puppet = false;
        s.c.person.busy = false;
        this.stunned.splice(i, 1);
        continue;
      }
      body.root.rotation.y = turn(body.root.position, this.c.body.root.position);
      body.work("hayrat", 0.5);
    }
  }
}
