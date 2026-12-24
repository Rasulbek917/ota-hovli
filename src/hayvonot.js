// Uy itlari, tovuqlar turmushi va yovvoyi hayvonlar (ayiq, bo'ri, tulki, jayron, quyon).
import * as THREE from "three";
import { height, noise, LIMIT, HOME } from "./layout.js";
import { rig } from "./legs.js";
import { clay } from "./world.js";
import { paint } from "./material.js";
import { add, bump } from "./life.js";

export const WILD = {
  // sezish: odamni necha metrdan payqaydi (pusib yurganda yarmi). joy: aylanadigan radius
  ayiq: { name: "Ayiq", speed: 0.9, run: 5.2, radius: 0.75, sense: 26, joy: 45, hp: 4, protected: true, meat: 60, pelt: 400000 },
  bori: { name: "Bo‘ri", speed: 1.3, run: 6.4, radius: 0.45, sense: 34, joy: 60, hp: 2, meat: 0, pelt: 180000 },
  tulki: { name: "Tulki", speed: 1, run: 6, radius: 0.3, sense: 20, joy: 35, hp: 1, meat: 0, pelt: 120000 },
  jayron: { name: "Jayron", speed: 0.9, run: 9, radius: 0.35, sense: 38, joy: 40, hp: 1, protected: true, meat: 18, pelt: 90000 },
  quyon: { name: "Quyon", speed: 0.8, run: 5.5, radius: 0.18, sense: 11, joy: 14, hp: 1, meat: 2, pelt: 0 },
};
const DOG = { radius: 0.35, walk: 0.9, run: 4.6 };
const DOG_NAMES = ["Olapar", "Bo‘ribosar", "Qoplon", "Sirtlon", "Arslon", "Tuman", "Malla", "Qorabosh"];
export const EGGS = { x: -6.4, z: -12.6 };
export const TROUGH = { x: -2.6, z: -12.4 };

const rand = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angle = (d) => Math.atan2(Math.sin(d), Math.cos(d));
// modellar +X tomonga qaragan
const headingTo = (from, x, z) => Math.atan2(-(z - from.z), x - from.x);

/** Tog' etagi va chekka cho'llardagi yashash joylari (tasodif urug'i doimiy). */
function territories() {
  let seed = 977;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const find = (ok, near) => {
    for (let n = 0; n < 4000; n++) {
      const a = near ? near[0] + (rnd() - 0.5) * near[2] : rnd() * Math.PI * 2;
      const r = near ? near[1] + (rnd() - 0.5) * 60 : 330 + rnd() * 190;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (Math.abs(x) < LIMIT - 20 && Math.abs(z) < LIMIT - 20 && ok(x, z, height(x, z))) return { x, z };
    }
    return { x: 0, z: -400 };
  };
  const slope = (x, z, h) => h > 4 && h < 38;
  const flat = (x, z, h) => h < 1.5 && noise(x / 30, z / 30) > 0.3;
  const out = [];
  const group = (kind, centre, n, spread) => {
    for (let i = 0; i < n; i++) out.push({ kind, x: centre.x + (rnd() - 0.5) * spread, z: centre.z + (rnd() - 0.5) * spread, home: centre, pack: centre });
  };
  // a: shimol = PI, sharq = PI/2, g'arb = -PI/2
  for (const [a, r] of [[Math.PI * 0.92, 445], [-Math.PI * 0.72, 450], [Math.PI * 0.3, 455]]) group("ayiq", find(slope, [a, r, 0.4]), 1, 4);
  for (const [a, r] of [[Math.PI * 1.12, 410], [-Math.PI * 0.35, 430]]) group("bori", find((x, z, h) => h < 25, [a, r, 0.3]), 3, 14);
  for (const [a, r] of [[Math.PI, 372], [Math.PI * 0.75, 368], [-Math.PI * 0.55, 378]]) group("jayron", find(flat, [a, r, 0.3]), 4, 18);
  for (const [a, r] of [[-Math.PI * 0.62, 368], [Math.PI * 1.05, 355], [Math.PI * 0.62, 372], [-Math.PI * 0.12, 368]]) group("tulki", find((x, z, h) => h < 8, [a, r, 0.4]), 1, 4);
  for (let i = 0; i < 6; i++) group("quyon", find((x, z, h) => h < 3, [rnd() * Math.PI * 2, 366, 1]), 2, 10);
  return out;
}

