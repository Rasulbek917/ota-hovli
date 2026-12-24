// Avlodlarni o'yinga ulash: xonadonlar ro'yxati, yil o'tishi, sizning to'yingiz, oilangiz va Nasl daftari.
import { household } from "./family.js";
import { FURNITURE } from "./layout.js";
import { ageOf, eligible, marryPlayer, newNasl, parents, passDays, register, roster, SPEEDS, summary } from "./nasl.js";

export const WEDDING = 600000; // to'y va sovg'a-salom
const som = (n) => `${Math.round(n).toLocaleString("ru-RU")} so‘m`;
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export class Avlod {
  /** hooks: toast(matn, s), changed(), sleeping(), player() - qahramon o'rni */
  constructor({ social, doors, life, ui }, hooks) {
    Object.assign(this, { social, doors, life, ui, hooks });
    this.stale = new Set();
    this.check = 0;
    life.nasl ??= newNasl(social.houses.map((e) => ({ id: e.id, members: household(e.id) })), life.day);
    this.n = life.nasl;
    this.n.public ??= {};
    social.roster = (entry) => roster(this.n, entry.id);
    // ko'chadagilar ham o'z yoshiga ega
    for (const c of social.villagers) {
      const seed = [...c.id].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 5);
      const record = register(this.n, c.id, c.name, c.female, c.child ? 7 + (seed % 4) : 20 + (seed % 38));
      this.dress(c, record);
    }
    if (this.n.houses.uyim?.length) this.openHome();
  }

  dress(c, record) {
    const age = ageOf(this.n, record);
    c.age = age;
    if (c.person) c.name = c.person.name = record.name;
    if (c.child && age >= 18) {
      // bola ulg'aydi: bo'yi kattalarnikidek, endi o'zi mustaqil yuradi
      c.child = c.person.child = false;
      c.scale = 1;
      c.body.root.scale.setScalar(1);
      c.person.follow = undefined;
      c.job = c.female ? "uybekasi" : "dehqon";
      c.role = c.female ? "uy bekasisan, ko‘chada ketyapsan" : "yosh dehqonsan, ko‘chada ketyapsan";
    } else if (c.child) {
      const scale = Math.min(0.92, 0.62 + Math.max(0, age - 8) * 0.03);
      c.scale = scale;
      c.body.root.scale.setScalar(scale);
    }
  }

  /** Sizning hovlingizdagi oila uchun joy. */
  openHome() {
    if (this.home) return;
    const base = this.doors.houses.find((h) => h.item.name === "uy_oila");
    if (!base) return;
    // o'z uyingiz kamera uchun alohida ishlaydi, shuning uchun oilaga uning nusxasi beriladi (xona bitta)
    const house = { ...base, rooms: [{ x0: -4.7, x1: 4.7, z0: -2.7, z1: 2.7, y0: 0.03, y1: 2.9 }] };
    const floor = house.ground + 0.03 * house.k;
    const door = this.doors.list.filter((d) => Math.hypot(d.x - base.item.x, d.z - base.item.z) < 5.5).sort((a, b) => b.z - a.z)[0];
    if (door) {
      const out = { x: door.x + door.nx * 1.4, z: door.z + door.nz * 1.4 };
      house.way = { door, in: { x: door.x - door.nx * 0.7, y: door.y, z: door.z - door.nz * 0.7 }, out: { ...out, y: door.y } };
    } else house.way = null;
    house.table = { x: FURNITURE.xontaxta.x, y: floor, z: FURNITURE.xontaxta.z };
    house.beds = [[2.9, -1.7], [2.9, 0.2], [1.6, -1.7], [1.6, 0.2], [3.9, 1.2], [0.4, -1.7], [0.4, 0.2], [2.4, 1.6]]
      .map(([x, z]) => ({ x: base.item.x + x, y: floor, z: base.item.z + z, lift: 0.04, yaw: 0 }));
    this.home = { id: "uyim", house, family: null };
    this.social.houses.push(this.home);
  }

  /** Xonadon tarkibi o'zgardi: ko'rinmay turganda qayta quriladi. */
  refresh(entry) {
    for (const c of entry.family ?? []) {
      this.social.work.release(c);
      if (c.tool) this.social.scene.remove(c.tool.pivot);
      c.body.root.visible = false;
      this.social.scene.remove(c.body.root);
    }
    entry.family = null;
    entry.guard = null;
  }

  apply(events) {
    let born = 0, wed = 0, died = 0;
    const friends = (id) => (this.social.rel[id]?.f ?? 0) >= 20;
    for (const e of events) {
      if (e.kind === "farzand") born++;
      if (e.kind === "toy") wed++;
      if (e.kind === "vafot") died++;
      if (e.house === "uyim" || (e.kind !== "voris" && e.ids.some(friends))) this.hooks.toast(e.text, 6);
      if (e.kind === "toy") {
        this.life.toy = this.life.day;
        this.life.toyText = `Bugun to‘y! ${e.text} Hamma maydonga!`;
      }
    }
    for (const entry of this.social.houses) this.stale.add(entry);
    // o'z oilangiz darhol yangilanadi (siz ko'pincha shu yerdasiz)
    if (this.n.houses.uyim?.length) this.openHome();
    if (this.home) {
      this.refresh(this.home);
      this.stale.delete(this.home);
    }
    for (const c of this.social.villagers) if (this.n.public[c.id]) this.dress(c, this.n.public[c.id]);
    if (born + wed + died) this.hooks.toast(`Yangi yil boshlandi: ${born} farzand, ${wed} to‘y, ${died} vafot. Taqvim (N) → Nasl daftari.`, 7);
    this.hooks.changed();
  }

  update(dt) {
    if (this.life.day !== this.n.day) {
      const events = passDays(this.n, this.life.day);
      if (events.length || this.n.t !== this.seen) {
        this.seen = this.n.t;
        this.apply(events);
      }
    }
    // yaqinda turmagan xonadonlar yangi tarkib bilan qayta quriladi
    if (this.stale.size) {
      const at = this.hooks.player(), asleep = this.hooks.sleeping();
      for (const entry of this.stale) {
        const { item } = entry.house;
        if (!asleep && Math.hypot(at.x - item.x, at.z - item.z) < 45) continue;
        this.refresh(entry);
        this.stale.delete(entry);
        break;
      }
    }
    if ((this.check -= dt) > 0) return;
    this.check = 3;
    // ko'ngil qo'ygan qiz haqida bir marta xabar
    for (const entry of this.social.houses)
      for (const c of entry.family ?? []) {
        const rel = this.social.rel[c.id];
        if (!rel || rel.f < 60 || rel.sovchi || !eligible(this.n, c.id)) continue;
        rel.sovchi = true;
        this.social.save();
        this.hooks.toast(`${c.name} sizga ko‘ngil qo‘yibdi. Ota-onasiga sovchi bo‘lib boring (E).`, 8);
      }
  }

  /** Yaqindagi odamga nisbatan: sovchilik mumkinmi. */
  nearby(c) {
    if (!c?.entry || c.entry.id === "uyim" || c.child) return null;
    const family = c.entry.family ?? [];
    const bride = family.find((m) => eligible(this.n, m.id) && (this.social.rel[m.id]?.f ?? 0) >= 60 && (m === c || c.kin === "ota" || c.kin === "ona"));
    if (!bride) return null;
    return [`E — ${bride.name}ning qo‘lini so‘rash · T — gaplashish`, () => this.ask(c.entry, bride)];
  }

  /** To'y shartlari oynasi. */
  ask(entry, bride) {
    this.ui.show(`Sovchilik: ${bride.name}`, () => {
      const rel = (c) => this.social.rel[c.id]?.f ?? 0;
      const elders = (entry.family ?? []).filter((m) => m !== bride && (m.kin === "ota" || m.kin === "ona" || m.elder));
      const days = this.social.rel[bride.id]?.days ?? 0;
      const terms = [
        [`${bride.name} rozi`, rel(bride) >= 60, `do‘stlik ${Math.round(rel(bride))}/60`],
        ["Kamida 3 kun gaplashgansiz", days >= 3, `${Math.min(days, 3)}/3 kun`],
        ["Ota-onasi rozi", elders.some((m) => rel(m) >= 20), "ota yoki onasi bilan do‘stlashing (20)"],
        ["To‘yga pul", this.life.money >= WEDDING, `${som(this.life.money)} / ${som(WEDDING)}`],
      ];
      const ready = terms.every(([, ok]) => ok);
      const out = [el("p", "note", `${bride.name}, ${bride.age} yosh. To‘ydan keyin kelin sizning hovlingizda yashaydi.`)];
      for (const [label, ok, detail] of terms) out.push(this.ui.row(`${ok ? "✓" : "✗"} ${label}`, detail));
      out.push(this.ui.row("To‘y", ready ? "Karnay-surnay, osh va nikoh" : "Shartlar to‘lmagan", "To‘y qilish", ready, () => this.wed(entry, bride)));
      return out;
    });
  }

  wed(entry, bride) {
    if (this.life.money < WEDDING || !marryPlayer(this.n, bride.id)) return;
    this.life.money -= WEDDING;
    this.life.toy = this.life.wedding = this.life.day;
    this.life.toyText = `Bugun to‘yingiz! ${bride.name} bilan turmush qurdingiz. Hamma maydonga!`;
    this.ui.close();
    this.openHome();
    this.refresh(entry);
    if (this.home) this.refresh(this.home);
    this.hooks.toast(this.life.toyText, 8);
    this.hooks.changed();
  }

  /** Nasl daftari: aholi, oilangiz, so'nggi voqealar va vaqt tezligi. */
  book() {
    this.ui.show("Nasl daftari", () => {
      const n = this.n, s = summary(n);
      const out = [el("p", "note", `${s.year + 1}-yil. Mahallada ${s.people} kishi (xonadonlarda). Shu paytgacha: ${s.born} farzand, ${s.wed} to‘y, ${s.died} vafot.`)];
      out.push(el("h3", "", "Oilangiz"));
      const mine = roster(n, "uyim");
      const gone = n.player.children.map((id) => n.people[id]).filter((p) => p && p.house !== "uyim" && p.died === undefined);
      if (!mine.length && !gone.length) out.push(el("p", "note", "Hali uylanmagansiz. Yoqtirgan qiz bilan do‘stlashib, ota-onasiga sovchi boring."));
      for (const m of mine) out.push(this.ui.row(m.name, `${m.kin} · ${m.age} yosh · ${m.stage}${parents(n, m.id).length && m.kin !== "xotin" ? ` · ota-onasi: ${parents(n, m.id).join(" va ")}` : ""}`));
      for (const p of gone) out.push(this.ui.row(p.name, `farzandingiz · ${ageOf(n, p)} yosh · o‘z oilasida`));
      out.push(el("h3", "", "Vaqt tezligi: bir yil necha o‘yin kuni"));
      const speeds = el("div", "choices");
      for (const k of SPEEDS) {
        const b = el("button", k === n.speed ? "" : "ghost", `${k} kun`);
        b.type = "button";
        b.setAttribute("aria-pressed", k === n.speed);
        b.addEventListener("click", () => { n.speed = k; this.hooks.changed(); this.ui.refresh(); });
        speeds.append(b);
      }
      out.push(speeds, el("p", "note", "Bir o‘yin kuni — 12 daqiqa. Uxlasangiz kun tezroq o‘tadi."));
      out.push(el("h3", "", "So‘nggi voqealar"));
      for (const item of n.log.slice(-12).reverse()) out.push(el("p", "note", `${item.year + 1}-yil: ${item.text}`));
      if (!n.log.length) out.push(el("p", "note", "Hali yil o‘tmadi."));
      return out;
    });
  }
}
