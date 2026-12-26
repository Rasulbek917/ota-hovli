// Xonlik: saroyda taxtda o'tirgan xon, uning topshiriqlari va unvonlar, egallanadigan uchta qo'rg'on
// (soliq va garnizon bilan), yo'llarda yurgan Qora Bek lashkari va shahar soqchilari.
import * as THREE from "three";
import { height } from "./layout.js";
import { clay } from "./world.js";
import { CITY, FORTS, THRONE } from "./shahar-reja.js";
import { MEN } from "./jang.js";

/** [unvon, kerakli shon-shuhrat, qo'shin chegarasi] */
const TITLES = [["Fuqaro", 0, 10], ["Yuzboshi", 5, 13], ["Mingboshi", 15, 16], ["Bek", 30, 20]];
const GARRISON = 8;
/** Qora Bek lashkari yuradigan yo'l (qishloq atrofidagi ko'chalar). */
const ROUTE = [[-300, -100], [-192, -100], [-192, 148], [192, 148], [192, -100], [300, -100], [192, -100], [192, 148], [-192, 148], [-192, -100]];
/** Shahar soqchilari: [x, z, qaragan tomoni, tur] */
const SENTRIES = [
  [CITY.cx - 3.4, CITY.z1 + 3, 0, "navkar"], [CITY.cx + 3.4, CITY.z1 + 3, 0, "navkar"],
  [CITY.x0 - 3, CITY.cz - 3.4, -Math.PI / 2, "sipoh"], [CITY.x0 - 3, CITY.cz + 3.4, -Math.PI / 2, "sipoh"],
  [CITY.x1 + 3, CITY.cz - 3.4, Math.PI / 2, "sipoh"], [CITY.x1 + 3, CITY.cz + 3.4, Math.PI / 2, "sipoh"],
  [THRONE.x - 7, -298, 0, "navkar"], [THRONE.x + 7, -298, 0, "navkar"],
  [THRONE.x - 3.4, THRONE.z + 1.4, 0.35, "navkar"], [THRONE.x + 3.4, THRONE.z + 1.4, -0.35, "navkar"],
];

const som = (n) => `${Math.round(n).toLocaleString("ru-RU")} so‘m`;
const rand = (a, b) => a + Math.random() * (b - a);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const power = (men) => men.reduce((sum, m) => sum + MEN[m.kind].power + MEN[m.kind].hp / 10, 0);

export class Realm {
  /** hooks: toast(matn, s), changed(), honor(n), say(body, matn), player(), down() */
  constructor({ scene, life, ui, army, physics, hooks }) {
    Object.assign(this, { scene, life, ui, army, physics, hooks });
    const data = (this.data = life.realm ??= { renown: 0, service: false, task: null, day: life.day, raid: life.day + 3, band: life.day + 2, forts: {} });
    for (const f of FORTS) data.forts[f.id] ??= { own: false, garrison: [] };
    this.khan = null;
    this.sentries = null;
    this.forts = FORTS.map((plan) => ({ ...plan, state: data.forts[plan.id], guards: null, flag: this.flag(plan), group: null, rest: 0 }));
    this.forts.forEach((f) => this.paintFlag(f));
  }

  get rank() {
    let r = 0;
    for (let i = 0; i < TITLES.length; i++) if (this.data.renown >= TITLES[i][1]) r = i;
    return r;
  }
  get title() { return TITLES[this.rank][0]; }
  get limit() { return TITLES[this.rank][2]; }
  get now() { return this.life.day + this.life.time; }

  gain(n) {
    const before = this.rank;
    this.data.renown += n;
    if (this.rank > before) this.hooks.toast(`Yangi unvon: ${this.title}! Qo‘shin chegarasi ${this.limit} kishi.`, 8);
  }

