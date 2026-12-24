// Ovchilik: yashirin qurol savdogari, miltiq, ov guvohnomasi, qonuniy va noqonuniy ov, guvohlar va musodara.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero } from "./actors.js";
import { height } from "./layout.js";
import { paint } from "./material.js";
import { clay } from "./world.js";
import { add, ITEMS, take } from "./life.js";
import { DEALER_HELLO, DEALER_ROLE } from "./jargon.js";

export const DEALER = { x: 228, z: -118 };
export const PERMIT = 150000;
export const GUN = 450000;
export const SHELLS = 30000; // 5 dona
// yashirin savdogar to'laydigan narx
const PELTS = { teri_tulki: 100000, teri_bori: 150000, teri_jayron: 120000, teri_ayiq: 500000, ov_gosht: 35000, jayron_gosht: 60000, ayiq_gosht: 50000 };
export const ILLEGAL = ["teri_ayiq", "teri_jayron", "jayron_gosht", "ayiq_gosht"];
const CARCASS = { ayiq: [["teri_ayiq", 1], ["ayiq_gosht", 20]], bori: [["teri_bori", 1]], tulki: [["teri_tulki", 1]], jayron: [["teri_jayron", 1], ["jayron_gosht", 12]], quyon: [["ov_gosht", 2]] };

