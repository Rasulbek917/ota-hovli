// Birga o'ynash (brauzer tomoni): boshqa o'yinchilarni ko'rsatadi va o'z holatimizni serverga yuboradi.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero } from "./actors.js";

const SHADES = [0x2f6b3a, 0x7a2f2f, 0x6a4f9a, 0x9a7a2a, 0x2a6a7a, 0x8a3a6a, 0x5a5a5a];
const myId = Math.random().toString(36).slice(2, 12).padEnd(8, "0");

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
  /** state() - o'z holatim; hooks: toast(matn, s), hurt(zarar, x, z) */
  constructor(scene, model, state, hooks) {
    Object.assign(this, { scene, model, state, hooks });
    this.others = new Map();
    this.hits = [];
    this.wait = 1;
    this.busy = false;
  }

  get count() { return this.others.size; }

  update(dt) {
    for (const o of this.others.values()) this.move(o, dt);
    if ((this.wait -= dt) > 0 || this.busy) return;
    // yolg'iz o'ynayotganda kamdan-kam so'raydi, birov kelsa tezlashadi
    this.wait = this.others.size ? 0.1 : 1.5;
    this.send();
  }

  async send() {
    this.busy = true;
    try {
      const res = await fetch("/api/tarmoq", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: myId, ...this.state(), hits: this.hits.splice(0) }),
      });
      if (!res.ok) throw new Error(String(res.status));
      this.receive(await res.json());
    } catch {
      // server yo'q (masalan ilova kompyutersiz): birozdan keyin yana urinadi
      this.wait = 15;
      this.clear();
    }
    this.busy = false;
  }

  receive({ players = [], hits = [] }) {
    const here = new Set(players.map((p) => p.id));
    for (const p of players) {
      let o = this.others.get(p.id);
      if (!o) {
        const n = [...p.id].reduce((a, c) => a + c.charCodeAt(0), 0);
        const body = new Hero(clone(this.model), SHADES[n % SHADES.length], true);
        body.root.add(label(p.name));
        body.root.position.set(p.x, p.y, p.z);
        this.scene.add(body.root);
        this.others.set(p.id, (o = { id: p.id, body, to: p }));
        this.hooks.toast(`${p.name} o‘yinga qo‘shildi.`, 5);
      }
      o.to = p;
    }
    for (const [id, o] of this.others) {
      if (here.has(id)) continue;
      this.remove(id, o);
      this.hooks.toast(`${o.to.name} o‘yindan chiqdi.`, 4);
    }
    for (const hit of hits) {
      this.hooks.toast(`${hit.from} sizni ${hit.power > 1 ? "asbob bilan " : ""}urdi!`, 3);
      this.hooks.hurt(hit.power > 1 ? 14 : 7, hit.x, hit.z);
    }
  }

  move(o, dt) {
    const { body, to } = o, p = body.root.position, k = Math.min(1, dt * 10);
    // juda uzoqlashib ketgan bo'lsa (otda, qayta boshlaganda) sakrab o'tadi
    if (Math.hypot(to.x - p.x, to.z - p.z) > 8) p.set(to.x, to.y, to.z);
    else p.set(p.x + (to.x - p.x) * k, p.y + (to.y - p.y) * k, p.z + (to.z - p.z) * k);
    body.root.rotation.y += Math.atan2(Math.sin(to.r - body.root.rotation.y), Math.cos(to.r - body.root.rotation.y)) * k;
    if (to.a) body.work(to.a, to.t);
    else if (to.s === "lie") body.lie(dt, 1);
    else if (to.s === "sit") body.sit(dt, true, 1);
    else body.animate(dt, to.v);
  }

  /** Oldimda, qo'l yetadigan joydagi o'yinchi. */
  target(pos, yaw) {
    for (const o of this.others.values()) {
      const p = o.body.root.position, d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d < 1.45 && ((p.x - pos.x) * Math.sin(yaw) + (p.z - pos.z) * Math.cos(yaw)) / (d || 1) > 0.35) return o;
    }
    return null;
  }

  hit(o, power) {
    this.hits.push({ to: o.id, power });
    this.wait = 0;
  }

  remove(id, o) {
    o.body.root.removeFromParent();
    this.others.delete(id);
  }

  clear() {
    for (const [id, o] of this.others) this.remove(id, o);
  }
}