  // ---------------------------------------------------------------- qo'rg'on bayrog'i
  flag(fort) {
    const y = height(fort.x, fort.z), group = new THREE.Group();
    group.position.set(fort.x, y, fort.z);
    const add = (geometry, material, px, py) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(px, py, 0);
      m.castShadow = true;
      group.add(m);
      return m;
    };
    add(new THREE.CylinderGeometry(0.09, 0.13, 9, 8), clay(0x5a4230), 0, 4.5);
    add(new THREE.BoxGeometry(2.4, 1.6, 0.05), clay(0x7a1d18), 1.25, 8);
    add(new THREE.SphereGeometry(0.18, 10, 8), clay(0xd9a53c), 0, 9.1);
    this.scene.add(group);
    this.physics.actor([[0, 0, 0.3]], 2, () => group);
    return group;
  }

  paintFlag(fort) {
    // o'zingizniki - firuza, dushmanniki - to'q qizil
    fort.flag.children[1].material = clay(fort.state.own ? 0x1d8a84 : 0x7a1d18);
  }

  // ---------------------------------------------------------------- xon
  async seatKhan() {
    this.khan = { body: null };
    const body = await this.army.body("xon").catch(() => null);
    if (!body) return; // model yuklanmadi: har kadrda qayta urinmaymiz
    body.root.position.set(THRONE.x, 1.02, THRONE.z);
    body.root.rotation.y = 0;
    this.khan.body = body;
  }

  prompt(at) {
    if (gap(at, THRONE) < 5) return ["E — xon huzurida so‘zlashish", () => this.audience()];
    const fort = this.forts.find((f) => f.state.own && gap(at, f) < 6);
    return fort ? [`E — ${fort.name}`, () => this.manage(fort)] : null;
  }

  audience() {
    this.ui.show("Xon huzurida", () => this.khanRows());
  }

  head(text) { return Object.assign(document.createElement("h3"), { textContent: text }); }
  note(text) { return Object.assign(document.createElement("p"), { className: "note", textContent: text }); }

  khanRows() {
    const ui = this.ui, data = this.data, out = [];
    const next = TITLES[this.rank + 1];
    out.push(this.note(`Unvoningiz: ${this.title} · shon-shuhrat ${data.renown}${next ? ` (${next[0]} uchun ${next[1]})` : ""} · qo‘shin chegarasi ${this.limit}`));
    if (!data.service) {
      out.push(this.note("Xon: “Yurtimni Qora Bek lashkari talamoqda. Menga sodiq odamlar kerak. Xizmatimga kirasanmi?”"));
      out.push(ui.row("Xizmatga kirish", "Sodiqlik qasamini berasiz. Xon 50 000 so‘m in’om qiladi.", "Qasam ichish", true, () => {
        data.service = true;
        this.life.money += 50000;
        this.gain(1);
        this.hooks.toast("Xon xizmatiga kirdingiz. In’om: 50 000 so‘m.", 6);
        this.hooks.changed();
      }));
      return out;
    }
    const task = data.task;
    if (!task) {
      out.push(ui.row("Topshiriq so‘rash", "Xon sizga yangi ish beradi.", "So‘rash", true, () => this.newTask()));
    } else if (task.done) {
      out.push(ui.row("Topshiriq bajarildi", `Mukofot: ${som(task.money)} va shon-shuhrat +${task.renown}`, "Mukofotni olish", true, () => {
        this.life.money += task.money;
        this.gain(task.renown);
        this.hooks.honor(3);
        data.task = null;
        this.hooks.changed();
      }));
    } else {
      out.push(ui.row("Joriy topshiriq", `${task.text} Mukofot: ${som(task.money)}.`, "Voz kechish", true, () => { data.task = null; this.hooks.changed(); }));
    }
    out.push(this.head("Qo‘rg‘onlar"));
    for (const f of this.forts) {
      out.push(this.note(`${f.name}: ${f.state.own ? `sizniki, kuniga ${som(f.tax)} soliq, garnizon ${f.state.garrison.length}/${GARRISON}` : "Qora Bek qo‘lida"} · ${this.army.where(f)}`));
    }
    return out;
  }

  newTask() {
    const free = this.forts.filter((f) => !f.state.own);
    const list = [{ type: "camp", text: "Qishloq chetidagi o‘g‘rilar qarorgohini tor-mor qiling.", money: 80000, renown: 3 }];
    if (this.data.renown >= 3 && free.length) list.push({ type: "fort", id: free[0].id, text: `${free[0].name}ni Qora Bekdan tortib oling.`, money: 200000, renown: 5 });
    if (this.data.renown >= 8) list.push({ type: "band", text: "Yo‘llarda talon-toroj qilayotgan Qora Bek lashkarini yenging.", money: 350000, renown: 8 });
    const task = { ...list[list.length - 1], done: false };
    this.data.task = task;
    if (task.type === "camp" && !this.army.camp) this.army.data.next = this.now;
    this.hooks.toast(`Xon topshirig‘i: ${task.text}`, 7);
    this.hooks.changed();
  }

  /** jang.js: biror dushman to'dasi yengildi. */
  won(group) {
    const task = this.data.task;
    if (task && !task.done && task.type === group.kind && (task.type !== "fort" || task.id === group.fort)) {
      task.done = true;
      this.hooks.toast("Xon topshirig‘i bajarildi. Mukofot uchun saroyga boring.", 8);
    }
    if (group.kind === "camp") this.gain(1);
    if (group.kind === "raid") this.gain(2);
  }

  // ---------------------------------------------------------------- qo'rg'on
  manage(fort) {
    this.ui.show(fort.name, () => {
      const ui = this.ui, out = [], { garrison } = fort.state;
      out.push(this.note(`Kunlik soliq ${som(fort.tax)}. Garnizon ${garrison.length}/${GARRISON}: maoshini soliqdan oladi. Garnizonsiz qo‘rg‘onni dushman tez qaytarib oladi.`));
      if (this.army.data.men.length) {
        out.push(this.head("Qo‘shindan garnizonga qoldirish"));
        for (const man of this.army.data.men) out.push(ui.row(`${man.name} — ${MEN[man.kind].name.toLowerCase()}`, "Shu yerda soqchilik qiladi.", "Qoldirish", garrison.length < GARRISON, () => this.station(fort, man)));
      }
      if (garrison.length) {
        out.push(this.head("Garnizon"));
        for (const man of garrison) out.push(ui.row(`${man.name} — ${MEN[man.kind].name.toLowerCase()}`, `Sog‘lig‘i ${Math.round(man.hp)}`, "Qo‘shinga olish", this.army.data.men.length < this.limit, () => this.recall(fort, man)));
      }
      return out;
    });
  }

  station(fort, man) {
    const army = this.army, i = army.data.men.indexOf(man);
    if (i < 0 || fort.state.garrison.length >= GARRISON) return;
    army.data.men.splice(i, 1);
    army.dispose(army.units[i]);
    army.units.splice(i, 1);
    fort.state.garrison.push(man);
    this.despawnGuards(fort);
    this.hooks.changed();
  }

  recall(fort, man) {
    const i = fort.state.garrison.indexOf(man);
    if (i < 0 || this.army.data.men.length >= this.limit) return;
    fort.state.garrison.splice(i, 1);
    this.army.data.men.push(man);
    this.army.spawn(man);
    this.despawnGuards(fort);
    this.hooks.changed();
  }

  spawnGuards(fort) {
    fort.guards = fort.state.garrison.map((man, i) => {
      // darvozaning ikki yonida va hovlida
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
      return this.army.guard(man.kind, { x: fort.x + side * 3.2, z: fort.z + 10 - row * 3, yaw: 0 }, man);
    });
  }

  despawnGuards(fort) {
    fort.guards?.forEach((u) => this.army.unguard(u));
    fort.guards = null;
  }

  capture(fort) {
    fort.state.own = true;
    fort.group = null;
    this.paintFlag(fort);
    this.gain(3);
    this.hooks.toast(`${fort.name} endi sizniki! Kunlik soliq ${som(fort.tax)}. Himoya uchun bayroq yonida garnizon qoldiring.`, 10);
    this.hooks.changed();
  }

  lose(fort) {
    fort.state.own = false;
    this.despawnGuards(fort);
    this.army.data.captured.push(...fort.state.garrison.splice(0));
    this.paintFlag(fort);
    this.hooks.changed();
  }

  // ---------------------------------------------------------------- kunlik hisob va hujumlar
  payday() {
    const data = this.data;
    if (this.life.day === data.day) return;
    data.day = this.life.day;
    let tax = 0, wages = 0;
    for (const f of this.forts) {
      if (!f.state.own) continue;
      tax += f.tax;
      for (const man of f.state.garrison) {
        wages += MEN[man.kind].wage;
        man.hp = MEN[man.kind].hp;
      }
    }
    if (tax) {
      this.life.money = Math.max(0, this.life.money + tax - wages);
      this.hooks.toast(`Qo‘rg‘onlardan soliq: ${som(tax)}${wages ? `, garnizon maoshi ${som(wages)}` : ""}.`, 7);
      this.hooks.changed();
    }
  }

  raid() {
    const data = this.data;
    if (this.life.day < data.raid) return;
    const own = this.forts.filter((f) => f.state.own && !f.group);
    data.raid = this.life.day + 2 + (Math.random() < 0.5 ? 1 : 0);
    if (!own.length) return;
    const fort = own[Math.floor(Math.random() * own.length)];
    const force = rand(60, 150);
    // yaqinda bo'lsangiz jang ko'z oldingizda, aks holda garnizon o'zi himoyalanadi
    if (gap(this.hooks.player().position, fort) < 130) {
      const kinds = Array.from({ length: Math.ceil(force / 22) }, () => "lashkar");
      fort.group = this.army.addGroup({
        kind: "raid", x: fort.x, z: fort.z + 22, kinds, sight: 40, leash: 160, fort: fort.id,
        onWin: () => { fort.group = null; },
        onLose: () => { fort.group = null; this.lose(fort); },
      });
      // bosqinchilar kutib turmaydi: bayroqqa qarab keladi
      fort.group.engaged = true;
      fort.group.foes.forEach((f) => { f.home = { x: fort.x + f.offset.x, z: fort.z + 4 + f.offset.z, yaw: Math.PI }; });
      this.hooks.toast(`Qora Bek odamlari ${fort.name}ga hujum qildi!`, 8);
      return;
    }
    if (power(fort.state.garrison) * 1.15 >= force) {
      if (Math.random() < 0.35) data.forts[fort.id].garrison.pop();
      this.despawnGuards(fort);
      this.hooks.toast(`${fort.name}ga hujum qaytarildi: garnizon bardosh berdi.`, 8);
    } else {
      this.lose(fort);
      this.hooks.toast(`${fort.name} qo‘ldan ketdi! Garnizon yetarli emas edi.`, 10);
    }
    this.hooks.changed();
  }

  // ---------------------------------------------------------------- Qora Bek lashkari
  band(dt) {
    const data = this.data, army = this.army;
    let group = army.groups.find((g) => g.kind === "band");
    if (!group) {
      if (this.life.day < data.band || army.data.men.length < 3 || this.hooks.down()) return;
      const p = this.hooks.player().position;
      const start = ROUTE.findIndex(([x, z]) => Math.hypot(x - p.x, z - p.z) > 130);
      if (start < 0) return;
      const size = Math.min(12, Math.max(5, army.data.men.length));
      group = army.addGroup({
        kind: "band", x: ROUTE[start][0], z: ROUTE[start][1], sight: 24, leash: 80, radius: 2.6,
        kinds: Array.from({ length: size }, (_, i) => (i ? "lashkar" : "bek")),
        onWin: () => { data.band = this.life.day + 3; this.gain(4); },
        onLose: () => { data.band = this.life.day + 2; },
      });
      group.next = (start + 1) % ROUTE.length;
      this.hooks.toast(`Xabar: Qora Bek lashkari (${size} kishi) yo‘lga chiqdi. Xaritada qora belgi.`, 9);
    }
    if (group.engaged || group.won !== undefined) return;
    const [tx, tz] = ROUTE[group.next];
    const d = Math.hypot(tx - group.x, tz - group.z);
    if (d < 1) group.next = (group.next + 1) % ROUTE.length;
    else {
      const step = Math.min(d, 1.3 * dt);
      group.x += ((tx - group.x) / d) * step;
      group.z += ((tz - group.z) / d) * step;
    }
    const yaw = Math.atan2(tx - group.x, tz - group.z);
    for (const foe of group.foes) foe.home = { x: group.x + foe.offset.x, z: group.z + foe.offset.z, yaw };
  }

  // ---------------------------------------------------------------- har kadr
  update(dt) {
    const player = this.hooks.player().position;
    this.payday();
    this.raid();
    this.band(dt);

    if (!this.khan && gap(player, THRONE) < 120) this.seatKhan();
    const body = this.khan?.body;
    if (body) {
      body.root.visible = gap(player, THRONE) < 90;
      if (body.root.visible) body.sit(dt, false, 1);
    }

    const centre = { x: CITY.cx, z: CITY.cz };
    if (!this.sentries && gap(player, centre) < 190) {
      this.sentries = SENTRIES.map(([x, z, yaw, kind]) => this.army.guard(kind, { x, z, yaw }));
    } else if (this.sentries && gap(player, centre) > 260) {
      this.sentries.forEach((u) => this.army.unguard(u));
      this.sentries = null;
    }

    for (const fort of this.forts) {
      const d = gap(player, fort);
      fort.flag.visible = d < 420;
      if (fort.state.own) {
        // hujum paytida uzoqlashib ketsangiz: garnizonning o'zi hal qiladi
        if (fort.group && d > 210) {
          const held = power(fort.state.garrison) * 1.15 >= fort.group.foes.filter((f) => f.hp > 0).length * 22;
          this.army.removeGroup(fort.group);
          fort.group = null;
          if (!held) {
            this.lose(fort);
            this.hooks.toast(`${fort.name} qo‘ldan ketdi!`, 8);
          }
        }
        if (!fort.guards && d < 100 && fort.state.garrison.length) this.spawnGuards(fort);
        else if (fort.guards && d > 150 && !fort.group) this.despawnGuards(fort);
      } else {
        if (!fort.group && d < 95 && !this.hooks.down() && this.now >= fort.rest) {
          const size = 6 + FORTS.findIndex((f) => f.id === fort.id);
          fort.group = this.army.addGroup({
            kind: "fort", x: fort.x, z: fort.z, fort: fort.id, radius: 4.5, sight: 24, leash: 75, seated: true,
            kinds: Array.from({ length: size }, () => "lashkar"),
            onWin: () => this.capture(fort),
            onLose: () => { fort.group = null; fort.rest = this.now + 0.1; },
          });
        } else if (fort.group && !fort.group.engaged && d > 160) {
          this.army.removeGroup(fort.group);
          fort.group = null;
        }
      }
    }
  }

  /** Xaritada qo'rg'onlar va Qora Bek lashkari. point(x, z) -> ekran nuqtasi. */
  mark(ctx, point, r) {
    const spot = (x, z, color, square) => {
      const [px, py] = point(x, z);
      ctx.save();
      ctx.fillStyle = color;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (square) ctx.rect(px - r, py - r, r * 2, r * 2);
      else ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    for (const f of this.forts) spot(f.x, f.z, f.state.own ? "#1d9a92" : "#7a1d18", true);
    const band = this.army.groups.find((g) => g.kind === "band");
    if (band) spot(band.x, band.z, "#17191b");
  }
}
