// Yakun: qarz uzilib yo'l puli yig'ilgach, qahramon mashinada shaharga jo'naydi.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Hero } from "./actors.js";
import { playFilm } from "./kirish.js";
import { HALF, height } from "./layout.js";
import { clay, loadExtra } from "./world.js";

export const TRIP = 1_000_000; // shahar uchun qo'lda bo'lishi kerak
export const ready = (life) => !!life.story?.free && !life.story.ended && life.money >= TRIP;

const PARK = { x: 4, z: 24.6 }; // darvozadan chiqib, ko'prikdan o'tgan joydagi katta yo'l
const CITY = 2200; // shahar qishloqdan shuncha uzoqda: kamera ikkalasini birga ko'rmaydi
const som = (n) => `${Math.round(n).toLocaleString("ru-RU")} so‘m`;
const el = (tag, className, text = "") => Object.assign(document.createElement(tag), { className, textContent: text });

/** Qanday boyiganiga qarab unvon. */
export function title(life) {
  const crooked = Object.keys(life.reja?.robbed ?? {}).length > 0, honor = life.story?.honor ?? 0;
  if (crooked) return honor < 0 ? "Boyidi, lekin nomi qoraligicha qoldi" : "Qorong‘i yo‘l bilan boyigan yigit";
  if (honor >= 4) return "Mahallaning faxri";
  return "O‘z mehnati bilan oyoqqa turgan yigit";
}

export class Final {
  /** hooks: toast(text, s) */
  constructor({ scene, world, nav, social, life, hooks }) {
    Object.assign(this, { scene, world, nav, social, life, hooks });
    this.car = this.kit = this.loading = null;
    this.wait = 0;
    this.bar = { x: PARK.x, z: PARK.z, base: height(PARK.x, PARK.z), hw: 2.3, hd: 1.1, h: 1.5, rot: 0, off: true };
    world.grid.add(this.bar);
  }

  async load() {
    this.loading ??= loadExtra(["mashina", "mashina_oyna", "uy5", "uy5_oyna", "uy9", "uy9_oyna", "gumbaz", "minora", "zavod", "dokon", "dokon_oyna", "favvora", "fonar", "terak", "archa"])
      .then((kit) => (this.kit = kit))
      .catch((error) => { this.loading = null; throw error; });
    return this.loading;
  }

  model(name, x, y, z, turn = 0) {
    const node = this.kit[name].clone(true);
    node.position.set(x, y, z);
    node.rotation.y = turn;
    node.traverse((n) => { if (n.isMesh) n.castShadow = n.receiveShadow = true; });
    return node;
  }

  /** Vaqti kelsa mashinani yo'lga qo'yadi, ketgach olib tashlaydi. */
  update(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const want = ready(this.life);
    if (want && !this.car) {
      if (!this.kit) return void this.load().catch(() => { this.wait = 15; });
      this.car = new THREE.Group();
      this.car.add(this.model("mashina", 0, 0, 0), this.model("mashina_oyna", 0, 0, 0));
      this.place(PARK.x, height(PARK.x, PARK.z), PARK.z, HALF);
      this.scene.add(this.car);
      this.block(true);
      this.hooks.toast("Shahar mashinasi keldi! Darvozadan chiqib, ko‘prikdan o‘ting: katta yo‘lda kutyapti.", 10);
    } else if (!want && this.car) {
      this.scene.remove(this.car);
      this.car = null;
      this.block(false);
    }
  }

  place(x, y, z, turn) {
    this.car.position.set(x, y, z);
    this.car.rotation.y = turn;
  }

  block(on) {
    this.bar.off = !on;
    this.nav.cache.clear();
  }

  near(pos) {
    return !!this.car && Math.hypot(pos.x - PARK.x, pos.z - PARK.z) < 4;
  }

