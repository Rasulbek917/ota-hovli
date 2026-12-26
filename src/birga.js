// Birga o'ynash (brauzer tomoni): boshqa o'yinchilarni ko'rsatadi va o'z holatimizni yuboradi.
// Ikki yo'l bor: bitta Wi-Fi'da o'yin serveri orqali, uzoqda esa xona kodi bilan (aloqa.js).
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero, Horse } from "./actors.js";
import { Room } from "./aloqa.js";

const SHADES = [0x2f6b3a, 0x7a2f2f, 0x6a4f9a, 0x9a7a2a, 0x2a6a7a, 0x8a3a6a, 0x5a5a5a];
const myId = Math.random().toString(36).slice(2, 12).padEnd(8, "0");
const MAX = 8, GONE = 8000, SEAT = 0.73; // SEAT - egar balandligi (riding.js dagidek)

const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0);
const word = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, "").slice(0, max) : "");
/** Tarmoqdan kelgan holat tekshiriladi: faqat kerakli maydonlar olinadi. */
const clean = (d) => ({
  id: word(d.id, 24), name: word(d.name, 24) || "Mehmon",
  x: num(d.x, -1000, 1000), y: num(d.y, -50, 200), z: num(d.z, -1000, 1000),
  r: num(d.r, -100, 100), v: num(d.v, 0, 20), t: num(d.t, 0, 1),
  a: word(d.a, 12), s: word(d.s, 8),
  // urushga rozilik va do'stning jangchilari: [uid, tur, x, z, burilish, sog'liq %, zarba]
  w: d.w === 1 ? 1 : 0,
  u: (Array.isArray(d.u) ? d.u : []).slice(0, 32).filter(Array.isArray).map((a) => [
    num(a[0], 1, 1e9), Math.round(num(a[1], 0, 8)), num(a[2], -1000, 1000), num(a[3], -1000, 1000), num(a[4], -100, 100), num(a[5], 0, 100), num(a[6], 0, 1),
  ]),
});
/** Jangchi zarbasi yoki to'lov. */
const blow = (d) => ({ n: num(d.n, -1, 1e9), d: num(d.d, 0, 60), pay: num(d.pay, 0, 5e6), why: num(d.why, 0, 2) });

/** Boshi ustidagi ism yozuvi. */
function label(text) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 256, height: 64 });
  const g = canvas.getContext("2d");
  g.font = "700 34px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 7;
  g.strokeStyle = "#16181acc";
  g.strokeText(text, 128, 32, 248);
  g.fillStyle = "#fff";
  g.fillText(text, 128, 32, 248);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false }));
  sprite.scale.set(1.5, 0.375, 1);
  sprite.position.y = 2.1;
  return sprite;
}

export class Birga {
  /** models - {qishloqi, ot}; state() - o'z holatim; hooks: toast(matn, s), hurt(zarar, x, z), said(body, matn), changed(), blow(id, zarba) */
  constructor(scene, models, state, hooks) {
    Object.assign(this, { scene, models, state, hooks });
    this.others = new Map();
    this.hits = [];
    this.wait = 1;
    this.busy = false;
    this.room = null;
    this.status = "";
    this.mine = null; // oxirgi yuborilgan holatim
    this.sent = 0;
    // menyu ochiq yoki oyna orqada bo'lsa ham do'st meni "chiqib ketdi" deb o'ylamasin
    setInterval(() => this.beat(), 2000);
    addEventListener("pagehide", () => this.room?.send({ k: "bye", id: myId }));
  }

  get count() { return this.others.size; }
  get code() { return this.room?.code ?? null; }
  get connected() { return !!this.room?.ready; }