const som = (n) => `${n.toLocaleString("ru-RU")} so‘m`;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angle = (d) => Math.atan2(Math.sin(d), Math.cos(d));
const inVillage = (p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < 200;

export class Hunt {
  /** hooks: toast, sound(tur, joy, masofa), perform, yaw(), changed() */
  constructor({ scene, models, social, law, physics, life, wild, hero, ui, hooks }) {
    Object.assign(this, { scene, social, law, physics, life, wild, hero, ui, hooks });
    life.hunt ??= { permit: false, shots: 0 };
    this.data = life.hunt;
    this.clock = 0;
    this.later = [];
    this.buildCamp(models);
    this.flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.flash.scale.set(1, 1, 2.2);
    this.flash.visible = false;
    scene.add(this.flash);
  }

  buildCamp(models) {
    const y = height(DEALER.x, DEALER.z), wood = clay();
    const put = (geometry, x, up, z, material = wood) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(DEALER.x + x, y + up, DEALER.z + z);
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    for (const [x, z] of [[-0.6, -1.3], [-0.6, 1.3], [1.6, -1.3], [1.6, 1.3]]) put(paint(new THREE.CylinderGeometry(0.05, 0.06, 2.1, 8), "taxta", 0x6b5038), x, 1.05, z);
    put(paint(new THREE.BoxGeometry(2.6, 0.05, 3), "mato", 0x4b4a36), 0.5, 2.12, 0).rotation.z = 0.08;
    for (const [x, z, turn] of [[0.2, -0.75, 0.2], [0.2, 0.8, -0.3], [1.2, 0.9, 0.9]]) {
      const box = models.yashik.clone(true);
      box.traverse((n) => { if (n.isMesh) { n.material = wood; n.castShadow = true; } });
      box.position.set(DEALER.x + x, y, DEALER.z + z);
      box.rotation.y = turn;
      this.scene.add(box);
    }
    put(new THREE.SphereGeometry(0.09, 12, 10), -0.55, 1.75, -1.25, new THREE.MeshStandardMaterial({ color: 0xffc36a, emissive: 0xff9a2e, emissiveIntensity: 2.2 }));
    this.physics.solid(0.3, 0.4, 0.3, DEALER.x + 0.2, y + 0.4, DEALER.z - 0.75);

    const body = new Hero(clone(this.social.models.qishloqi), 0x272a2c, true);
    this.scene.add(body.root);
    body.root.position.set(DEALER.x - 0.1, y, DEALER.z);
    body.root.rotation.y = -Math.PI / 2;
    body.animate(0, 0);
    this.dealer = this.social.character("savdogar", { body, name: "Noma’lum odam", female: false, indoors: false, puppet: true, jargon: true, role: DEALER_ROLE });
    this.social.extra.push(this.dealer);
    this.physics.actor([[0, 0, 0.26]], 1.7, () => (body.root.visible ? body.root : null));
  }

  // ---------------------------------------------------------------- savdo oynalari
  get open() { const h = (this.life.time * 24) % 24; return h >= 19 || h < 5; }

  shop() {
    this.ui.show("Sherzod", (life) => {
      const row = (...a) => this.ui.row(...a), title = (t) => Object.assign(document.createElement("h3"), { textContent: t });
      const note = (t) => Object.assign(document.createElement("p"), { className: "note", textContent: t });
      const out = [note(`Hamyonda: ${som(life.money)}. “Meni ko‘rmading, men seni ko‘rmadim, birodar.”`), ...(this.extra?.() ?? []), title("Qurol (noqonuniy)")];
      out.push(row("Qo‘shog‘iz miltiq", life.inv.miltiq ? "Sizda bor" : som(GUN), "Olish", !life.inv.miltiq && life.money >= GUN, () => {
        life.money -= GUN;
        add(life, "miltiq", 1);
        add(life, "oq", 5);
        this.hooks.sound("pul", this.dealer.body.root.position, 14);
        this.hooks.toast("Miltiq va 5 ta o‘q oldingiz. Tanlash: 0, otish: F. Ro‘yxatsiz miltiqni odamlar ko‘rmasin!", 8);
        this.hooks.changed();
      }));
      out.push(row("O‘q, 5 dona", `${som(SHELLS)} · sizda ${life.inv.oq ?? 0}`, "Olish", life.money >= SHELLS, () => {
        life.money -= SHELLS;
        add(life, "oq", 5);
        this.hooks.sound("pul", this.dealer.body.root.position, 14);
      }));
      out.push(row("Yashirin reja", "Rais yoki posbonni bog‘lash, sheriklar, anjomlar", "Ko‘rish", true, () => this.hooks.plan()));
      out.push(title("Ov mahsuloti sotish"));
      const have = Object.keys(PELTS).filter((id) => life.inv[id]);
      if (!have.length) out.push(note("Sotadigan teri yoki ov go‘shti yo‘q."));
      for (const id of have) {
        const n = life.inv[id];
        out.push(row(ITEMS[id].name, `${n} dona · donasi ${som(PELTS[id])}`, "Sotish", true, () => {
          take(life, id, n);
          life.money += PELTS[id] * n;
          this.hooks.sound("pul", this.dealer.body.root.position, 14);
          this.hooks.changed();
        }));
      }
      return out;
    });
  }

  /** E tugmasi. */
  nearby(at) {
    const dead = this.wild.wild.find((a) => a.mode === "olik" && !a.taken && a.model.visible && dist(a.model.position, at) < 2.2);
    if (dead) {
      return [`E — ${dead.spec.name.toLowerCase()} terisi va go‘shtini olish`, () => this.hooks.perform("ol", 3, () => {
        dead.taken = true;
        const got = CARCASS[dead.kind];
        for (const [id, n] of got) add(this.life, id, n);
        const illegal = got.some(([id]) => ILLEGAL.includes(id));
        this.hooks.toast(`Oldingiz: ${got.map(([id, n]) => `${ITEMS[id].name} ${n}`).join(", ")}.${illegal ? " Bu taqiqlangan o‘lja: posbonga ko‘rinmang!" : ""}`, 6);
      })];
    }
    const seller = this.dealer.body.root.position;
    // ergashib yurganda faqat unga yuzlansangiz taklif chiqadi (boshqa ishlarga xalaqit bermasin)
    const facing = !this.follows || Math.abs(angle(Math.atan2(seller.x - at.x, seller.z - at.z) - this.hooks.yaw())) < 0.8;
    if (this.dealer.body.root.visible && dist(seller, at) < 2.6 && facing) return ["E — Sherzod bilan savdo · T — gaplashish", () => this.shop()];
    const officer = this.law.officer.body.root;
    if (this.life.inv.miltiq && !this.data.permit && !this.law.wanted && !this.law.jailed && !this.law.officer.raid && officer.visible && dist(officer.position, at) < 2.4) {
      return [`E — posbonda miltiqni ro‘yxatdan o‘tkazish va ov guvohnomasi (${som(PERMIT)})`, () => {
        if (this.data.revoked && this.life.day - this.data.revoked < 10) return this.social.shout(this.law.officer, "Yaqinda qonun buzgansiz. Hozircha guvohnoma yo‘q.", "jahldor");
        if (this.life.money < PERMIT) return this.hooks.toast(`Guvohnoma ${som(PERMIT)}. Pulingiz yetmaydi.`, 4);
        this.life.money -= PERMIT;
        this.data.permit = true;
        this.social.shout(this.law.officer, "Ro‘yxatga oldim. Qishloqda o‘q uzmaysiz, ayiq bilan jayronga tegmaysiz!", "tinch");
        this.hooks.toast("Ov guvohnomasi olindi: qishloqdan tashqarida bo‘ri, tulki va quyon ovlash qonuniy.", 7);
        this.hooks.changed();
      }];
    }
    return null;
  }

  // ---------------------------------------------------------------- otish
  /** Nishon chizig'idagi eng yaqin jonivor yoki odam. */
  aim(from, yaw) {
    const near = (p, radius, max) => {
      const d = dist(p, from);
      if (d < 1 || d > max) return null;
      return Math.abs(angle(Math.atan2(p.x - from.x, p.z - from.z) - yaw)) < Math.atan((radius + 0.2) / d) + 0.05 ? d : null;
    };
    let best = null;
    const see = (p, up) => !this.physics.blocked({ x: from.x, y: from.y + 1.4, z: from.z }, { x: p.x, y: p.y + up, z: p.z });
    for (const a of this.wild.wild) {
      if (!a.model.visible || a.mode === "olik") continue;
      const d = near(a.model.position, a.spec.radius, 48);
      if (d !== null && (!best || d < best.d) && see(a.model.position, a.spec.radius + 0.2)) best = { d, animal: a };
    }
    for (const c of this.social.all()) {
      if (!c.body.root.visible) continue;
      const d = near(c.body.root.position, 0.35, 30);
      if (d !== null && (!best || d < best.d) && see(c.body.root.position, 1.2)) best = { d, person: c };
    }
    return best;
  }

  fire() {
    if (!this.life.inv.miltiq) return this.hooks.toast("Sizda miltiq yo‘q.");
    const at = this.hero.root.position, yaw = this.hooks.yaw();
    this.hero.root.rotation.y = yaw;
    const target = this.aim(at, yaw);
    if (target?.person) {
      // odamga o'q uzib bo'lmaydi; o'qtalishning o'zi ham jinoyat
      this.hooks.perform("miltiq", 0.9, () => {});
      this.hooks.toast("Odamga qurol o‘qtalmang!", 4);
      this.panic(at, 14);
      if (inVillage(at) || dist(target.person.body.root.position, at) < 12) this.law.report("odamga qurol o‘qtaldingiz", 250000, target.person);
      return;
    }
    if (!(this.life.inv.oq > 0)) return this.hooks.toast("O‘q tugagan. Yashirin savdogardan oling.", 4);
    this.hooks.perform("miltiq", 1.1, () => this.shot(target?.animal));
  }

  shot(animal) {
    const at = this.hero.root.position, yaw = this.hero.root.rotation.y;
    take(this.life, "oq", 1);
    this.data.shots++;
    this.data.shotDay = this.life.day;
    this.hooks.sound("miltiq", at, 260);
    this.flash.position.set(at.x + Math.sin(yaw) * 1.05, at.y + 1.35, at.z + Math.cos(yaw) * 1.05);
    this.flash.rotation.y = yaw;
    this.flashTime = 0.09;
    this.wild.gunshot = { x: at.x, z: at.z, t: 1.5 };
    this.panic(at, 40);

    let killed = null;
    if (animal) {
      animal.hp -= animal.kind === "ayiq" ? 1 : 2;
      if (animal.hp <= 0) {
        killed = animal;
        animal.mode = "olik";
        animal.taken = false;
        this.life.wild[animal.id] = this.life.day + 5;
        this.hooks.toast(`${animal.spec.name} yiqildi. Yaqinlashib E bilan o‘ljani oling.`, 4);
      } else if (animal.kind === "ayiq") {
        this.wild.attack(animal, at);
        this.hooks.toast("Ayiq yaralandi va g‘azablandi!", 4);
      } else Object.assign(animal, { mode: "qoch", from: { x: at.x, z: at.z }, flee: 9 });
    } else this.hooks.toast(`O‘q bo‘sh ketdi. O‘qlar: ${this.life.inv.oq ?? 0}`, 2.5);

    this.judge(at, killed);
    this.hooks.changed();
  }

  /** Qonun: qayerda, nimani va ruxsat bilanmi. */
  judge(at, killed) {
    const seen = this.law.witness(at, null);
    if (inVillage(at)) return this.law.report("qishloq ichida o‘q uzdingiz", 200000, seen ?? undefined);
    if (killed?.spec.protected) {
      this.data.crime = true;
      if (seen) return this.law.report("himoyalangan hayvonni otdingiz", 500000, seen);
      // tog'da hech kim ko'rmasa ham o'q ovozini o'rmonchi eshitishi mumkin
      if (Math.random() < 0.4) this.later.push({ t: 14, run: () => this.law.report("o‘rmonchi himoyalangan hayvon otilganini xabar qildi", 500000) });
      else this.hooks.toast("Himoyalangan hayvon! O‘ljani posbonga ko‘rsatmang.", 5);
      return;
    }
    if (!this.data.permit && seen) this.law.report("guvohnomasiz ov qilyapsiz", 150000, seen);
  }

  /** O'q ovozidan odamlar qo'rqib qochadi va baqiradi. */
  panic(at, radius) {
    let shouted = 0;
    for (const c of this.social.all()) {
      const root = c.body.root;
      if (!root.visible || c.officer || c.puppet || c.indoors || c.asleep || c.mode !== "tinch" || dist(root.position, at) > radius) continue;
      c.fear = { x: at.x, z: at.z };
      c.panic = 5 + Math.random() * 4;
      if (shouted < 3) {
        shouted++;
        this.social.note(c, "otdi", "yigit qishloqda o‘q uzdi, qo‘rqib ketdingiz");
        this.social.shout(c, pick(c.female || c.child
          ? ["Voy, onajon! Kim o‘q uzdi?!", "Bolalar, uyga qoching!", "Yordam bering!"]
          : ["Hoy, kim otyapti?!", "Posbonni chaqiringlar!", "Ehtiyot bo‘ling, qurol!"]), "gazabda", shouted === 1, true);
      }
    }
  }

  /** Posbon qo'lga olganda: ro'yxatsiz qurol va taqiqlangan o'lja musodara qilinadi. Jarimani qaytaradi. */
  confiscate() {
    const inv = this.life.inv, gone = [];
    let fine = 0;
    for (const id of ILLEGAL) {
      if (!inv[id]) continue;
      delete inv[id];
      gone.push(ITEMS[id].name);
      fine += 100000;
    }
    if (inv.miltiq && (!this.data.permit || this.data.crime)) {
      delete inv.miltiq;
      delete inv.oq;
      gone.push("miltiq va o‘qlar");
      fine += 150000;
    }
    if (this.data.crime) {
      this.data.permit = false;
      this.data.revoked = this.life.day;
      this.data.crime = false;
    }
    if (gone.length) this.later.push({ t: 4, run: () => this.hooks.toast(`Musodara qilindi: ${gone.join(", ")}. Jarima garov puliga qo‘shildi.`, 8) });
    if (this.life.tool === "miltiq" && !inv.miltiq) this.life.tool = "qol";
    return fine;
  }

  update(dt, player) {
    this.clock += dt;
    const body = this.dealer.body;
    if (!this.follows) {
      body.root.visible = this.open && dist(body.root.position, player) < 70;
      if (body.root.visible) body.animate(dt, 0);
    }
    // yaqinlashgan odamga o'zi shivirlab gap qotadi
    this.quiet = (this.quiet ?? 0) - dt;
    if (!this.follows && body.root.visible && this.quiet <= 0 && !this.social.partner && dist(body.root.position, player) < 3.6) {
      this.quiet = 75;
      this.social.shout(this.dealer, pick(DEALER_HELLO), "shivir");
    }
    if (this.flashTime > 0) this.flashTime -= dt;
    this.flash.visible = this.flashTime > 0;
    for (let i = this.later.length - 1; i >= 0; i--) {
      if ((this.later[i].t -= dt) > 0) continue;
      this.later.splice(i, 1)[0].run();
    }
    // bozorda shivir-shivir: savdogar haqida bir marta eshitasiz
    if (!this.data.heard && this.life.day >= 2 && Math.hypot(player.x - 30, player.z - 42) < 16) {
      this.data.heard = true;
      this.hooks.toast("Bozorda shivir-shivir: “Sharqdagi dalalar chetida kechqurun chiroq yoqib bir odam miltiq sotarmish…”", 9);
    }
    if ((this.check = (this.check ?? 0) - dt) > 0) return;
    this.check = 1;
    if (this.law.wanted || this.law.jailed) return;
    const inHand = this.life.tool === "miltiq" && this.life.inv.miltiq;
    const officer = this.law.officer.body.root;
    // posbon ko'rsa: xurjundagi taqiqlangan o'lja yoki qo'ldagi ro'yxatsiz miltiq
    if (officer.visible && dist(officer.position, player) < 8 && this.law.witness(player, null) === this.law.officer) {
      if (ILLEGAL.some((id) => this.life.inv[id])) return this.law.report("xurjuningizda taqiqlangan ov bor", 300000, this.law.officer);
      if (inHand && !this.data.permit) return this.law.report("ro‘yxatsiz miltiq ko‘tarib yuribsiz", 150000, this.law.officer);
    }
    // qishloqda qo'ldagi miltiqni ko'rgan odam xavotirga tushadi (niqobli odamni kechasi tanib bo'lmaydi)
    const hour = (this.life.time * 24) % 24, hidden = this.life.inv.niqob && (hour >= 20 || hour < 5);
    if (inHand && !hidden && inVillage(player) && this.data.warned !== this.life.day) {
      const seen = this.law.witness(player, null);
      if (!seen) return;
      this.data.warned = this.life.day;
      if (this.data.permit) this.social.shout(seen, "Miltiqni yelkaga oling, qishloqda qo‘lda ko‘tarib yurmang!", "jahldor");
      else this.law.report("qishloqda ro‘yxatsiz qurol ko‘tarib yuribsiz", 150000, seen);
    }
  }
}