export class Wildlife {
  /**
   * hooks: toast(matn, s), hurt(zarar, x, z), sneaking() - pusib yuribdimi, mounted(),
   * yaw() - kamera yo'nalishi, friendly(entry) - uy egasi siz bilan do'stmi.
   */
  constructor({ scene, models, grid, physics, life, social, herd, sounds, hooks }) {
    Object.assign(this, { scene, models, grid, physics, life, social, herd, sounds, hooks });
    this.material = {};
    this.gunshot = null;
    this.buildCoop();
    life.wild ??= {}; // o'ldirilgan hayvon qaytadan paydo bo'ladigan kun
    this.wild = territories().map((spot, i) => {
      const spec = WILD[spot.kind];
      const a = {
        ...spot, id: `${spot.kind}${i}`, spec, model: this.model(spot.kind), mode: "kez", t: rand(0, 20), wait: rand(0, 6),
        target: null, hp: spec.hp, voice: rand(8, 40), bite: 0, bold: Math.random() < 0.5,
      };
      a.model.position.set(a.x, height(a.x, a.z), a.z);
      a.model.rotation.y = rand(0, 6.28);
      a.model.visible = false;
      physics.actor([[0.25 * spec.radius, 0, spec.radius * 0.6], [-0.4 * spec.radius, 0, spec.radius * 0.6]], 1, () => (a.model.visible && spec.radius > 0.25 && a.mode !== "olik" ? a.model : null), true);
      return a;
    });
    this.dogs = [];
    this.spawnDogs();
  }

  model(kind) {
    const model = this.models[kind].clone(true);
    const material = (this.material[kind] ??= clay());
    model.traverse((n) => { if (n.isMesh) { n.material = material; n.castShadow = true; n.receiveShadow = true; } });
    rig(model, kind);
    this.scene.add(model);
    return model;
  }

  // ---------------------------------------------------------------- uy itlari
  spawnDogs() {
    const own = (this.life.dog ??= { name: "Olapar", x: -3, z: -5, follow: false });
    const make = (data, home, range, name, mine, entry) => {
      const model = this.model("it");
      model.position.set(data.x, height(data.x, data.z), data.z);
      const dog = { model, home, range, name, mine, entry, mode: "tinch", t: rand(0, 9), wait: rand(0, 4), target: null, bark: 0, pitch: 0 };
      this.physics.actor([[0.12, 0, 0.2], [-0.2, 0, 0.2]], 0.8, () => (model.visible ? model : null), true);
      this.dogs.push(dog);
      return dog;
    };
    this.pet = make(own, { x: -3, z: -6 }, 6, own.name, true, null);
    // har uchinchi xonadonda hovli qo'riqchisi bor
    this.social.houses.forEach((entry, i) => {
      if (i % 3) return;
      const { item } = entry.house, fx = Math.sin(item.rot), fz = Math.cos(item.rot);
      let far = 6.5;
      while (far > 2.5 && this.grid.hit(item.x + fx * far + fz * 2, item.z + fz * far - fx * 2, 0.4, height(item.x, item.z)) !== null) far -= 0.5;
      const home = { x: item.x + fx * far + fz * 2, z: item.z + fz * far - fx * 2 };
      make(home, home, 3.5, DOG_NAMES[i % DOG_NAMES.length], false, entry);
    });
  }

