// O'tin xo'jaligi: bolta bilan daraxt kesish, g'o'lalarni belda va aravada tashish,
// hovlida taxlash, tandir / pechka / o'choqda yoqish.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { height, HOME, FURNITURE } from "./layout.js";
import { paint } from "./material.js";
import { clay } from "./world.js";
import { add, take } from "./life.js";

export const BACK_LOGS = 8;
export const CART_LOGS = 40;
export const WOODPILE = { x: 7.4, z: -11.2 };
export const HEARTH = { x: -10, z: -4.2 };
const REGROW = 10; // necha o'yin kunida yangi daraxt o'sib chiqadi
const PULL = 1.75; // arava o'qining uzunligi

const rand = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const keyOf = (t) => `${Math.round(t.x * 10)},${Math.round(t.z * 10)}`;
const NAMES = { urik: "o‘rik", tut: "tut", gujum: "gujum", tol: "tol", jida: "jiyda", terak: "terak", saksovul: "saksovul", yulgun: "yulg‘un" };

function logGeometry(r = 0.07, length = 0.58) {
  const side = paint(new THREE.CylinderGeometry(r, r * 1.08, length, 9, 1, true).rotateZ(Math.PI / 2), "taxta", 0x6e503a);
  const ends = [-1, 1].map((s) => paint(new THREE.CircleGeometry(r * (s < 0 ? 1.08 : 1), 9).rotateY((s * Math.PI) / 2).translate((s * length) / 2, 0, 0), "taxta", 0xe0bb84));
  return mergeGeometries([side, ...ends]);
}

export class Wood {
  /** hooks: toast, sound(tur, joy, masofa), perform(kind, dur, fn) */
  constructor({ scene, models, world, physics, life, law, map, hero, hooks }) {
    Object.assign(this, { scene, world, physics, life, law, hero, hooks });
    this.plots = map.plots;
    if (!life.wood) {
      life.wood = { back: 0, cart: 0, at: [10.8, -10.4, 0.15], ground: [], trees: {} };
      add(life, "otin", 6); // boshlang'ich zaxira: tandirga yetadi
    }
    this.data = life.wood;
    this.material = clay();
    this.log = logGeometry();
    this.fires = {};
    this.falling = [];
    this.pulling = false;
    this.seen = "";
    this.clock = 0;

    this.trees = world.trees;
    for (const t of this.trees) {
      t.key = keyOf(t);
      t.solids = world.solids.filter((s) => s.item === t.item);
      t.hits = 0;
      if (this.data.trees[t.key] !== undefined) this.remove(t);
    }
    this.buildPile();
    this.buildCart(models.arava);
    this.buildHearth();
    this.back = new THREE.Group();
    this.logs(this.back, BACK_LOGS, (i) => [rand(-0.015, 0.015), 1.0 + Math.floor(i / 3) * 0.125, -0.23 - (i % 3 === 1 ? 0.07 : 0.03), 0]);
    hero.root.add(this.back);
    this.ground = new THREE.Group();
    scene.add(this.ground);
    this.light = new THREE.PointLight(0xff8a3c, 0, 9, 1.6);
    scene.add(this.light);
  }