  // ---------------------------------------------------------------- xona (uzoqdagi do'st)
  join(code) {
    this.leave();
    this.room = new Room(code, {
      message: (data) => this.heard(data),
      status: (status) => {
        const was = this.status;
        this.status = status;
        if (status === "ulandi") this.hooks.toast(`Xona ochiq: ${code}. Do‘stingiz shu kod bilan kiradi.`, 6);
        else if (status === "uzildi" && was === "ulandi") this.hooks.toast("Do‘st bilan aloqa uzildi, qayta ulanmoqda…", 4);
        this.hooks.changed();
      },
    });
    this.clear();
    this.room.open().catch(() => this.hooks.toast("Ulanib bo‘lmadi.", 4));
  }

  leave() {
    if (!this.room) return;
    this.room.send({ k: "bye", id: myId });
    const room = this.room;
    this.room = null;
    setTimeout(() => room.close(), 200);
    this.status = "";
    this.clear();
    this.hooks.changed();
  }

  heard(data) {
    const id = word(data.id, 24);
    if (!/^[a-z0-9]{6,24}$/.test(id) || id === myId) return;
    if (data.k === "s") {
      const known = this.others.has(id);
      this.meet(clean(data));
      // yangi kelgan darrov meni ko'rsin
      if (!known) this.beat(true);
    } else if (data.k === "bye") this.gone(id);
    else if (data.k === "h" && data.to === myId && data.n !== undefined) this.hooks.blow?.(id, blow(data));
    else if (data.k === "h" && data.to === myId) {
      const from = this.others.get(id)?.to, me = this.mine;
      if (from && me && Math.hypot(from.x - me.x, from.z - me.z) <= 3) this.struck({ from: from.name, power: data.power === 2 ? 2 : 1, x: from.x, z: from.z });
    } else if (data.k === "c") {
      const o = this.others.get(id), text = word(data.text, 160);
      if (!o || !text) return;
      this.hooks.said(o.body, text);
      this.hooks.toast(`${o.to.name}: ${text}`, 6);
    }
  }

  /** Do'stga yozma xabar. */
  say(text) {
    const line = word(text, 160).trim();
    if (line && this.room) this.room.send({ k: "c", id: myId, text: line });
    return line;
  }

  /** Vaqti-vaqti bilan "men shu yerdaman" va uzoq jim turganlarni o'chirish. */
  beat(now = false) {
    for (const [id, o] of this.others) if (this.room && performance.now() - o.seen > GONE) this.gone(id);
    if (this.room && this.mine && (now || performance.now() - this.sent > 1500)) this.publish();
  }

  publish() {
    this.sent = performance.now();
    this.room.send({ k: "s", id: myId, ...this.mine });
  }

  // ---------------------------------------------------------------- har kadr
  update(dt) {
    for (const o of this.others.values()) this.move(o, dt);
    if ((this.wait -= dt) > 0 || this.busy) return;
    if (this.room) {
      // yolg'iz bo'lsa kamdan-kam, do'st yonida bo'lsa sekundiga 8 marta
      this.wait = this.others.size ? 0.125 : 1;
      this.mine = this.state();
      this.publish();
      for (const hit of this.hits.splice(0)) this.room.send({ k: "h", id: myId, ...hit });
      return;
    }
    this.wait = this.others.size ? 0.1 : 1.5;
    this.mine = this.state();
    this.send();
  }

  /** Bitta Wi-Fi: o'yin serveri orqali. */
  async send() {
    this.busy = true;
    try {
      const res = await fetch("/api/tarmoq", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: myId, ...this.mine, hits: this.hits.splice(0) }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const { players = [], hits = [] } = await res.json();
      if (!this.room) {
        for (const p of players) this.meet(clean(p));
        const here = new Set(players.map((p) => p.id));
        for (const id of this.others.keys()) if (!here.has(id)) this.gone(id);
        for (const hit of hits) this.struck(hit);
      }
    } catch {
      // server yo'q (masalan sayt yoki ilova): birozdan keyin yana urinadi
      this.wait = 15;
      if (!this.room) this.clear();
    }
    this.busy = false;
  }

  struck(hit) {
    if (hit.n !== undefined) return this.hooks.blow?.(word(hit.id, 24), blow(hit));
    this.hooks.toast(`${hit.from} sizni ${hit.power > 1 ? "asbob bilan " : ""}urdi!`, 3);
    this.hooks.hurt(hit.power > 1 ? 14 : 7, hit.x, hit.z);
  }