  /** It hovlisi: begona shu doiraga kirsa huradi. */
  stranger(dog, player) {
    if (dog.mine) return false;
    const d = dist(player, dog.home);
    return d < 10 && !this.hooks.friendly(dog.entry) && Math.abs(player.y - height(player.x, player.z)) < 2;
  }

  moveDog(dog, dt, player, hour) {
    const p = dog.model.position;
    dog.model.visible = dist(p, player) < 70 || (dog.mine && this.life.dog.follow);
    if (!dog.model.visible) return;
    dog.t += dt;
    dog.bark -= dt;
    const d = dist(p, player), night = hour >= 22 || hour < 5.5;
    // yaqinda yirtqich bormi: it egasini va molni qo'riqlaydi
    const foe = this.wild.find((w) => w.model.visible && w.mode !== "olik" && (w.kind === "tulki" || w.kind === "bori") && dist(w.model.position, p) < 14);
    const intruder = this.stranger(dog, player);
    let go = null, speed = DOG.walk, face = null, lie = false;
    if (foe) {
      dog.mode = "quvadi";
      go = foe.model.position;
      speed = DOG.run;
      if (dog.bark <= 0) this.bark(dog, player, "it");
      if (dist(p, go) < 1.4) { go = null; foe.mode = "qoch"; foe.from = { x: p.x, z: p.z }; }
      if (foe.kind === "tulki") foe.mode = "qoch", foe.from = { x: p.x, z: p.z };
    } else if (intruder) {
      dog.mode = "huradi";
      face = player;
      const near = d < 4.5;
      if (dog.bark <= 0) {
        this.bark(dog, player, near && d < 2.5 ? "it_irillash" : "it");
        // tunda xurishdan uy egasi uyg'onadi
        if (night && d < 8) for (const c of dog.entry.family ?? []) if (!c.child) c.alert = Math.max(c.alert ?? 0, 25);
      }
      if (near && d > 1.3 && dist(player, dog.home) < 8) { go = player; speed = 1.6; }
    } else if (dog.mine && this.life.dog.follow) {
      dog.mode = "ergashadi";
      if (d > 40) p.set(player.x - 1.5, height(player.x, player.z), player.z - 1.5);
      else if (d > 2.2) { go = player; speed = d > 6 ? DOG.run : 1.8; }
      else face = player;
    } else if (dog.mine && d < 6 && !night) {
      dog.mode = "kutib";
      if (d > 1.6) { go = player; speed = 1.8; }
      else face = player;
      if (!dog.greeted && d < 3) { dog.greeted = true; this.bark(dog, player, "it_erkalanish"); }
    } else {
      dog.mode = "tinch";
      if (d > 12) dog.greeted = false;
      lie = night || (hour > 12 && hour < 14.5);
      if (!lie) {
        if (!dog.target && (dog.wait -= dt) <= 0) dog.target = { x: dog.home.x + rand(-dog.range, dog.range), z: dog.home.z + rand(-dog.range, dog.range) };
        go = dog.target;
        if (go && (dist(p, go) < 0.4 || (dog.wait += dt) > 8)) { dog.target = null; dog.wait = rand(3, 10); go = null; }
      } else if (dist(p, dog.home) > 0.8) { go = dog.home; lie = false; }
    }
    if (go) this.stepTo(dog.model, go.x, go.z, speed, DOG.radius, dt, player);
    else if (face) this.turn(dog.model, headingTo(p, face.x, face.z), dt * 6);
    if (dog.mine) Object.assign(this.life.dog, { x: +p.x.toFixed(1), z: +p.z.toFixed(1) });
    // yotish, hurganda bosh ko'tarish
    const want = lie && !go ? 1 : 0;
    dog.lie = (dog.lie ?? 0) + (want - (dog.lie ?? 0)) * Math.min(1, dt * 3);
    const jolt = dog.bark > 0.9 ? Math.sin((dog.bark - 0.9) * 14) * 0.12 : 0;
    p.y = height(p.x, p.z) - dog.lie * 0.3;
    dog.model.rotation.z = jolt;
  }