  /** Kichik shahar: faqat final paytida sahnada turadi. */
  city() {
    const town = new THREE.Group();
    const slab = (w, d, color, x, y, z) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), clay(color));
      mesh.position.set(x, y - 0.1, CITY + z);
      mesh.receiveShadow = true;
      town.add(mesh);
    };
    const put = (name, x, z, turn = 0) => town.add(this.model(name, x, 0, CITY + z, turn));
    slab(400, 400, 0x8f8a7e, 0, -0.02, 0);
    slab(10, 190, 0x3f4146, 0, 0, 40);
    for (const side of [-1, 1]) slab(4, 190, 0xb9b2a4, side * 7, 0.05, 40);
    for (let z = -40; z < 130; z += 7) slab(0.25, 3, 0xe8e4d8, 0, 0.012, z);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const tall = (i + (side > 0 ? 1 : 0)) % 2 === 0, name = tall ? "uy9" : "uy5", z = i * 22 - 8;
        const turn = -side * HALF; // yuzi yo'lga qaragan
        put(name, side * 20, z, turn);
        put(`${name}_oyna`, side * 20, z, turn);
      }
      for (let z = -12; z < 90; z += 13) put("fonar", side * 5.8, z, side > 0 ? Math.PI : 0);
      for (let z = -6; z < 90; z += 9) put(z % 2 ? "terak" : "archa", side * 8.4, z);
      put("dokon", side * 17, 84, -side * HALF);
      put("dokon_oyna", side * 17, 84, -side * HALF);
    }
    put("favvora", 0, -20);
    put("minora", 13, -38);
    put("gumbaz", -26, -44);
    put("zavod", 48, -70);
    for (const [name, x, z] of [["uy9", -52, -14], ["uy5", 50, -6], ["uy9", -48, -72], ["uy9", 16, -84], ["uy5", -10, -86], ["uy9", 58, 36], ["uy5", -54, 40]]) {
      put(name, x, z);
      put(`${name}_oyna`, x, z);
    }
    return town;
  }

  /**
   * Jo'nash videosi. stage: kirish videosinikidek. companion - Sherzodning gavdasi.
   * Tugagach done() chaqiriladi.
   */
  async play(stage, companion, done) {
    await this.load();
    if (!this.car) {
      this.wait = 0;
      this.update(0);
    }
    const { car } = this, town = this.city();
    this.scene.add(town);
    // kuzatib qolayotganlar
    const crowd = [[2.6, 0x6b4f8a], [6.4, 0x2f6b4f], [7.8, 0x8a5a2b]].map(([x, color]) => {
      const body = new Hero(clone(this.social.models.qishloqi), color, true);
      body.root.position.set(x, height(x, 27), 27);
      body.animate(0, 0);
      this.scene.add(body.root);
      return body;
    });
    const friend = companion && { position: companion.root.position.clone(), turn: companion.root.rotation.y, visible: companion.root.visible };
    if (companion) {
      companion.root.position.set(1.2, height(1.2, 26.8), 26.8);
      companion.root.rotation.y = 0;
      companion.root.visible = true;
    }
    let clock = 0;
    const wave = (k, p, dt) => {
      clock += dt;
      crowd.forEach((body, i) => body.work("uzat", (clock * 0.6 + i * 0.3) % 1));
      companion?.work("uzat", (clock * 0.6 + 0.5) % 1);
    };
    const drive = (x0, x1) => (k, p, dt) => {
      const x = THREE.MathUtils.lerp(x0, x1, p * p);
      this.place(x, height(x, PARK.z), PARK.z, HALF);
      wave(k, p, dt);
    };
    const shots = [
      { seconds: 7, time: [0.64, 0.66], from: [-2, 3, 34], to: [0.6, 2.4, 31.4], look: [[4, 1.2, 25], [3.8, 1.3, 26]], hero: [4.2, 27], act: wave, text: "Qarz uzildi. Otangizning hovlisi endi to‘liq sizniki." },
      { seconds: 7, time: [0.68, 0.71], from: [-3, 3, 31], to: [18, 6, 34], look: [[6, 1, 24], [46, 1, 24]], act: drive(4, 52), text: "Xayr, qishloq! Yo‘l shahar sari…" },
      {
        seconds: 8, time: [0.69, 0.71], flat: true, from: [6, 44, CITY + 130], to: [4, 9, CITY + 52], look: [[0, 8, CITY - 30], [0, 7, CITY - 30]],
        act: (k) => this.place(2.2, 0, THREE.MathUtils.lerp(CITY + 100, CITY + 14, k), Math.PI),
        text: "Shahar: gumbazlar, minoralar va baland uylar.",
      },
      {
        seconds: 9, time: [0.715, 0.728], flat: true, from: [1.5, 2.1, CITY + 25], to: [4, 16, CITY + 56], look: [[0, 1.4, CITY + 12], [0, 9, CITY - 30]],
        hero: [0, CITY + 15], act: () => this.place(3, 0, CITY + 12, Math.PI), text: "Qishloqdan boshlangan yo‘l shaharda davom etadi.", title: true,
      },
    ];
    return playFilm(stage, { shots, label: "Yakuniy video", title: "Tamom", subtitle: title(this.life) }, () => {
      this.scene.remove(town);
      for (const body of crowd) this.scene.remove(body.root);
      if (companion) {
        companion.root.position.copy(friend.position);
        companion.root.rotation.y = friend.turn;
        companion.root.visible = friend.visible;
      }
      this.place(PARK.x, height(PARK.x, PARK.z), PARK.z, HALF);
      done();
    });
  }

  /** Yakuniy natija oynasi. */
  card(stay, menu) {
    const { life } = this, s = life.story;
    const friends = Object.values(this.social.rel).filter((r) => r.f >= 50).length;
    const root = el("div", "final-card"), box = el("div", "final-box"), list = el("dl", "");
    for (const [name, value] of [["O‘tgan kunlar", `${life.day} kun`], ["Uzilgan qarz", som(s.paid)], ["Yo‘l puli", som(life.money)], ["Do‘stlar", `${friends} kishi`], ["Obro‘", `${s.honor}`]]) {
      list.append(el("dt", "", name), el("dd", "", value));
    }
    document.body.classList.add("cine"); // bosh sahifa yozuvlari oyna ortidan ko'rinmasin
    const choose = (text, run, main) => {
      const node = el("button", main ? "main" : "", text);
      node.type = "button";
      node.addEventListener("click", () => {
        root.remove();
        document.body.classList.remove("cine");
        run();
      });
      return node;
    };
    box.append(el("h2", "", "Ota Hovli — yakun"), el("p", "", title(life)), list, choose("Qishloqqa qaytib, davom etish", stay, true), choose("Bosh menyu", menu));
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Yakuniy natija");
    root.append(box);
    document.body.append(root);
    box.querySelector("button").focus();
  }
}