  /** Boshqa o'yinchining yangi holati. */
  meet(p) {
    let o = this.others.get(p.id);
    if (!o) {
      if (this.others.size >= MAX) return;
      const n = [...p.id].reduce((a, c) => a + c.charCodeAt(0), 0);
      const body = new Hero(clone(this.models.qishloqi), SHADES[n % SHADES.length], true);
      const tag = label(p.name);
      body.root.add(tag);
      body.root.position.set(p.x, p.y, p.z);
      this.scene.add(body.root);
      this.others.set(p.id, (o = { body, tag, to: p, seen: 0, horse: null }));
      this.hooks.toast(`${p.name} o‘yinga qo‘shildi.`, 5);
      this.hooks.changed();
    }
    o.to = p;
    o.seen = performance.now();
  }

  move(o, dt) {
    const { body, to } = o, mounted = to.s === "ot";
    if (mounted && !o.horse) {
      o.horse = new Horse(clone(this.models.ot), true);
      o.horse.root.position.set(to.x, to.y, to.z);
      this.scene.add(o.horse.root);
    } else if (!mounted && o.horse) {
      o.horse.root.removeFromParent();
      o.horse = null;
    }
    const mover = o.horse?.root ?? body.root, p = mover.position, k = Math.min(1, dt * 10);
    // juda uzoqlashib ketgan bo'lsa (yoniga o'tganda, qayta boshlaganda) sakrab o'tadi
    if (Math.hypot(to.x - p.x, to.z - p.z) > 8) p.set(to.x, to.y, to.z);
    else p.set(p.x + (to.x - p.x) * k, p.y + (to.y - p.y) * k, p.z + (to.z - p.z) * k);
    const turn = Math.atan2(Math.sin(to.r - mover.rotation.y), Math.cos(to.r - mover.rotation.y)) * k;
    if (o.horse) {
      mover.rotation.y += turn;
      o.horse.animate(dt, to.v);
      body.ride(to.v, o.horse.phase, o.horse.gait, 0);
      const seat = (o.seat ??= new THREE.Vector3()), q = (o.quat ??= new THREE.Quaternion());
      o.horse.seat(seat, q, body.hipHeight + SEAT);
      body.root.position.copy(seat).sub(new THREE.Vector3(0, body.hipHeight, 0).applyQuaternion(q));
      body.root.quaternion.copy(q);
      return;
    }
    body.root.rotation.set(0, body.root.rotation.y + turn, 0);
    if (to.a) body.work(to.a, to.t);
    else if (to.s === "lie") body.lie(dt, 1);
    else if (to.s === "sit") body.sit(dt, true, 1);
    else body.animate(dt, to.v);
  }

  /** Oldimda, qo'l yetadigan joydagi o'yinchi. */
  target(pos, yaw) {
    for (const [id, o] of this.others) {
      const p = o.body.root.position, d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d < 1.45 && ((p.x - pos.x) * Math.sin(yaw) + (p.z - pos.z) * Math.cos(yaw)) / (d || 1) > 0.35) return { id, ...o };
    }
    return null;
  }

  hit(o, power) {
    this.hits.push({ to: o.id, power });
    this.wait = 0;
  }

  /** Xaritada va "yoniga borish" uchun: do'stlarning joyi. */
  friends() {
    return [...this.others.values()].map((o) => o.to);
  }

  gone(id) {
    const o = this.others.get(id);
    if (!o) return;
    this.remove(id, o);
    this.hooks.toast(`${o.to.name} o‘yindan chiqdi.`, 4);
    this.hooks.changed();
  }

  remove(id, o) {
    o.body.root.removeFromParent();
    o.horse?.root.removeFromParent();
    o.tag.material.map.dispose();
    o.tag.material.dispose();
    this.others.delete(id);
  }

  clear() {
    for (const [id, o] of this.others) this.remove(id, o);
  }
}