  bark(dog, player, kind) {
    dog.bark = kind === "it" ? rand(1.1, 2.4) : rand(3, 5);
    this.sounds.playAt(kind, dog.model.position, player, this.hooks.yaw(), 45);
  }

  /** Hayvonni (x, z) tomonga bir qadam yurgizadi. */
  stepTo(model, x, z, speed, radius, dt, player) {
    const p = model.position;
    const off = this.turn(model, headingTo(p, x, z), dt * (speed > 2 ? 7 : 3));
    if (Math.abs(off) > 1) return;
    const px = p.x, pz = p.z, step = Math.min(speed * dt, Math.hypot(x - p.x, z - p.z));
    p.x += Math.cos(model.rotation.y) * step;
    p.z -= Math.sin(model.rotation.y) * step;
    this.grid.collide(p, radius, height(p.x, p.z));
    p.x = THREE.MathUtils.clamp(p.x, -LIMIT, LIMIT);
    p.z = THREE.MathUtils.clamp(p.z, -LIMIT, LIMIT);
    // odam ustiga chiqib ketmaydi
    if (player && Math.hypot(p.x - player.x, p.z - player.z) < radius + 0.35 && Math.hypot(px - player.x, pz - player.z) >= Math.hypot(p.x - player.x, p.z - player.z)) { p.x = px; p.z = pz; }
    p.y = height(p.x, p.z) + Math.abs(Math.sin(performance.now() * 0.001 * speed * 6)) * (speed > 2.5 ? 0.06 : 0.015);
  }

  turn(model, want, max) {
    const d = angle(want - model.rotation.y);
    model.rotation.y += THREE.MathUtils.clamp(d, -max, max);
    return d;
  }

  // ---------------------------------------------------------------- yovvoyi hayvonlar
  /** Qayta tiklanish: ovlangan hayvon bir necha kundan keyin o'z hududida paydo bo'ladi. */
  revive(a) {
    if ((this.life.wild[a.id] ?? 0) > this.life.day) return false;
    delete this.life.wild[a.id];
    a.taken = false;
    a.mode = "kez";
    a.hp = a.spec.hp;
    a.model.rotation.x = 0;
    a.model.position.set(a.home.x, height(a.home.x, a.home.z), a.home.z);
    return true;
  }

