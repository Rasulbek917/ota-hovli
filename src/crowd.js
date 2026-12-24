// Kimdir hushidan ketsa odamlar yig'iladi, "nima bo'ldi?" deb so'raydi va turg'azadi.
import * as talk from "./talk.js";

const CANNED = {
  player: ["Voy, nima bo‘ldi bu yigitga?!", "Suv olib kelinglar, suv!", "Ko‘zingni och, uka, eshityapsanmi?", "Kim urdi buni? Uyat emasmi!", "Sekin, sekin turg‘azinglar.", "Xayriyat, o‘ziga keldi."],
  quarrel: ["Nima gap o‘zi, nega baqirasiz?", "Sekin-sekin, qo‘shnilar!", "Uyat bo‘ladi, tinchlaninglar!", "Nima qilib qo‘ydi bu yigit?", "Gaplashib olinglar, urishmanglar!"],
  npc: ["Nima bo‘ldi bu yerda?!", "Voy, yiqilib qolibdi-ku!", "Suv sepinglar yuziga!", "Kim qildi bu ishni?", "Posbonga xabar beringlar!", "Sekin turg‘azinglar, boshini ko‘taring."],
};

export class Crowd {
  constructor(social, work) {
    Object.assign(this, { social, work, scene: null });
    this.members = [];
  }

  get active() { return this.members.length > 0; }

  /** center: yiqilgan joy; victim: yiqilgan odam (null - o'yinchi). */
  start(center, victim, note, onDone, quarrel = false) {
    this.end();
    const { social, work } = this;
    const house = social.doors.roomAt(center)?.house ?? null;
    const near = social.all()
      .filter((c) => c !== victim && !c.child && !c.officer && !c.sirdosh && c.mode === "tinch" && c.body.root.visible)
      .filter((c) => (house ? c.house === house || !c.house : !c.indoors))
      .map((c) => ({ c, d: Math.hypot(c.body.root.position.x - center.x, c.body.root.position.z - center.z) }))
      .filter((e) => e.d < 40)
      .sort((a, b) => a.d - b.d)
      .slice(0, 6);
    Object.assign(this, { center: { ...center }, victim, note, onDone, quarrel, t: 0, helped: 0, line: 0, wait: 0, lines: null });
    this.members = near.map(({ c }, i) => {
      const angle = (i / Math.max(1, near.length)) * Math.PI * 2 + 0.5, r = i ? (house ? 1.1 : 1.6) : 0.75;
      let x = center.x + Math.sin(angle) * r, z = center.z + Math.cos(angle) * r;
      if (!house && !work.nav.free(x, z)) { x = center.x + Math.sin(angle) * 0.7; z = center.z + Math.cos(angle) * 0.7; }
      c.back = c.house ? null : { ...c.body.root.position, yaw: c.body.root.rotation.y };
      Object.assign(c, { mode: "olomon", path: null, entering: false, asleep: false, chore: null, helper: i === 0 && !quarrel, arrived: false });
      c.ring = { x, y: center.y, z, inside: !!house, house };
      work.hold(c);
      return c;
    });
  }

  /** social.act chaqiradi: bitta odamning kadri. */
  act(c, dt) {
    const root = c.body.root, p = root.position;
    c.arrived = this.work.moveTo(c, c.ring, dt, 3.2) || Math.hypot(c.ring.x - p.x, c.ring.z - p.z) < 0.25;
    if (!c.arrived) return c.body.animate(dt, c.speed / (c.scale ?? 1));
    root.rotation.y = Math.atan2(this.center.x - p.x, this.center.z - p.z);
    if (c.helper) c.body.squat(0.25, 1);
    else if (c.gesture > 0) c.body.work("jahl", (c.gesture % 0.7) / 0.7);
    else c.body.animate(dt, 0);
  }

  async write() {
    const kind = this.quarrel ? "quarrel" : this.victim ? "npc" : "player";
    this.lines = [];
    const fallback = () => this.members.slice(0, 5).map((c, i) => ({ who: c, text: CANNED[kind][i % CANNED[kind].length] }));
    try {
      if (!(await talk.refresh()).ai) throw new Error("yoq");
      const names = this.members.map((c) => c.name);
      const answer = await talk.reply(
        `O‘zbek qishlog‘ida ${this.quarrel ? "janjal chiqdi" : "odam hushidan ketdi"} va odamlar yig‘ildi. Vaziyat: ${this.note}. Yig‘ilganlar: ${names.join(", ")}. Har biri haqiqiy odamdek qisqa, hayajonli bitta gap aytsin (lotin yozuvida). Javob faqat JSON: {"gaplar": [{"kim": "ism", "gap": "..."}]}`,
        [{ role: "user", content: "Gaplarni yoz." }],
      );
      const data = JSON.parse(/\{[\s\S]*\}/.exec(answer)[0]);
      const lines = data.gaplar.map((g) => ({ who: this.members.find((c) => c.name === g.kim), text: String(g.gap).slice(0, 160) })).filter((g) => g.who);
      this.lines = lines.length ? lines : fallback();
    } catch {
      this.lines = fallback();
    }
  }

  update(dt) {
    if (!this.active) return;
    this.t += dt;
    if (this.members.some((c) => c.helper && c.arrived)) this.helped += dt;
    if (!this.lines && this.members.some((c) => c.arrived)) this.write();
    if (this.lines?.length > this.line && (this.wait -= dt) <= 0) {
      const { who, text } = this.lines[this.line];
      // ovoz kreditini tejash: faqat birinchi ikki gap ovoz chiqarib aytiladi
      if (who.mode === "olomon") this.social.shout(who, text, "xafa", this.line < 2);
      this.line++;
      this.wait = 2.4;
    }
    // o'yinchini turg'azib qo'yishgach tarqaladi
    if (this.t > 24 || (!this.victim && this.helped > 9)) this.end();
  }

  end() {
    const done = this.onDone;
    this.onDone = null;
    for (const c of this.members) {
      if (c.mode !== "olomon") continue;
      c.mode = "tinch";
      c.path = null;
      if (c.house) c.slot = undefined;
      else if (c.back) {
        this.work.assign(c, ["uyga"]);
        c.pause = 0;
      }
    }
    this.members = [];
    done?.();
  }
}