  logs(group, count, place) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.log, this.material);
      const [x, y, z, turn] = place(i);
      m.position.set(x, y, z);
      m.rotation.set(rand(-0.6, 0.6), turn + rand(-0.04, 0.04), 0);
      m.castShadow = true;
      group.add(m);
    }
  }

  buildPile() {
    const g = (this.pile = new THREE.Group());
    g.position.set(WOODPILE.x, height(WOODPILE.x, WOODPILE.z), WOODPILE.z);
    this.stack = new THREE.Group();
    this.logs(this.stack, 80, (i) => [0, 0.09 + Math.floor(i / 8) * 0.122, -0.56 + (i % 8) * 0.158 + (Math.floor(i / 8) % 2) * 0.05, 0]);
    const posts = mergeGeometries([-0.7, 0.7].map((z) => paint(new THREE.CylinderGeometry(0.04, 0.05, 1.45, 8).translate(0, 0.72, z), "taxta", 0x8a6a4a)));
    const post = new THREE.Mesh(posts, this.material);
    post.castShadow = true;
    g.add(this.stack, post);
    this.scene.add(g);
    this.block(WOODPILE.x, WOODPILE.z, 0.34, 0.66, 1.2);
  }

  /** Yangi qurilgan narsa: odam ham, mol ham ichidan o'tmaydi. */
  block(x, z, hw, hd, h) {
    const base = height(x, z);
    this.world.grid.add({ x, z, base, hw, hd, h, rot: 0 });
    this.physics.solid(hw, h / 2, hd, x, base + h / 2, z);
  }

  buildCart(model) {
    const cart = (this.cart = new THREE.Group());
    const body = model.clone(true);
    body.traverse((n) => { if (n.isMesh) { n.material = this.material; n.castShadow = true; n.receiveShadow = true; } });
    cart.add(body);
    this.load = new THREE.Group();
    this.logs(this.load, CART_LOGS, (i) => [i % 2 ? 0.34 : -0.34, 0.86 + Math.floor(i / 10) * 0.125, -0.36 + (Math.floor(i / 2) % 5) * 0.18, 0]);
    cart.add(this.load);
    const [x, z, rot] = this.data.at;
    cart.position.set(x, height(x, z), z);
    cart.rotation.y = rot;
    this.scene.add(cart);
  }

  buildHearth() {
    const y = height(HEARTH.x, HEARTH.z), stone = clay();
    const put = (geometry, x, up, z, material = stone) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(HEARTH.x + x, y + up, HEARTH.z + z);
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      if (Math.abs(a - Math.PI / 2) < 0.4) continue; // o'tin qalanadigan og'iz
      put(paint(new THREE.BoxGeometry(0.2, 0.36, 0.2), "gisht", 0xb9774f), Math.cos(a) * 0.4, 0.18, Math.sin(a) * 0.4).rotation.y = -a;
    }
    const pot = [[0.02, 0], [0.22, 0.02], [0.36, 0.1], [0.44, 0.24], [0.47, 0.27], [0.43, 0.27], [0.34, 0.14], [0.02, 0.07]].map(([r, h]) => new THREE.Vector2(r, h));
    put(new THREE.LatheGeometry(pot, 22), 0, 0.32, 0, new THREE.MeshStandardMaterial({ color: 0x26231f, roughness: 0.55, metalness: 0.6, side: THREE.DoubleSide }));
    this.rice = put(new THREE.CircleGeometry(0.37, 20).rotateX(-Math.PI / 2), 0, 0.47, 0, new THREE.MeshStandardMaterial({ color: 0xd8a743, roughness: 0.9 }));
    this.rice.visible = false;
    this.block(HEARTH.x, HEARTH.z, 0.45, 0.45, 0.6);
  }

  flame(name, x, y, z, size) {
    const g = new THREE.Group();
    const colors = [0xff5a14, 0xff8a1e, 0xffc23c, 0xffe27a];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(0.05 + (i % 3) * 0.018, 0.2 + (i % 4) * 0.06, 7, 1, true).translate(0, 0.11, 0),
        new THREE.MeshBasicMaterial({ color: colors[i % 4], transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      );
      m.position.set(Math.cos(i * 2.4) * 0.11 * (i % 3), 0, Math.sin(i * 2.4) * 0.11 * (i % 3));
      g.add(m);
    }
    g.position.set(x, y, z);
    g.scale.setScalar(size);
    this.scene.add(g);
    return { g, left: 0 };
  }

  /** Olov yoqish: tandir | pech | ochoq. */
  burn(name, logs, seconds) {
    if (!take(this.life, "otin", logs)) return false;
    const at = name === "tandir" ? { x: -13, z: -1.5, y: 1.2, size: 0.75 } : name === "pech"
      ? { x: FURNITURE.pech.x, z: FURNITURE.pech.z - 0.5, y: 0.22, size: 0.7 } : { ...HEARTH, y: 0.05, size: 1.15 };
    const fire = (this.fires[name] ??= this.flame(name, at.x, height(at.x, at.z) + at.y, at.z, at.size));
    fire.left = Math.max(fire.left, seconds);
    this.hooks.sound("yog_och", fire.g.position, 14);
    return true;
  }

  burning(name) { return (this.fires[name]?.left ?? 0) > 0; }

  // ---------------------------------------------------------------- daraxt kesish
  owner(t) {
    if (Math.abs(t.x - HOME.x) < 17 && t.z > -31 && t.z < 7) return null; // o'z hovlingiz
    if (Math.max(Math.abs(t.x), Math.abs(t.z)) > 200) return null; // cho'l va tog' etagi
    const plot = this.plots?.some((p) => Math.abs(t.x - p.x) < p.w / 2 && Math.abs(t.z - p.z) < p.d / 2);
    return plot ? "Bu birovning hovlisidagi daraxt" : "Bu qishloqning umumiy daraxti";
  }

  /** Oldingizdagi tik turgan daraxt. */
  target(at, yaw) {
    let best = null, near = 1.25;
    for (const t of this.trees) {
      if (t.down || Math.abs(t.x - at.x) > 3 || Math.abs(t.z - at.z) > 3) continue;
      const d = dist(t, at), gap = d - 0.3 * t.s;
      if (gap >= near || ((t.x - at.x) * Math.sin(yaw) + (t.z - at.z) * Math.cos(yaw)) / (d || 1) < 0.55) continue;
      near = gap;
      best = t;
    }
    return best;
  }

  chop() {
    const at = this.hero.root.position, yaw = this.hero.root.rotation.y, tree = this.target(at, yaw);
    if (!tree) return this.hooks.toast("Oldingizda kesadigan daraxt yo‘q. Daraxtga yuzlanib turing.");
    const need = tree.species === "saksovul" || tree.species === "yulgun" ? 4 : Math.round(4 + tree.s * 2.5);
    const owner = this.owner(tree);
    if (owner && !tree.hits) this.hooks.toast(`${owner}! Ko‘rib qolishsa posbon chaqirishadi.`, 4);
    this.hooks.perform("bolta", 0.95, () => {
      this.life.energy = Math.max(0, this.life.energy - 1.6);
      tree.hits++;
      tree.shake = 0.35;
      this.hooks.sound("bolta", tree, 45);
      if (owner && !tree.reported) {
        const seen = this.law.witness(at, null);
        if (seen) {
          tree.reported = true;
          this.law.report("ruxsatsiz daraxt kesayotganingizni ko‘rishdi", 30000, seen);
        }
      }
      if (tree.hits >= need) this.fell(tree, at);
      else if (tree.hits === 1 || tree.hits === need - 1) this.hooks.toast(tree.hits === 1 ? `${NAMES[tree.species] ?? "Daraxt"}ni kesyapsiz: ${need} zarba kerak.` : "Yana bir zarba — qulaydi!", 2.5);
    });
  }

  /** Daraxtni ko'rinishdan va to'qnashuvdan olib tashlab, to'nka qoldiradi. */
  remove(tree) {
    tree.down = true;
    tree.hide(true);
    for (const s of tree.solids) this.physics.removeSolid(s);
    const r = 0.19 * tree.s, ground = height(tree.x, tree.z);
    tree.stump = new THREE.Mesh(
      mergeGeometries([
        paint(new THREE.CylinderGeometry(r, r * 1.35, 0.34, 11, 1, true).translate(0, 0.17, 0), "taxta", 0x6e503a),
        paint(new THREE.CircleGeometry(r, 11).rotateX(-Math.PI / 2).translate(0, 0.34, 0), "taxta", 0xd9b27c),
      ]),
      this.material,
    );
    tree.stump.position.set(tree.x, ground, tree.z);
    tree.stump.castShadow = true;
    this.scene.add(tree.stump);
  }

  regrow(tree) {
    tree.down = false;
    tree.hits = 0;
    tree.reported = false;
    tree.hide(false);
    for (const s of tree.solids) this.physics.restoreSolid(s);
    if (tree.stump) this.scene.remove(tree.stump);
    delete this.data.trees[tree.key];
  }

  fell(tree, from) {
    const dx = tree.x - from.x, dz = tree.z - from.z, k = Math.hypot(dx, dz) || 1;
    const fall = tree.copy();
    this.scene.add(fall.mesh);
    this.falling.push({ tree, ...fall, t: 0, dir: { x: dx / k, z: dz / k } });
    this.data.trees[tree.key] = this.life.day;
    this.remove(tree);
    this.hooks.sound("qulash", tree, 70);
  }

  /** Qulagan daraxt g'o'lalarga bo'linadi. */
  split(tree, dir) {
    const total = tree.species === "saksovul" || tree.species === "yulgun" ? 5 : Math.round(3 + tree.s * 4);
    let left = total;
    for (let i = 0; left > 0; i++) {
      const n = Math.min(left, 3), x = tree.x + dir.x * (1.1 + i * 0.95), z = tree.z + dir.z * (1.1 + i * 0.95);
      this.data.ground.push({ x: +x.toFixed(2), z: +z.toFixed(2), n });
      left -= n;
    }
    this.hooks.toast(`Daraxt qulab, ${total} ta g‘o‘laga bo‘lindi. E bilan ko‘taring yoki aravaga orting.`, 5);
  }

  // ---------------------------------------------------------------- tashish
  nearby(at) {
    const data = this.data, act = (label, fn) => [label, () => this.hooks.perform("ol", 1, () => { fn(); this.hooks.sound("yog_och", at, 12); })];
    const cartNear = dist(this.cart.position, at) < 2.4;
    const pileNear = dist(WOODPILE, at) < 2.4;
    const cartHome = dist(WOODPILE, this.cart.position) < 6;
    if (pileNear && (data.back || (cartHome && data.cart))) {
      return act("E — o‘tinni taxlab qo‘yish", () => {
        const n = data.back + (cartHome ? data.cart : 0);
        add(this.life, "otin", n);
        data.back = 0;
        if (cartHome) data.cart = 0;
        this.hooks.toast(`${n} ta g‘o‘la taxlandi. Omborda: ${this.life.inv.otin} ta o‘tin.`);
      });
    }
    const log = data.ground.find((g) => dist(g, at) < 1.6);
    if (log) {
      if (cartNear || this.pulling) {
        if (data.cart >= CART_LOGS) return ["Arava to‘ldi: uyga olib boring.", () => {}];
        return act(`E — g‘o‘lani aravaga ortish (${data.cart}/${CART_LOGS})`, () => this.pick(log, "cart", CART_LOGS));
      }
      if (Object.keys(this.life.yuk?.back ?? {}).length) return ["Belingizda boshqa yuk bor: avval uni tushiring.", () => {}];
      if (data.back < BACK_LOGS) return act(`E — g‘o‘lani belga ko‘tarish (${data.back}/${BACK_LOGS})`, () => this.pick(log, "back", BACK_LOGS));
      return ["Belingiz to‘ldi: arava olib keling yoki uyga tashing.", () => {}];
    }
    if (this.pulling) return ["E — aravani qo‘yish", () => this.release()];
    if (cartNear && data.back && data.cart < CART_LOGS) {
      return act(`E — beldagi o‘tinni aravaga ortish (${data.cart}/${CART_LOGS})`, () => {
        const n = Math.min(data.back, CART_LOGS - data.cart);
        data.cart += n;
        data.back -= n;
      });
    }
    if (cartNear) return [`E — aravani tortish${data.cart ? ` (${data.cart} g‘o‘la)` : ""}`, () => { this.pulling = true; this.hooks.sound("eshik", this.cart.position, 12); }];
    return this.cooking(at);
  }

  pick(log, where, cap) {
    const n = Math.min(log.n, cap - this.data[where]);
    this.data[where] += n;
    log.n -= n;
    if (log.n <= 0) this.data.ground.splice(this.data.ground.indexOf(log), 1);
  }

  cooking(at) {
    const life = this.life, stove = FURNITURE.pech;
    if (Math.hypot(stove.x - at.x, stove.z - 0.6 - at.z) < 1.2 && !this.burning("pech")) {
      return ["E — pechkaga o‘tin qalash (1 o‘tin)", () => this.hooks.perform("ol", 1.4, () => {
        this.hooks.toast(this.burn("pech", 1, 420) ? "Pechka yondi: uy isiydi, tunda yaxshi uxlaysiz." : "O‘tin yo‘q. Daraxt kesib keling.", 4);
      })];
    }
    if (dist(HEARTH, at) < 1.6 && !this.burning("ochoq")) {
      return ["E — qozonda palov damlash (2 o‘tin, 1 kg go‘sht yoki 3 tuxum)", () => this.hooks.perform("ol", 3, () => {
        const meat = (life.inv.gosht ?? 0) >= 1, eggs = (life.inv.tuxum ?? 0) >= 3;
        if ((life.inv.otin ?? 0) < 2) return this.hooks.toast("2 ta o‘tin kerak.");
        if (!meat && !eggs) return this.hooks.toast("Qozonga soladigan narsa yo‘q: go‘sht yoki 3 ta tuxum kerak.");
        this.burn("ochoq", 2, 60);
        if (meat) take(life, "gosht");
        else take(life, "tuxum", 3);
        add(life, "osh", 4);
        this.hooks.toast("Palov pishdi: 4 kosa. Sumkadan (I) yeysiz.", 4);
      })];
    }
    return null;
  }

  release() {
    this.pulling = false;
    const p = this.cart.position;
    this.data.at = [+p.x.toFixed(2), +p.z.toFixed(2), +this.cart.rotation.y.toFixed(2)];
  }

  /** Uyda uxlab turganda pechka yonsa, yaxshiroq hordiq. */
  slept() {
    if (!this.burning("pech")) return;
    this.life.health = 100;
    this.life.food = Math.min(100, this.life.food + 8);
    this.hooks.toast("Issiq uyda maza qilib uxladingiz.");
  }

  // ---------------------------------------------------------------- har kadr
  update(dt, player) {
    this.clock += dt;
    const data = this.data;
    // qulayotgan daraxtlar
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.t += dt;
      const k = Math.min(1, f.t / 1.15);
      const bounce = f.t > 1.15 ? Math.sin((f.t - 1.15) * 14) * 0.05 * Math.max(0, 1.7 - f.t) : 0;
      f.tilt(f.dir, (Math.PI / 2 - 0.1) * k * k - bounce);
      if (f.t < 2.6) continue;
      this.scene.remove(f.mesh);
      f.mesh.dispose();
      this.split(f.tree, f.dir);
      this.falling.splice(i, 1);
    }
    for (const t of this.trees) {
      if (!t.shake) continue;
      t.shake = Math.max(0, t.shake - dt);
      if (!t.down) t.sway(Math.sin(t.shake * 55) * t.shake * 0.06);
    }
    if ((this.slow = (this.slow ?? 0) - dt) <= 0) {
      this.slow = 4;
      for (const t of this.trees) {
        const cut = data.trees[t.key];
        if (t.down && cut !== undefined && this.life.day - cut >= REGROW && dist(t, player) > 25) this.regrow(t);
      }
    }
    // arava orqangizdan ergashadi
    if (this.pulling) {
      const p = this.cart.position;
      let dx = player.x - p.x, dz = player.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 6) this.release();
      else if (d > 0.01) {
        dx /= d; dz /= d;
        p.x = player.x - dx * PULL;
        p.z = player.z - dz * PULL;
        // ikki nuqtada to'qnashadi: arava o'rtasi va orqa uchi (past narsalar ham to'sadi)
        const feet = height(p.x, p.z) - 0.35;
        this.world.grid.collide(p, 0.75, feet);
        const tail = { x: p.x - dx * 0.65, y: 0, z: p.z - dz * 0.65 }, was = { ...tail };
        this.world.grid.collide(tail, 0.6, feet);
        p.x += tail.x - was.x;
        p.z += tail.z - was.z;
        p.y = height(p.x, p.z);
        this.cart.rotation.y = Math.atan2(-(player.z - p.z), player.x - p.x);
        data.at = [+p.x.toFixed(2), +p.z.toFixed(2), +this.cart.rotation.y.toFixed(2)];
      }
    }
    // ko'rinadigan yuklar
    this.back.children.forEach((m, i) => (m.visible = i < data.back));
    this.load.children.forEach((m, i) => (m.visible = i < data.cart));
    this.stack.children.forEach((m, i) => (m.visible = i < (this.life.inv.otin ?? 0)));
    const sign = JSON.stringify(data.ground);
    if (sign !== this.seen) {
      this.seen = sign;
      this.ground.clear();
      for (const g of data.ground) {
        const pile = new THREE.Group();
        this.logs(pile, g.n, (i) => [(i % 2) * 0.12, 0.08 + (i === 2 ? 0.12 : 0), i === 1 ? 0.17 : i === 2 ? 0.08 : 0, g.x + i * 0.1]);
        pile.position.set(g.x, height(g.x, g.z), g.z);
        this.ground.add(pile);
      }
    }
    // olovlar
    let lit = null, best = 18;
    for (const fire of Object.values(this.fires)) {
      fire.left -= dt;
      fire.g.visible = fire.left > 0;
      if (!fire.g.visible) continue;
      fire.g.children.forEach((m, i) => {
        const w = 1 + Math.sin(this.clock * (9 + i * 1.7) + i * 2) * 0.28;
        m.scale.set(1 + (1 - w) * 0.4, w, 1 + (1 - w) * 0.4);
        m.rotation.z = Math.sin(this.clock * 5 + i) * 0.12;
      });
      const d = dist(fire.g.position, player);
      if (d < best) { best = d; lit = fire; }
    }
    this.rice.visible = (this.life.inv.osh ?? 0) > 0 && this.burning("ochoq");
    this.light.intensity = lit ? 5 + Math.sin(this.clock * 13) * 1.2 + Math.sin(this.clock * 31) * 0.6 : 0;
    if (lit) {
      this.light.position.copy(lit.g.position).y += 0.55;
      if ((this.crackle = (this.crackle ?? 0) - dt) <= 0) {
        this.crackle = 2.6;
        this.hooks.sound("olov", lit.g.position, 12);
      }
    }
  }
}