  moveWild(a, dt, player, hour) {
    const p = a.model.position, spec = a.spec;
    const night = hour >= 20 || hour < 6;
    const d = dist(p, player);
    // ayiq qishda uyquga ketadi
    const winter = this.env?.().season === 3;
    a.model.visible = d < 170 && !(winter && a.kind === "ayiq" && a.mode !== "olik" && a.mode !== "hujum");
    if (a.mode === "olik") {
      if ((this.life.wild[a.id] ?? 0) <= this.life.day && d > 60) this.revive(a);
      else if (a.taken) a.model.visible = false; // o'lja olib ketilgan
      else if (a.model.rotation.x < 1.5) a.model.rotation.x = Math.min(1.5, a.model.rotation.x + dt * 3);
      return;
    }
    if (!a.model.visible) return;
    a.t += dt;
    const sense = spec.sense * (this.hooks.sneaking() ? 0.45 : this.hooks.mounted() ? 1.25 : 1);
    const noticed = d < sense && Math.abs(player.y - p.y) < 8;
    const shot = this.gunshot && this.gunshot.t > 0 && dist(p, this.gunshot) < 120;
    if (shot && a.mode !== "hujum") { a.mode = "qoch"; a.from = { x: this.gunshot.x, z: this.gunshot.z }; a.flee = 8; }

    if (a.mode !== "qoch" && a.mode !== "hujum" && noticed) {
      if (a.kind === "ayiq") {
        // yaqin borsa himoyalanadi, uzoqda ogohlantiradi
        if (d < 9 && !this.hooks.sneaking()) this.attack(a, player);
        else if (a.mode !== "kuzat") { a.mode = "kuzat"; a.warn = 0; }
      } else if (a.kind === "bori") {
        // kunduzi qochadi; tunda to'da bo'lib yaqinlashadi, yolg'iz va holsiz odamga tashlanadi
        // qishda ochlikdan tong va shomda ham jur'atli bo'ladi
        if ((night || (winter && (hour >= 17 || hour < 8))) && !this.hooks.mounted() && (a.bold || (this.life.health < 50) || d < 8)) this.attack(a, player);
        else if (!night && d < sense * 0.7) { a.mode = "qoch"; a.from = { x: player.x, z: player.z }; a.flee = 6; }
      } else if (d < sense * (a.kind === "quyon" ? 1 : 0.75)) {
        a.mode = "qoch";
        a.from = { x: player.x, z: player.z };
        a.flee = a.kind === "jayron" ? 7 : 4;
        // jayron podasi birga qochadi
        for (const b of this.wild) if (b !== a && b.pack === a.pack && b.mode !== "olik") Object.assign(b, { mode: "qoch", from: a.from, flee: a.flee });
      }
    }

    let go = null, speed = spec.speed, face = null, lower = 0, pitch = 0;
    if (a.mode === "qoch") {
      const from = a.from ?? player;
      a.flee -= dt;
      const dx = p.x - from.x, dz = p.z - from.z, k = Math.hypot(dx, dz) || 1;
      // hududidan juda uzoqlashsa, yoylanib qaytadi
      const back = dist(p, a.home) > spec.joy * 2 ? 0.6 : 0;
      go = { x: p.x + (dx / k) * 6 + (a.home.x - p.x) * back * 0.1 + Math.sin(a.t * 1.3) * 1.5, z: p.z + (dz / k) * 6 + (a.home.z - p.z) * back * 0.1 + Math.cos(a.t * 1.1) * 1.5 };
      speed = spec.run;
      if (a.flee <= 0 && (!noticed || d > sense)) a.mode = "kez";
    } else if (a.mode === "hujum") {
      a.angry -= dt;
      a.bite -= dt;
      const reach = spec.radius + 0.9;
      if (d > reach) { go = player; speed = spec.run * (a.kind === "ayiq" ? 0.82 : 0.7); }
      else {
        face = player;
        if (a.bite <= 0) {
          a.bite = 1.8;
          a.lunge = 0.5;
          this.hooks.hurt(a.kind === "ayiq" ? 16 : 9, p.x, p.z);
          this.sounds.playAt(a.kind === "ayiq" ? "ayiq" : "bori_irillash", p, player, this.hooks.yaw(), 40);
          // ikki-uch zarbadan keyin o'zi chekinadi
          if (--a.blows <= 0) Object.assign(a, { mode: "qoch", from: { x: player.x, z: player.z }, flee: 9 });
        }
      }
      if (a.angry <= 0 || d > spec.sense * 1.6) a.mode = "kez";
    } else if (a.mode === "kuzat") {
      face = player;
      a.warn += dt;
      pitch = a.warn > 2 && d < 17 ? 0.5 : 0; // orqa oyoqqa turib ogohlantiradi
      if (a.warn > 1 && !a.warned) {
        a.warned = true;
        this.sounds.playAt("ayiq", p, player, this.hooks.yaw(), 60);
        this.hooks.toast("Ayiq sizni payqadi! Sekin orqaga chekining (C — pusib yurish).", 5);
      }
      if (!noticed) { a.mode = "kez"; a.warned = false; }
    } else {
      // kundalik tartib: dam olish, ovqat izlash, hududini aylanish
      const resting = a.kind === "bori" || a.kind === "tulki" ? hour > 9 && hour < 17 : hour >= 23 || hour < 4 || (hour > 12.5 && hour < 14);
      a.wait -= dt;
      if (resting && dist(p, a.home) < 6) lower = a.kind === "jayron" ? 0.3 : spec.radius * 0.45;
      else {
        if (!a.target || (a.wait <= -14)) {
          // tulki tunda qishloq tovuqlariga, bo'ri yaylovdagi qo'ylarga o'g'rincha boradi
          const r = resting ? 4 : spec.joy;
          a.target = { x: a.home.x + rand(-r, r), z: a.home.z + rand(-r, r) };
          a.wait = rand(1, 3);
        }
        if (dist(p, a.target) < 1.2) {
          if (a.wait <= 0) { a.wait = rand(4, 11); a.target = null; }
          pitch = -0.18 * Math.max(0, Math.sin(a.t * 2.3)); // yer iskaydi, o'tlaydi
        } else if (a.wait <= 0 || a.wait > 0) go = a.target;
        if (a.kind === "quyon" && go) speed = Math.sin(a.t * 3) > 0 ? 1.8 : 0.05;
      }
    }
    if (go) this.stepTo(a.model, go.x, go.z, speed, spec.radius, dt, player);
    else if (face) this.turn(a.model, headingTo(p, face.x, face.z), dt * 3);
    if (a.lunge > 0) { a.lunge -= dt; pitch = Math.sin(Math.max(0, a.lunge) * 6.28) * 0.35; }
    a.pitch = (a.pitch ?? 0) + (pitch - (a.pitch ?? 0)) * Math.min(1, dt * 5);
    a.model.rotation.z = a.pitch;
    // orqa oyoqqa turganda gavda orqa oyoqlar atrofida ko'tariladi
    p.y = height(p.x, p.z) - lower + Math.max(0, a.pitch) * spec.radius * 0.9;

    // ovozi: bo'ri tunda uvlaydi, ayiq o'kiradi, tulki chiyillaydi
    if ((a.voice -= dt) <= 0) {
      a.voice = rand(18, 55) * (a.kind === "bori" && night ? 0.45 : 1);
      const call = a.kind === "bori" ? (night ? "bori" : null) : a.kind === "ayiq" ? "ayiq" : a.kind === "tulki" ? "tulki" : null;
      if (call) this.sounds.playAt(call, p, player, this.hooks.yaw(), a.kind === "bori" ? 320 : 90);
    }
  }

