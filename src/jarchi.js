// Jarchi: rais aytgan xabarni qishloq ko'chalarida "Odamlar, odamlar!" deb baqirib yuradi.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero } from "./actors.js";
import { height } from "./layout.js";
import { clay } from "./world.js";

const START = { x: -10.4, z: 37.4 }; // rais yonida
const ROUTE = [{ x: -8, z: 24 }, { x: 14, z: 24 }, { x: 31, z: 40 }, { x: 45, z: 46 }, { x: 12, z: 37 }, { x: -30, z: 24 }, { x: -12, z: 46 }];
const CALL = "Odamlar, hoy odamlar! Eshitmadim demanglar!";

export class Jarchi {
  /** hooks: toast(matn, s) */
  constructor({ scene, social, people, work, events, hooks }) {
    Object.assign(this, { social, work, events, hooks });
    this.queue = [];
    this.job = null;
    const body = new Hero(clone(social.models.qishloqi), 0x6a2b22, true);
    if (people.hats?.salla) body.wear(people.hats.salla);
    body.animate(0, 0);
    // bo'yniga osilgan nog'ora
    const drum = new THREE.Group();
    const part = (geometry, color, y) => {
      const m = new THREE.Mesh(geometry, clay(color));
      m.position.y = y;
      m.castShadow = true;
      drum.add(m);
    };
    part(new THREE.CylinderGeometry(0.19, 0.14, 0.2, 18), 0x7a4a26, 0);
    part(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 18), 0xe8d9b5, 0.11);
    drum.position.set(0, 0.98, 0.27);
    drum.rotation.x = 0.35;
    body.root.add(drum);
    body.root.visible = false;
    scene.add(body.root);
    this.person = social.character("jarchi", { body, name: "Jarchi Toshmat", female: false, indoors: false, puppet: true, role: "mahalla jarchisisan: rais aytgan xabarni baland ovozda e’lon qilasan" });
  }

  /** Rais xabar beradi: jarchi uning yonidan boshlab ko'chalarni aylanadi. */
  announce(text) {
    if (this.job) return void (this.queue.length < 2 && this.queue.push(text));
    const p = this.person.body.root.position;
    p.set(START.x, height(START.x, START.z), START.z);
    this.person.path = null;
    this.job = { text, stop: 0, wait: 2.5, said: 0, t: 0 };
    if (!this.social.extra.includes(this.person)) this.social.extra.push(this.person);
  }

  finish() {
    this.job = null;
    this.person.body.root.visible = false;
    const i = this.social.extra.indexOf(this.person);
    if (i >= 0) this.social.extra.splice(i, 1);
    if (this.queue.length) this.announce(this.queue.shift());
  }

  update(dt, player) {
    const job = this.job;
    if (!job) return;
    const c = this.person, body = c.body, p = body.root.position;
    const near = Math.hypot(p.x - player.x, p.z - player.z);
    body.root.visible = near < 100;
    c.speed = 0;
    job.t += dt;
    if (job.t > 150) return this.finish();
    if (job.wait > 0) {
      job.wait -= dt;
      body.root.rotation.y = near < 14 ? Math.atan2(player.x - p.x, player.z - p.z) : body.root.rotation.y;
      // nog'ora chaladi, keyin baqiradi
      if (job.wait > 1.6) return body.work("qarsak", (job.t * 0.5) % 1);
      if (!job.shouted) {
        job.shouted = true;
        const line = `${CALL} ${job.text}`;
        // ovoz limitini tejash: faqat yaqinda bo'lsangiz va ikki martagacha ovoz chiqaradi
        const voiced = near < 30 && job.said < 2;
        if (voiced) job.said++;
        this.social.shout(c, line, "gazabda", voiced, voiced);
        if (job.stop === 0 && !voiced) this.hooks.toast(`Jarchi: ${job.text}`, 7);
      }
      return c.gesture > 0 ? (c.gesture -= dt, body.work("jahl", (job.t % 0.7) / 0.7)) : body.animate(dt, 0);
    }
    const goal = ROUTE[job.stop];
    if (!goal) return this.finish();
    if (this.work.go(c, goal.x, goal.z, dt, 1.5, 0.4)) {
      job.stop++;
      job.wait = 4.5;
      job.shouted = false;
      c.path = null;
      return;
    }
    body.animate(dt, c.speed);
  }
}