  attack(a, player) {
    if (a.mode === "hujum") return;
    Object.assign(a, { mode: "hujum", angry: 14, bite: 0.6, blows: a.kind === "ayiq" ? 3 : 2 });
    this.sounds.playAt(a.kind === "ayiq" ? "ayiq" : "bori_irillash", a.model.position, player, this.hooks.yaw(), 60);
    this.hooks.toast(`${a.spec.name} hujum qilyapti! Qoching yoki o‘zingizni himoya qiling.`, 4);
  }

  /** Musht yoki asbob zarbasi (power: 1 - qo'l, 2 - asbob). Yovvoyi hayvon yiqilishi mumkin, it chekinadi. */
  punch(from, yaw, power = 1) {
    for (const list of [this.wild, this.dogs]) {
      for (const a of list) {
        const p = a.model.position;
        if (!a.model.visible || a.mode === "olik" || dist(p, from) > 2.2) continue;
        if ((p.x - from.x) * Math.sin(yaw) + (p.z - from.z) * Math.cos(yaw) < 0.2) continue;
        if (a.kind) {
          a.hp -= (power > 1 ? 1.5 : 0.5) * (a.kind === "ayiq" ? 0.5 : 1);
          if (a.hp <= 0) {
            a.mode = "olik";
            a.taken = false;
            this.life.wild[a.id] = this.life.day + 5;
            this.hooks.toast(`${a.spec.name} yiqildi. Yaqinlashib E bilan o‘ljani oling.`, 4);
            return true;
          }
          // ayiq mushtdan qo'rqmaydi: jahli chiqadi
          if (a.kind === "ayiq") this.attack(a, from);
          else Object.assign(a, { mode: "qoch", from: { x: from.x, z: from.z }, flee: 8 });
        } else {
          this.sounds.playAt("it_angillash", p, from, this.hooks.yaw(), 40);
          this.hooks.toast(a.mine ? "O‘z itingizni urmang!" : "It chinqirib chekindi.", 3);
          a.target = { x: a.home.x, z: a.home.z };
        }
        return true;
      }
    }
    return false;
  }

  // ---------------------------------------------------------------- tovuqxona
  buildCoop() {
    const wood = clay();
    const put = (geometry, x, y, z, material = wood) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y + height(x, z), z);
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    // suv to'ldirilgan tog'ora
    put(paint(new THREE.BoxGeometry(0.9, 0.14, 0.34), "taxta", 0xa88a68), TROUGH.x, 0.07, TROUGH.z);
    put(new THREE.PlaneGeometry(0.82, 0.26).rotateX(-Math.PI / 2), TROUGH.x, 0.146, TROUGH.z, new THREE.MeshStandardMaterial({ color: 0x35545c, roughness: 0.06, metalness: 0.3 }));
    // somon uya
    put(paint(new THREE.TorusGeometry(0.34, 0.11, 8, 18).rotateX(Math.PI / 2), "somon", 0xd8bc78), EGGS.x, 0.08, EGGS.z);
    put(paint(new THREE.CylinderGeometry(0.32, 0.34, 0.06, 16), "somon", 0xc8a860), EGGS.x, 0.03, EGGS.z);
    const shell = new THREE.MeshStandardMaterial({ color: 0xe9ddc8, roughness: 0.45 });
    this.eggs = Array.from({ length: 6 }, (_, i) => {
      const egg = put(new THREE.SphereGeometry(0.045, 10, 8).scale(1, 1.28, 1), EGGS.x + Math.cos(i * 1.9) * 0.13 * (i ? 1 : 0), 0.1, EGGS.z + Math.sin(i * 1.9) * 0.13 * (i ? 1 : 0), shell);
      egg.rotation.z = Math.cos(i * 2.7) * 1.2;
      egg.visible = false;
      return egg;
    });
    this.life.nest ??= { eggs: 1, day: this.life.day };
  }

  /** Uy tovuqlari suv ichadi, uyaga kirib tuxum qo'yadi, itdan va tulkidan qochadi. Qo'ylar to'planib yuradi. */
  yard(dt, player, hour) {
    const nest = this.life.nest;
    if (!this.hens) this.hens = this.herd.list.filter((a) => a.name === "tovuq" && Math.abs(a.home.x - HOME.x) < 12 && a.home.y < 0 && a.home.y > -20);
    for (const hen of this.hens) {
      const p = hen.model.position;
      if (!hen.model.visible) continue;
      hen.plan = (hen.plan ?? rand(5, 40)) - dt;
      if (hen.laying > 0) {
        hen.laying -= dt;
        hen.target = null;
        hen.wait = 1;
        p.y = height(p.x, p.z) - 0.05;
        hen.model.rotation.z = 0;
        if (hen.laying <= 0) {
          hen.laid = this.life.day;
          nest.eggs = Math.min(6, nest.eggs + 1);
          this.sounds.playAt("tovuq", p, player, this.hooks.yaw(), 25);
        }
        continue;
      }
      if (hen.goal === "uya" && Math.hypot(p.x - EGGS.x, p.z - EGGS.z) < 0.45) { hen.goal = null; hen.laying = 7; continue; }
      if (hen.plan <= 0) {
        hen.plan = rand(20, 60);
        // ertalab tuxum qo'yadi, kunduzi suv ichadi
        hen.goal = hen.laid !== this.life.day && hour >= 6 && hour < 12 ? "uya" : "suv";
      }
      if (hen.goal) {
        const at = hen.goal === "uya" ? EGGS : { x: TROUGH.x + rand(-0.3, 0.3), z: TROUGH.z + 0.35 };
        if (!hen.target || hen.aim !== hen.goal) { hen.target = new THREE.Vector2(at.x, at.z); hen.aim = hen.goal; hen.wait = 0; }
        if (hen.goal === "suv" && Math.hypot(p.x - TROUGH.x, p.z - TROUGH.z) < 0.7) { hen.goal = hen.aim = null; hen.target = null; hen.wait = 4; }
      }
    }
    this.eggs.forEach((egg, i) => (egg.visible = i < nest.eggs));

    // qo'y va echkilar bir-biriga yaqin yuradi; it yoki yirtqich yaqinlashsa qochadi
    if ((this.flockIn = (this.flockIn ?? 0) - dt) > 0) return;
    this.flockIn = 1.5;
    const predators = [...this.wild.filter((w) => w.model.visible && w.mode !== "olik" && (w.kind === "bori" || w.kind === "tulki" || w.kind === "ayiq"))];
    for (const a of this.herd.list) {
      if (!a.model.visible || a.tied) continue;
      const p = a.model.position;
      const bird = a.name === "tovuq" || a.name === "xoroz";
      const foe = predators.find((w) => dist(w.model.position, p) < 14);
      if (foe) {
        a.target = new THREE.Vector2(p.x * 2 - foe.model.position.x, p.z * 2 - foe.model.position.z);
        a.wait = 0;
        this.sounds.playAt(a.name, p, player, this.hooks.yaw(), 30);
      } else if (!bird && (a.name === "qoy" || a.name === "echki") && Math.random() < 0.08) {
        const mates = this.herd.list.filter((b) => b !== a && b.name === a.name && Math.hypot(b.model.position.x - p.x, b.model.position.z - p.z) < 16);
        if (!mates.length) continue;
        const x = mates.reduce((s, b) => s + b.model.position.x, 0) / mates.length, z = mates.reduce((s, b) => s + b.model.position.z, 0) / mates.length;
        a.target = new THREE.Vector2(x + rand(-1.5, 1.5), z + rand(-1.5, 1.5));
        a.wait = 0;
      }
    }
  }

  /** E tugmasi: it, tuxum, ovlangan hayvon. */
  nearby(at) {
    const nest = this.life.nest;
    if (nest.eggs && Math.hypot(at.x - EGGS.x, at.z - EGGS.z) < 1.4) {
      return [`E — uyadan tuxum olish (${nest.eggs} dona)`, () => {
        add(this.life, "tuxum", nest.eggs);
        bump(this.life, "eggs", nest.eggs);
        this.hooks.toast(`+${nest.eggs} tuxum`);
        nest.eggs = 0;
      }];
    }
    const pet = this.pet;
    if (dist(pet.model.position, at) < 1.8) {
      return [this.life.dog.follow ? `E — ${pet.name}: uyda qol` : `E — ${pet.name}: yur, men bilan`, () => {
        this.life.dog.follow = !this.life.dog.follow;
        this.bark(pet, at, "it_erkalanish");
        this.hooks.toast(this.life.dog.follow ? `${pet.name} ortingizdan yuradi: yirtqichlarni haydaydi.` : `${pet.name} hovlini qo‘riqlashga qaytadi.`, 4);
        if (!this.life.dog.follow) pet.target = { ...pet.home };
      }];
    }
    return null;
  }

  update(dt, player, hour) {
    if (this.gunshot) this.gunshot.t -= dt;
    for (const dog of this.dogs) this.moveDog(dog, dt, player, hour);
    for (const a of this.wild) this.moveWild(a, dt, player, hour);
    this.yard(dt, player, hour);
  }

  /** Tovush chiqaradigan uy hayvonlari (ro'yxat) uchun. */
  animals() { return []; }
}
